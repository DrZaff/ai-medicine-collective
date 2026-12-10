#!/usr/bin/env python3
"""Billy's run records, for Mission Control (issue #228): a helper that answers one question.

Each Billy step (handoff.py) records its run in its own user's ~/.local/state/billy/runs/, which
no other account can read. Mission Control's fetcher needs what those records say (which commit
was reviewed, the verdict, which PR was opened), and nothing else. Instead of a shared folder
whose permissions would have to be proved on the server (the paused design, which failed review
eight times), this helper runs as each writer (`agent`, `billy-pub`), on a Unix socket that
systemd hands it, and:

- accepts exactly one request, the bytes `RECORDS\\n`, and only from the fetcher's account,
  checked by the kernel (SO_PEERCRED), not only the socket's permissions;
- reads only its own user's run-record files: named as handoff.py names them, regular files it
  owns, opened without following a symlink or blocking, each at most MAX_FILE bytes;
- answers with each record's checked fields only (`shareable`): no text a person or a model
  wrote (Codex's summary and findings' words), no branch names (only their SHA-256, so Mission
  Control can tell which branch a review was of), never a key or token, then a
  final line saying how many it sent and whether that is all of them;
- writes nothing, anywhere, and keeps nothing between requests.

  python3 records.py serve --caller ACCOUNT   (systemd's socket, as the writer; see install.sh)
  python3 records.py ask SOCKET               (install.sh's proofs; prints the reply's last line)

The reply is one JSON object per line, newest first, then {"end": true, "records": N,
"journal": "ok"|"missing"|"untrusted", ..., "complete": true|false, "unreadable": N}.
`journal` says whether the helper could trust and read its user's folder. `unreadable` counts
records that couldn't be read, were too large, malformed or damaged. `complete` is false when
any were, when the folder wasn't trusted, or when more than MAX_RECORDS exist: the reader must
never take a partial list for all.
"""
import argparse
import datetime
import hashlib
import json
import os
import pwd
import re
import socket
import stat
import struct
import sys

REQUEST = b'RECORDS\n'
REFUSED = b'refused\n'
TIMEOUT = 5.0
# How long `ask` waits for each part of a reply: the helper reads and checks up to MAX_RECORDS
# files before it sends anything, which can take more than TIMEOUT on a long history (Codex's
# review of 6782f1f).
ASK_TIMEOUT = 60.0
MAX_REQUEST = 16
# Newest first, at most this many: enough for months of Billy's runs, so an answer stays whole
# (a longer history is cut and says so). Each shared record is a few hundred bytes.
MAX_RECORDS = 5000
MAX_FILE = 256 * 1024
TAIL = 64 * 1024  # what `ask` keeps of a reply: enough for its last line
# handoff.py's journal names: <date>-<time>-<pid>-<first 12 of the sha>.json
NAME_RE = re.compile(r'^[0-9]{8}-[0-9]{6}-[0-9]{1,10}-[0-9a-f]{12}\.json$')
SHA_RE = re.compile(r'^[0-9a-f]{40}$')
# A pull request link as handoff.py records it: its repository and number are read from it, and
# only the number is shared, once the repository is the record's own (Codex's review of 306637c:
# the link's repository part could carry text).
PR_URL_RE = re.compile(r'^https://github\.com/DrZaff/([a-z-]{1,40})/pull/([1-9][0-9]{0,8})$')
# The repositories handoff.py serves (its REPOS); a record for any other is not shared.
REPOS = ('ai-medicine-collective', 'billy-mission-control')
SECRET_RE = re.compile(r'-----BEGIN [A-Z ]*PRIVATE KEY-----|\bgh[pousr]_[A-Za-z0-9]{20,}|'
                       r'github_pat_[A-Za-z0-9_]{20,}|\bsk-[A-Za-z0-9_-]{20,}|'
                       r'\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}')


def _sha(v):
    return isinstance(v, str) and bool(SHA_RE.match(v))


def _time(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and 0 < v < 2 ** 33


SHARED_FIELDS = {
    'step': lambda v: v in ('review', 'fetch', 'publish'),
    'repo': lambda v: v in REPOS,
    'sha': _sha,
    'merge_base': _sha,
    'main': _sha,
    'pr_head': _sha,
    'verdict': lambda v: v in ('no_blocking_findings', 'changes_needed'),
    'reviewed_at': _time,
    'fetched_at': _time,
    'files': lambda v: isinstance(v, int) and not isinstance(v, bool) and 0 <= v < 10 ** 7,
    'via': lambda v: v in ('carried bundle', 'GitHub'),
    'failed': lambda v: v == 'PR head is not the reviewed commit',
}
SEVERITIES = ('blocking', 'should_fix', 'note')
# Records written before the repository-aware handoff.py (5caa984) was installed carry no "repo":
# until then handoff.py served only this repository, hard-coded, so that is what they are about.
# The first records on the server naming their repository were written at 23:35:59 on
# 2026-11-14 (billy-pub; agent at 23:36:31), server time, as their file names show; every
# record without one is from before then (checked on the server, 2026-12-06). Only an absent
# key, and only in a record whose file name dates it, as a real date and time, before that
# moment: a newer record that lost the key is damaged, never guessed (Codex's reviews of 2e57374
# and 30aee3c). A wrong value is never replaced.
LEGACY_REPO = 'ai-medicine-collective'
REPO_RECORDED_FROM = '20261114-233559'
# A publish record in the first day's format (handoff.py at 42e73de, 2026-11-10, before 3f7a66b
# added pr_head), which can't be checked against the PR's head: a known older format, skipped
# without counting as damage. Only one dated that day whose commit and PR link are valid: any
# other publish without pr_head is damaged (Codex's review of 2e57374).
FIRST_DAY = '20261110'
LEGACY = object()
# What each step's record must carry, valid, to be shared at all: a review without its verdict, or
# a publish without its pull request, is damaged, never a weaker record (Codex's review of
# b1a5585).
REQUIRED = {
    'review': ('merge_base', 'reviewed_at', 'verdict', 'findings', 'source_id'),
    'fetch': ('main', 'fetched_at', 'via', 'files'),
    'publish': ('pr', 'pr_head', 'source_id', 'branch_id'),
}
MAX_BRANCH = 255  # git's own limit on a ref name's part is far above any branch Billy uses


def branch_id(name):
    """The SHA-256 (hex) of a branch name, or None for anything that isn't one: what Mission
    Control needs to tell which branch a record was of, and never the name itself, which a
    character rule can't keep a credential out of (Codex's review of 82b7296). Mission Control
    hashes the pull request's branch name, from GitHub, the same way (Codex's review of 65920f7
    in billy-mission-control: by commit alone, a rebase or squash hid a branch's failed
    reviews)."""
    if not isinstance(name, str) or not 0 < len(name) <= MAX_BRANCH:
        return None
    return hashlib.sha256(name.encode('utf-8')).hexdigest()


def _stamp(value):
    """A record file name's YYYYMMDD-HHMMSS, if it is a real date and time; else None, so a file
    named with an impossible date is never read in an older format (Codex's review of 30aee3c)."""
    try:
        datetime.datetime.strptime(value, '%Y%m%d-%H%M%S')
    except (TypeError, ValueError):
        return None
    return value


def shareable(entry, stamp=None):
    """What Mission Control may see of a run record: only checked, structured fields, or None
    when it isn't a record of a known step, repository and commit. Nothing a person or model
    chose as text ever leaves: not Codex's summary or a finding's problem, reproduction or fix
    (Codex's review of 0934d4c), and not branch names, which a character rule can't keep a
    credential out of (Codex's review of 82b7296): only their SHA-256 (`branch_id`), as
    `source_id` (the branch reviewed, or published from) and, for a publish, `branch_id` (the
    branch it pushed, the pull request's own). Mission Control gets branch names from GitHub
    and hashes them the same way. Findings keep their
    severity only. A record missing, or holding a bad value for, any field its step needs
    (REQUIRED), a finding without a known severity included, is not shared: the caller counts
    it as damaged (records), never as a weaker record. `stamp` is the record file's date and
    time (YYYYMMDD-HHMMSS, from its name): only an old enough record is read in an older format."""
    if not isinstance(entry, dict):
        return None
    stamp = _stamp(stamp)
    if 'repo' not in entry and stamp is not None and stamp < REPO_RECORDED_FROM:
        entry = dict(entry, repo=LEGACY_REPO)
        link = PR_URL_RE.match(entry['pr']) if isinstance(entry.get('pr'), str) else None
        if (stamp[:8] == FIRST_DAY and entry.get('step') == 'publish' and 'pr_head' not in entry
                and _sha(entry.get('sha')) and link and link.group(1) == LEGACY_REPO):
            return LEGACY
    out = {k: v for k, v in entry.items() if k in SHARED_FIELDS and SHARED_FIELDS[k](v)}
    if not {'step', 'repo', 'sha'} <= set(out):
        return None
    link = PR_URL_RE.match(entry['pr']) if isinstance(entry.get('pr'), str) else None
    if link and link.group(1) == out['repo']:
        out['pr'] = int(link.group(2))  # the number alone; the repository is the record's own
    findings = entry.get('findings')
    if isinstance(findings, list) and all(
            isinstance(f, dict) and f.get('severity') in SEVERITIES for f in findings):
        out['findings'] = [{'severity': f['severity']} for f in findings]
    for field, key in (('source_id', 'source'), ('branch_id', 'branch')):
        hashed = branch_id(entry.get(key))
        if hashed is not None and field in REQUIRED[out['step']]:  # only where it is needed
            out[field] = hashed
    if not set(REQUIRED[out['step']]) <= set(out):
        return None
    return out


def _owned_file(folder_fd, name, uid):
    """The file's bytes: a regular file this user owns, never through a symlink, never blocking
    on a FIFO, at most MAX_FILE bytes. Raises OSError or ValueError otherwise."""
    fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK | os.O_CLOEXEC,
                 dir_fd=folder_fd)
    with os.fdopen(fd, 'rb') as f:
        info = os.fstat(f.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_uid != uid:
            raise ValueError('not a regular file of this user')
        data = f.read(MAX_FILE + 1)
    if len(data) > MAX_FILE:
        raise ValueError('too large')
    return data, int(info.st_mtime)


def open_folder(path):
    """A descriptor for this folder, following no symlink anywhere on its path: each part is
    opened from the one before with O_NOFOLLOW, which on a full path guards only its last part
    (Codex's review of 306637c). The parts on the way are only passed through (O_PATH)."""
    parts = [p for p in path.split('/') if p]
    if not path.startswith('/') or any(p in ('.', '..') for p in parts):
        raise OSError('not a plain absolute path')
    passing = os.O_PATH | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC
    fd = os.open('/', passing)
    try:
        for i, part in enumerate(parts):
            last = i == len(parts) - 1
            flags = (os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC) if last else passing
            fd, parent = os.open(part, flags, dir_fd=fd), fd
            os.close(parent)
    except BaseException:
        os.close(fd)
        raise
    return fd


def records(journal, uid):
    """(shareable records, newest first, each with `recorded_at`; whether that is all of them;
    how many couldn't be read; the journal folder's state: "ok", "missing" (no step has run as
    this user yet) or "untrusted" (not this user's private folder, so nothing in it is read)).
    Reads only `journal`, opened without following a symlink anywhere on its path. A record that
    can't be read or is damaged is counted in `unreadable` and makes the answer partial, for the
    reader to show; it never stops an install (Codex's review of 0e2a03c: the installer can't
    vouch for every record, and needn't). Only an untrusted folder does.
    """
    try:
        folder = open_folder(journal)
    except FileNotFoundError:
        return [], True, 0, 'missing'  # no step has run as this user yet
    try:
        info = os.fstat(folder)
        if info.st_uid != uid or info.st_mode & 0o077:
            # Not this user's private folder: nothing from it is trusted.
            return [], False, 0, 'untrusted'
        names = sorted((n for n in os.listdir(folder) if NAME_RE.match(n)), reverse=True)
        more = len(names) > MAX_RECORDS
        unreadable = 0
        out = []
        for name in names[:MAX_RECORDS]:
            try:
                data, mtime = _owned_file(folder, name, uid)
                entry = shareable(json.loads(data.decode('utf-8')), stamp=name[:15])
            except (OSError, ValueError, RecursionError):  # JSON and Unicode errors included
                unreadable += 1
                continue
            if entry is LEGACY:
                continue  # the first day's publish format: known, not damage
            if entry is None:
                # handoff.py writes only steps' records under these names: one that isn't is
                # damaged, and the answer says it isn't whole (Codex's review of 306637c).
                unreadable += 1
                continue
            entry['recorded_at'] = mtime
            if SECRET_RE.search(json.dumps(entry)):  # can't happen with checked fields
                unreadable += 1
                continue
            out.append(entry)
        return out, not more and not unreadable, unreadable, 'ok'
    finally:
        os.close(folder)


def peer_uid(conn):
    """The account on the other end of a Unix socket, from the kernel, or None."""
    try:
        creds = conn.getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, struct.calcsize('3i'))
    except OSError:
        return None
    return struct.unpack('3i', creds)[1]


def _read_request(conn):
    data = b''
    try:
        while len(data) < MAX_REQUEST and not data.endswith(b'\n'):
            chunk = conn.recv(MAX_REQUEST - len(data))
            if not chunk:
                break
            data += chunk
    except OSError:
        pass  # an incomplete request is simply not a request
    return data


def handle(conn, journal, uid, caller_uid):
    """Serve one connection. Returns what happened, for the helper's own log line."""
    conn.settimeout(TIMEOUT)
    try:
        # Read first (at most MAX_REQUEST bytes): hanging up on unread bytes resets the
        # connection, and a refused caller should see "refused", not an error.
        request = _read_request(conn)
        if peer_uid(conn) != caller_uid:
            conn.sendall(REFUSED)
            return 'refused: wrong account'
        if request != REQUEST:
            conn.sendall(REFUSED)
            return 'refused: not a records request'
        found, complete, unreadable, folder = records(journal, uid)
        lines = [json.dumps(r, sort_keys=True) for r in found]
        lines.append(json.dumps({'end': True, 'journal': folder, 'records': len(found),
                                 'complete': complete, 'unreadable': unreadable}))
        conn.sendall(('\n'.join(lines) + '\n').encode('utf-8'))
        return 'sent %d record(s)%s' % (len(found), '' if complete else ', not all')
    except OSError:
        return 'error: connection'


def systemd_socket():
    """The listening socket systemd handed this process (socket activation), or exit."""
    if os.environ.get('LISTEN_PID') != str(os.getpid()) or os.environ.get('LISTEN_FDS') != '1':
        sys.exit('STOP: run by systemd with one socket (billy-records@.socket)')
    listener = socket.socket(fileno=3)
    if listener.family != socket.AF_UNIX:
        sys.exit('STOP: the socket is not a Unix socket')
    return listener


def serve(listener, journal, uid, caller_uid, once=False):
    while True:
        conn, _ = listener.accept()
        with conn:
            result = handle(conn, journal, uid, caller_uid)
        print('records: ' + result, flush=True)
        if once:
            return


def ask(path, timeout=ASK_TIMEOUT):
    """install.sh's proof: ask as the current account; the reply's last line, or what failed.
    Reads the whole reply, however long, keeping only its tail, so a large but valid answer
    still shows its last line (Codex's review of b1a5585)."""
    try:
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as conn:
            conn.settimeout(timeout)
            conn.connect(path)
            conn.sendall(REQUEST)
            tail = b''
            while True:
                chunk = conn.recv(65536)
                if not chunk:
                    break
                tail = (tail + chunk)[-TAIL:]
    except OSError as error:
        return 'error: ' + (error.strerror or type(error).__name__)
    lines = tail.decode('utf-8', 'replace').splitlines()
    return lines[-1] if lines else 'error: empty reply'


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    sub = parser.add_subparsers(dest='command', required=True)
    sub.add_parser('serve').add_argument('--caller', required=True,
                                         help="the only account answered (the fetcher's)")
    sub.add_parser('ask').add_argument('socket')
    args = parser.parse_args(argv)
    if args.command == 'ask':
        last = ask(args.socket)
        print(last)
        return 0 if last.startswith('{"end": true') else 2
    caller = pwd.getpwnam(args.caller).pw_uid
    uid = os.getuid()
    if uid == 0 or caller in (0, uid):
        sys.exit('STOP: run as the record writer, answering another, unprivileged account')
    home = pwd.getpwuid(uid).pw_dir
    journal = os.path.join(home, '.local', 'state', 'billy', 'runs')
    print('records: ready', flush=True)
    serve(systemd_socket(), journal, uid, caller)
    return 0


if __name__ == '__main__':
    sys.exit(main())
