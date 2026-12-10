"""Tests for Billy's run-record helper (issue #228): what it shares, what it reads, and who it
answers. No network, no key, no GitHub; synthetic records only.

    python3 -m unittest scripts/billy/test_records.py -v
"""

import json
import os
import shutil
import socket
import sys
import tempfile
import threading
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hashlib  # noqa: E402

import records  # noqa: E402

SHA = 'a' * 40
SHA2 = 'b' * 40
UID = os.getuid()


def review(**over):
    entry = {'step': 'review', 'repo': 'billy-mission-control', 'sha': SHA, 'source': 'claude/x',
             'merge_base': SHA2, 'reviewed_at': 1764950400.5,
             'verdict': 'changes_needed', 'summary': 'Free text Codex wrote.',
             'findings': [{'severity': 'blocking', 'title': 'words', 'problem': 'more words'},
                          {'severity': 'note', 'title': 't', 'problem': 'p'}]}
    entry.update(over)
    return entry


def publish(**over):
    entry = {'step': 'publish', 'repo': 'ai-medicine-collective', 'sha': SHA, 'source': 'claude/x',
             'branch': 'agent/x-aaaaaaa',
             'pr': 'https://github.com/DrZaff/ai-medicine-collective/pull/229', 'pr_head': SHA}
    entry.update(over)
    return entry


class Shareable(unittest.TestCase):
    def test_only_checked_fields_and_no_free_text(self):
        out = records.shareable(review())
        self.assertEqual(out, {
            'step': 'review', 'repo': 'billy-mission-control', 'sha': SHA, 'merge_base': SHA2,
            'reviewed_at': 1764950400.5, 'verdict': 'changes_needed',
            'findings': [{'severity': 'blocking'}, {'severity': 'note'}],
            'source_id': hashlib.sha256(b'claude/x').hexdigest()})
        text = json.dumps(records.shareable(publish()))
        for gone in ('claude/x', 'agent/x', 'Free text', 'words'):
            self.assertNotIn(gone, text)

    def test_branches_are_shared_only_as_their_hash(self):
        # Codex's review of 65920f7 (billy-mission-control): Mission Control must tell which
        # branch a review was of, and never see the name.
        out = records.shareable(publish())
        self.assertEqual(out['source_id'], hashlib.sha256(b'claude/x').hexdigest())
        self.assertEqual(out['branch_id'], hashlib.sha256(b'agent/x-aaaaaaa').hexdigest())
        self.assertEqual(records.branch_id('claude/x'), out['source_id'])
        for bad in (None, '', 7, ['claude/x'], 'x' * (records.MAX_BRANCH + 1)):
            with self.subTest(bad=bad):
                self.assertIsNone(records.branch_id(bad))
        # A review or publish without its branch, or with a bad one, is damaged, not weaker.
        for bad in (
            {k: v for k, v in review().items() if k != 'source'},
            review(source=''),
            {k: v for k, v in publish().items() if k != 'branch'},
            publish(source=7),
        ):
            with self.subTest(bad=bad):
                self.assertIsNone(records.shareable(bad))
        # A fetch needs neither, and shares neither name.
        fetch = {'step': 'fetch', 'repo': 'ai-medicine-collective', 'sha': SHA, 'main': SHA2,
                 'fetched_at': 1764950400, 'via': 'GitHub', 'files': 3, 'source': 'claude/x'}
        self.assertNotIn('claude/x', json.dumps(records.shareable(fetch)))

    def test_a_publish_keeps_its_pr_and_head(self):
        out = records.shareable(publish(failed='PR head is not the reviewed commit'))
        self.assertEqual(out['pr'], 229)  # the number alone (Codex's review of 306637c)
        self.assertEqual(out['pr_head'], SHA)
        self.assertEqual(out['failed'], 'PR head is not the reviewed commit')

    def test_a_record_missing_or_spoiling_what_its_step_needs_is_not_shared(self):
        # Codex's review of b1a5585: a review without its verdict, or a publish without its PR,
        # was shared as a weaker record.
        for bad in (
            review(verdict='looks fine'),
            review(merge_base='not a sha'),
            review(reviewed_at=True),
            review(findings=[{'severity': 'blocking'}, {'severity': 'urgent'}]),
            review(findings='none'),
            {k: v for k, v in review().items() if k != 'verdict'},
            publish(pr='https://github.com/someone/else/pull/1'),
            # Another repository than the record's own, or text in the repository part.
            publish(pr='https://github.com/DrZaff/billy-mission-control/pull/1'),
            publish(pr='https://github.com/DrZaff/%s/pull/1' % ('gh' + 'p_' + 'a' * 26)),
            publish(pr='https://github.com/DrZaff/ai-medicine-collective/pull/0'),
            publish(pr=7),
            {k: v for k, v in publish().items() if k != 'pr_head'},
            {'step': 'fetch', 'repo': 'ai-medicine-collective', 'sha': SHA, 'main': SHA2,
             'fetched_at': 1764950400, 'via': 'GitHub'},  # no file count
        ):
            with self.subTest(bad=bad):
                self.assertIsNone(records.shareable(bad))

    def test_an_optional_bad_value_is_dropped_never_passed_on(self):
        out = records.shareable(publish(failed='something else'))
        self.assertNotIn('failed', out)
        fetch = {'step': 'fetch', 'repo': 'ai-medicine-collective', 'sha': SHA, 'main': SHA2,
                 'fetched_at': 1764950400, 'via': 'GitHub', 'files': 3, 'source': 'claude/x'}
        self.assertEqual(set(records.shareable(fetch)),
                         {'step', 'repo', 'sha', 'main', 'fetched_at', 'via', 'files'})

    def test_records_from_before_records_named_their_repository(self):
        # Before 2026-11-14 handoff.py served only the website, and its records said so by
        # carrying no "repo" (the owner's decision, 2026-12-06).
        old = {k: v for k, v in review().items() if k != 'repo'}
        self.assertEqual(records.shareable(old, stamp='20261113-120000')['repo'],
                         'ai-medicine-collective')
        old_publish = {k: v for k, v in publish().items() if k != 'repo'}
        self.assertEqual(records.shareable(old_publish, stamp='20261112-120000')['pr'], 229)
        # On 2026-11-14 itself, up to the moment records started naming it (Codex's review of
        # 30aee3c: the whole day was refused).
        self.assertIsNotNone(records.shareable(old, stamp='20261114-233558'))
        # From then on, a record that lost its repository is damaged, never guessed (Codex's
        # review of 2e57374); so is one with no time, or an impossible date (30aee3c).
        for stamp in ('20261114-233559', '20261206-100000', None, '20261399-120000',
                      '20261113-250000', '2026111', 7):
            with self.subTest(stamp=stamp):
                self.assertIsNone(records.shareable(old, stamp=stamp))
        # The first day's publish format, before pr_head: known, skipped, not damage, but only
        # on that day, with a valid commit and PR link (Codex's review of 2e57374).
        first_day = {k: v for k, v in old_publish.items() if k != 'pr_head'}
        self.assertIs(records.shareable(first_day, stamp='20261110-093000'), records.LEGACY)
        self.assertIsNone(records.shareable(first_day, stamp='20261111-093000'))
        for spoiled in ({'step': 'publish'}, dict(first_day, sha='short'),
                        dict(first_day, pr='https://github.com/DrZaff/billy-mission-control/pull/1')):
            with self.subTest(spoiled=spoiled):
                self.assertIsNone(records.shareable(spoiled, stamp='20261110-093000'))
        # Only an absent repository is read this way: a wrong one is never replaced.
        self.assertIsNone(records.shareable(review(repo='other')))
        self.assertIsNone(records.shareable(review(repo=None)))
        # A record that names its repository still needs pr_head to be shared.
        self.assertIsNone(records.shareable({k: v for k, v in publish().items()
                                             if k != 'pr_head'}))

    def test_not_a_known_steps_record_is_not_shared(self):
        for entry in (None, [], 'text', {}, review(step='build'), review(repo='other'),
                      review(sha='short')):
            with self.subTest(entry=entry):
                self.assertIsNone(records.shareable(entry))


class Records(unittest.TestCase):
    def setUp(self):
        self.base = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.base, ignore_errors=True)
        self.journal = os.path.join(self.base, 'runs')
        os.mkdir(self.journal, 0o700)

    def put(self, name, entry=None, raw=None):
        with open(os.path.join(self.journal, name), 'wb') as f:
            f.write(raw if raw is not None else json.dumps(entry).encode())

    def test_newest_first_with_when_recorded(self):
        self.put('20261201-100000-11-aaaaaaaaaaaa.json', review())
        self.put('20261202-100000-12-aaaaaaaaaaaa.json', publish())
        found, complete, _, _folder = records.records(self.journal, UID)
        self.assertTrue(complete)
        self.assertEqual([r['step'] for r in found], ['publish', 'review'])
        self.assertTrue(all(isinstance(r['recorded_at'], int) for r in found))

    def test_no_journal_yet_is_an_empty_complete_answer(self):
        self.assertEqual(records.records(os.path.join(self.base, 'none'), UID), ([], True, 0, 'missing'))

    def test_a_named_file_that_isnt_a_steps_record_makes_the_answer_partial(self):
        # Codex's review of 306637c: a damaged record was skipped with complete still true.
        self.put('20261201-100000-11-aaaaaaaaaaaa.json', {'what': 'not a record'})
        self.assertEqual(records.records(self.journal, UID), ([], False, 1, 'ok'))

    def test_never_through_a_symlink_above_the_folder(self):
        # Codex's review of 306637c: O_NOFOLLOW guards only the last part of a path.
        self.put('20261201-100000-11-aaaaaaaaaaaa.json', review())
        os.symlink(self.base, os.path.join(self.base, 'up'))
        with self.assertRaises(OSError):
            records.records(os.path.join(self.base, 'up', 'runs'), UID)
        with self.assertRaises(OSError):
            records.records('relative/runs', UID)

    def test_records_past_the_cap_are_not_read_and_the_answer_says_it_is_cut(self):
        # Codex's reviews of 0e2a03c and 6782f1f: records past the cap aren't read, so a damaged
        # one there isn't counted; the answer says it is cut ("complete": false), and the reader
        # never takes it for all.
        self.put('20261202-100000-12-aaaaaaaaaaaa.json', review())
        self.put('20261201-100000-11-aaaaaaaaaaaa.json', raw=b'{')
        saved = records.MAX_RECORDS
        records.MAX_RECORDS = 1
        try:
            found, complete, unreadable, folder = records.records(self.journal, UID)
        finally:
            records.MAX_RECORDS = saved
        self.assertEqual((len(found), complete, unreadable, folder), (1, False, 0, 'ok'))

    def test_a_first_day_publish_is_skipped_but_a_newer_one_like_it_is_damage(self):
        first_day = {k: v for k, v in publish().items() if k not in ('repo', 'pr_head')}
        self.put('20261110-100000-11-aaaaaaaaaaaa.json', first_day)
        self.put('20261206-100000-13-aaaaaaaaaaaa.json', first_day)  # newer: damaged
        self.put('20261201-100000-12-aaaaaaaaaaaa.json', review())
        found, complete, unreadable, folder = records.records(self.journal, UID)
        self.assertEqual((len(found), complete, unreadable, folder), (1, False, 1, 'ok'))

    def test_only_handoff_names_are_read(self):
        self.put('notes.json', review())
        self.put('.20261201-100000-11-aaaaaaaaaaaa.json.tmp', review())
        self.assertEqual(records.records(self.journal, UID), ([], True, 0, 'ok'))

    def test_anything_unreadable_makes_the_answer_partial(self):
        self.put('20261201-100000-11-aaaaaaaaaaaa.json', review())
        cases = {
            'not json': b'{',
            'too large': b' ' * (records.MAX_FILE + 1),
            'not utf-8': b'\xff\xfe',
        }
        for i, (what, raw) in enumerate(cases.items()):
            with self.subTest(what=what):
                name = '20261202-10000%d-12-bbbbbbbbbbbb.json' % i
                self.put(name, raw=raw)
                found, complete, _, _folder = records.records(self.journal, UID)
                self.assertFalse(complete)
                self.assertEqual(len(found), 1)
                os.unlink(os.path.join(self.journal, name))

    def test_never_through_a_symlink_or_into_a_fifo(self):
        elsewhere = os.path.join(self.base, 'elsewhere.json')
        with open(elsewhere, 'w') as f:
            json.dump(review(), f)
        os.symlink(elsewhere, os.path.join(self.journal, '20261201-100000-11-aaaaaaaaaaaa.json'))
        os.mkfifo(os.path.join(self.journal, '20261202-100000-12-aaaaaaaaaaaa.json'))
        found, complete, _, _folder = records.records(self.journal, UID)  # returns: never blocks on the FIFO
        self.assertEqual((found, complete), ([], False))
        linked = os.path.join(self.base, 'linked')
        os.symlink(self.journal, linked)
        with self.assertRaises(OSError):
            records.records(linked, UID)  # the folder itself through a symlink

    def test_a_folder_others_can_open_or_another_owns_is_not_trusted(self):
        self.put('20261201-100000-11-aaaaaaaaaaaa.json', review())
        os.chmod(self.journal, 0o755)
        self.assertEqual(records.records(self.journal, UID), ([], False, 0, 'untrusted'))
        os.chmod(self.journal, 0o700)
        self.assertEqual(records.records(self.journal, UID + 1), ([], False, 0, 'untrusted'))

    def test_more_than_the_cap_is_partial(self):
        for i in range(3):
            self.put('2026120%d-100000-1%d-aaaaaaaaaaaa.json' % (i + 1, i), review())
        saved = records.MAX_RECORDS
        records.MAX_RECORDS = 2
        try:
            found, complete, _, _folder = records.records(self.journal, UID)
        finally:
            records.MAX_RECORDS = saved
        self.assertEqual((len(found), complete), (2, False))
        # Only cut to the newest: nothing unreadable, so install.sh accepts it (Codex's review
        # of 62cb854: a long, healthy history failed the install).
        self.assertEqual(_, 0)


class Serving(unittest.TestCase):
    """End to end over a real Unix socket: the reply's shape, and who gets it."""

    def setUp(self):
        self.base = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.base, ignore_errors=True)
        self.journal = os.path.join(self.base, 'runs')
        os.mkdir(self.journal, 0o700)
        with open(os.path.join(self.journal, '20261201-100000-11-aaaaaaaaaaaa.json'), 'w') as f:
            json.dump(review(), f)
        self.path = os.path.join(self.base, 'records.sock')
        self.listener = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.listener.bind(self.path)
        self.listener.listen(1)
        self.addCleanup(self.listener.close)

    def serve_once(self, caller_uid):
        thread = threading.Thread(
            target=records.serve,
            args=(self.listener, self.journal, UID, caller_uid),
            kwargs={'once': True}, daemon=True)
        thread.start()
        self.addCleanup(thread.join, 5)

    def raw(self, request):
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as conn:
            conn.settimeout(5)
            conn.connect(self.path)
            conn.sendall(request)
            reply = b''
            while True:
                chunk = conn.recv(65536)
                if not chunk:
                    return reply
                reply += chunk

    def test_the_caller_gets_checked_fields_then_the_end_line(self):
        self.serve_once(UID)
        lines = self.raw(records.REQUEST).decode().splitlines()
        self.assertEqual(json.loads(lines[-1]), {'end': True, 'journal': 'ok', 'records': 1, 'complete': True, 'unreadable': 0})
        # Exactly the text install.sh's proof matches (its case pattern).
        self.assertEqual(lines[-1], '{"end": true, "journal": "ok", "records": 1, "complete": true, "unreadable": 0}')
        record = json.loads(lines[0])
        self.assertEqual(record['verdict'], 'changes_needed')
        self.assertNotIn('summary', record)
        self.assertNotIn('source', record)

    def test_any_other_account_is_refused(self):
        self.serve_once(UID + 1)
        self.assertEqual(self.raw(records.REQUEST), records.REFUSED)

    def test_any_other_request_is_refused(self):
        self.serve_once(UID)
        self.assertEqual(self.raw(b'RECORDS ALL\n'), records.REFUSED)

    def test_ask_reads_a_long_answer_to_its_end_line(self):
        # Codex's review of b1a5585: it stopped at about 1 MiB and missed the end line.
        for i in range(2, 5002):  # well over 1 MiB of answer
            name = '2026%04d-100000-%d-aaaaaaaaaaaa.json' % (i, i)
            with open(os.path.join(self.journal, name), 'w') as f:
                json.dump(review(), f)
        saved = records.MAX_RECORDS
        records.MAX_RECORDS = 6000
        self.addCleanup(setattr, records, 'MAX_RECORDS', saved)
        self.serve_once(UID)
        last = records.ask(self.path)
        self.assertEqual(json.loads(last), {'end': True, 'journal': 'ok', 'records': 5001, 'complete': True, 'unreadable': 0})

    def test_ask_reports_the_end_line_only_when_answered(self):
        self.serve_once(UID)
        self.assertTrue(records.ask(self.path).startswith('{"end": true'))
        self.assertTrue(records.ask(os.path.join(self.base, 'none.sock')).startswith('error'))
        self.serve_once(UID + 1)
        self.assertEqual(records.ask(self.path), 'refused')
        self.assertEqual(records.main(['ask', os.path.join(self.base, 'none.sock')]), 2)


class Serve(unittest.TestCase):
    def test_it_refuses_to_answer_itself_or_root_or_run_as_root(self):
        me = __import__('pwd').getpwuid(UID).pw_name
        with self.assertRaises(SystemExit):
            records.main(['serve', '--caller', me])  # answering its own account
        with self.assertRaises(SystemExit):
            records.main(['serve', '--caller', 'root'])

    def test_without_systemds_socket_it_stops(self):
        os.environ.pop('LISTEN_PID', None)
        with self.assertRaises(SystemExit):
            records.systemd_socket()

    def test_it_writes_nothing(self):
        # The helper only reads: no call in it opens a file for writing, creates or removes one.
        text = open(records.__file__).read()
        for word in ("'w'", '"w"', 'O_WRONLY', 'O_RDWR', 'O_CREAT', 'unlink', 'rename', 'replace(',
                     'makedirs', 'mkdir', 'chmod'):
            self.assertNotIn(word, text, word)


if __name__ == '__main__':
    unittest.main()
