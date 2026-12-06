#!/bin/sh
# One-time setup on the server, run with sudo by the owner:  sudo sh install.sh <folder>
# <folder> holds the hash-checked copies of preflight.py, pr_test.py, handoff.py, records.py and
# review-schema.json. Safe to re-run.
#
# Splits Billy across two Unix users so the reviewer can never read the publisher's key:
#   agent      runs Codex (its sign-in stays in /home/agent/.codex); cannot read the key
#   billy-pub  holds the key in /var/lib/billy-pub/.config/billy; never runs Codex
#   billy-stop owns /var/lib/billy-control and only ever sets the stop marker STOP there;
#              agent and billy-pub can read it but never set, replace or clear it
# Mission Control's fetcher reads what each step's run record says by asking records.py, which
# runs as each writer (agent, billy-pub) on its own socket and answers only the fetcher's account
# (issue #228): no shared folder, and no record copied anywhere. Its two services start only once
# the fetcher's account exists.
# The scripts live root-owned in /opt/billy, so neither user can change them.
set -eu
[ "$(id -u)" = 0 ] || { echo "STOP: run with sudo"; exit 1; }
SRC=${1:?folder with the downloaded files}
PUB=billy-pub
PH=/var/lib/billy-pub
OLD=/home/agent/.config/billy

STOPPER=billy-stop
CONTROL=/var/lib/billy-control
# Mission Control's fetcher (billy-mission-control, phase A5a): the only account the run-record
# helper answers.
FETCHER=mc-fetcher
RECORDS_RUN=/run/billy-records
id "$PUB" >/dev/null 2>&1 || useradd --system --home-dir "$PH" --create-home --shell /usr/sbin/nologin "$PUB"
chmod 700 "$PH"
install -d -o "$PUB" -g "$PUB" -m 700 "$PH/.config" "$PH/.config/billy" "$PH/.cache"

# Move the key and its config out of agent's home (copy, check, then shred the old copy).
for f in app.pem app.json; do
  if [ -f "$OLD/$f" ]; then
    install -o "$PUB" -g "$PUB" -m 600 "$OLD/$f" "$PH/.config/billy/$f"
    cmp -s "$OLD/$f" "$PH/.config/billy/$f" && shred -u "$OLD/$f"
  fi
done

install -d -o root -g root -m 755 /opt/billy
for f in preflight.py pr_test.py handoff.py records.py review-schema.json; do
  install -o root -g root -m 644 "$SRC/$f" "/opt/billy/$f"
done
# Reviews pass from agent (writes) to billy-pub (reads) through this folder only.
install -d -o agent -g "$PUB" -m 2750 /var/lib/billy-reviews
# Private repositories' commits pass the other way, billy-pub (writes) to agent (reads), as git
# bundles: the reviewer never holds a GitHub credential.
install -d -o "$PUB" -g agent -m 2750 /var/lib/billy-sources
# The stop marker's folder: readable by everyone, writable only by billy-stop. While
# $CONTROL/STOP exists, every Billy step refuses (docs/agents/billy.md, "The stop marker").
id "$STOPPER" >/dev/null 2>&1 || useradd --system --no-create-home --home-dir /nonexistent \
  --shell /usr/sbin/nologin "$STOPPER"
[ ! -L "$CONTROL" ] || { echo "STOP: $CONTROL is a symlink"; exit 1; }
install -d -o "$STOPPER" -g "$STOPPER" -m 755 "$CONTROL"
# Old copies in agent's home are replaced by /opt/billy.
rm -rf /home/agent/.local/lib/billy
chmod 700 /home/agent/.codex 2>/dev/null || true

sudo -u "$PUB" python3 -c 'import cryptography' 2>/dev/null || apt-get install -y python3-cryptography

[ -f "$PH/.config/billy/app.pem" ] || { echo "STOP: key not found in $PH/.config/billy"; exit 1; }
if [ -e "$OLD/app.pem" ]; then echo "STOP: the old key copy is still in $OLD"; exit 1; fi
if sudo -u agent test -r "$PH/.config/billy/app.pem"; then echo "STOP: agent can still read the key"; exit 1; fi
for u in agent "$PUB"; do
  if sudo -u "$u" test -w "$CONTROL"; then echo "STOP: $u can write to $CONTROL"; exit 1; fi
  probe="$CONTROL/.probe-$$"
  if sudo -u "$u" sh -c "touch '$probe'" 2>/dev/null; then
    rm -f "$probe"; echo "STOP: $u could create a file in $CONTROL"; exit 1
  fi
done
stat -c '%U:%G %a %n' "$PH" "$PH/.config/billy/app.pem" "$PH/.config/billy/app.json" \
  /opt/billy /opt/billy/* /var/lib/billy-reviews /var/lib/billy-sources /home/agent/.codex "$CONTROL"
if [ -e "$CONTROL/STOP" ] || [ -L "$CONTROL/STOP" ]; then
  echo "stop_marker=SET (Billy refuses every step until the owner clears it)"
else
  echo "stop_marker=clear"
fi
# The run-record helper (issue #228): one locked-down service per writer, started by its socket.
# It reads only its own user's run records and answers only the fetcher's account: the kernel
# says who is asking (records.py), and the socket's group lets only the fetcher connect.
if id "$FETCHER" >/dev/null 2>&1; then
  cat > /etc/systemd/system/billy-records@.socket <<UNIT
[Unit]
Description=Billy run records for Mission Control, as %i (issue #228)

[Socket]
ListenStream=$RECORDS_RUN/%i.sock
SocketUser=%i
SocketGroup=$FETCHER
SocketMode=0660
RemoveOnStop=yes

[Install]
WantedBy=sockets.target
UNIT
  cat > /etc/systemd/system/billy-records@.service <<UNIT
[Unit]
Description=Billy run records for Mission Control, as %i (issue #228)
Requires=billy-records@%i.socket

[Service]
User=%i
ExecStart=/usr/bin/python3 -I /opt/billy/records.py serve --caller $FETCHER
Environment=PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
NoNewPrivileges=yes
CapabilityBoundingSet=
PrivateNetwork=yes
RestrictAddressFamilies=AF_UNIX
ProtectSystem=strict
ProtectHome=read-only
InaccessiblePaths=-/home/agent/.codex -$PH/.config
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectKernelLogs=yes
ProtectControlGroups=yes
ProtectClock=yes
ProtectHostname=yes
RestrictNamespaces=yes
RestrictRealtime=yes
RestrictSUIDSGID=yes
LockPersonality=yes
MemoryDenyWriteExecute=yes
SystemCallArchitectures=native
UMask=0077
UNIT
  systemctl daemon-reload
  systemd-analyze verify billy-records@agent.socket billy-records@agent.service
  for u in agent "$PUB"; do
    # A changed script is picked up by a new process: stop any running one first.
    systemctl stop "billy-records@$u.service" 2>/dev/null || true
    systemctl enable --now "billy-records@$u.socket"
  done
  # Proofs: the fetcher gets each writer's answer; every other account is refused.
  for u in agent "$PUB"; do
    # This proves who is answered, and that the helper trusts and reads its user's journal
    # folder: "ok", or "missing" before that user's first step. A helper that rejected its folder
    # says "untrusted" and stops here (Codex's review of b1a5585). It doesn't vouch for each
    # record: a damaged one is counted in every answer ("unreadable") for Mission Control to
    # show, and never blocks an install (Codex's reviews of 62cb854 and 0e2a03c).
    said=$(sudo -u "$FETCHER" python3 -I /opt/billy/records.py ask "$RECORDS_RUN/$u.sock" 2>/dev/null || true)
    case "$said" in
      '{"end": true, "journal": "ok", '*|'{"end": true, "journal": "missing", '*) ;;
      # Said in words, never the reply itself, which could hold anything (Codex's review of
      # 6782f1f).
      *'"journal": "untrusted"'*) echo "STOP: $u's run-record helper doesn't trust its journal folder"; exit 1 ;;
      error:*) echo "STOP: the fetcher got no answer from $u's run-record helper"; exit 1 ;;
      *) echo "STOP: the fetcher got an unexpected reply from $u's run-record helper"; exit 1 ;;
    esac
    for other in agent "$PUB" "$STOPPER" mission-control; do
      id "$other" >/dev/null 2>&1 || continue
      # Refused means exactly that: the helper's "refused", or the socket's permissions denying
      # the connection. A timeout or any other failure proves nothing (Codex's review of
      # 306637c).
      said=$(sudo -u "$other" python3 -I /opt/billy/records.py ask "$RECORDS_RUN/$u.sock" 2>/dev/null || true)
      case "$said" in
        refused|"error: Permission denied") ;;
        *) echo "STOP: $other was not clearly refused by $u's run-record helper"; exit 1 ;;
      esac
    done
  done
  stat -c '%U:%G %a %n' "$RECORDS_RUN/agent.sock" "$RECORDS_RUN/$PUB.sock"
  echo "records_answer_fetcher_only=yes"
else
  echo "records_helper=not started (no account $FETCHER yet)"
fi
echo "Installed files (compare with the merged commit):"
sha256sum /opt/billy/*
echo "agent_cannot_read_key=yes"
echo "stop_marker_protected=yes"
