# Velora — setting up a box, from blank Ubuntu to HTTPS

Every command, in order. Tested shape: Ubuntu 24.04 LTS, amd64 or arm64. Replace
`velora.example.com` and `you`. Where Velora should run is ADR 012: a home box behind Tailscale
for daily use; a small VPS to practise this runbook.

## 1. A user, SSH, firewall

```sh
# as root on a fresh VPS
adduser you && usermod -aG sudo you
mkdir -p /home/you/.ssh && cp ~/.ssh/authorized_keys /home/you/.ssh/ && chown -R you: /home/you/.ssh
# sshd: keys only, no root
sed -i 's/^#\?PasswordAuthentication .*/PasswordAuthentication no/; s/^#\?PermitRootLogin .*/PermitRootLogin no/' /etc/ssh/sshd_config
systemctl reload ssh
ufw default deny incoming && ufw allow OpenSSH && ufw allow 80,443/tcp && ufw enable
```

Verify **from another machine** that only 22, 80 and 443 answer: `nmap -Pn velora.example.com`.
Port 8080 must not be reachable (the server binds 127.0.0.1).

## 2. Packages

```sh
sudo apt update && sudo apt install -y postgresql ffmpeg rsync curl debian-keyring debian-archive-keyring apt-transport-https
# Caddy (official repo)
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```

## 3. The service user, directories, database

```sh
sudo useradd --system --home /var/lib/velora --shell /usr/sbin/nologin velora
sudo mkdir -p /opt/velora/releases /opt/velora/bin /srv/velora/media/movies /srv/velora/media/comics /var/backups/velora /etc/velora
sudo chown -R you: /opt/velora                 # deploys write here as you
sudo chown velora: /var/backups/velora
# Peer auth over the Unix socket: OS user velora = DB role velora, no password anywhere.
sudo -u postgres createuser velora
sudo -u postgres createdb -O velora velora
sudo -u postgres psql -d velora -c 'create extension if not exists pg_trgm'   # migration 0008 needs it
```

Put the library in `/srv/velora/media`, one folder per account named after its username
(`/srv/velora/media/<username>/movies/<actor>/…`, `/srv/velora/media/<username>/comics/<title>/…`),
readable by `velora`: `sudo chmod -R o+rX /srv/velora/media`. A user sees only their own folder.

The service can't change the library, so "Delete" in the app's bin answers that it isn't allowed
(moving to the bin and restoring work). To allow deleting, edit the unit as its comment says and
give `velora` write access to the video folders:
`sudo setfacl -R -m u:velora:rwX -m d:u:velora:rwX /srv/velora/media`.

## 4. Config, units, Caddy

From your laptop, in the repo:

```sh
scp deploy/env.example deploy/velora.service deploy/velora-backup.service deploy/velora-backup.timer deploy/Caddyfile you@box:/tmp/
```

On the box:

```sh
sudo install -m 640 -o root -g velora /tmp/env.example /etc/velora/env   # then edit it
sudo install -m 644 /tmp/velora*.service /tmp/velora-backup.timer /etc/systemd/system/
sudo install -m 644 /tmp/Caddyfile /etc/caddy/Caddyfile                 # set your domain
# Let deploys restart the service without a password, and nothing else:
echo 'you ALL=(root) NOPASSWD: /usr/bin/systemctl restart velora, /usr/bin/systemctl status velora' | sudo tee /etc/sudoers.d/velora
echo 'you ALL=(velora) NOPASSWD: /bin/bash' | sudo tee -a /etc/sudoers.d/velora   # migrate as velora
sudo systemctl daemon-reload && sudo systemctl enable velora velora-backup.timer
sudo systemctl reload caddy
```

DNS: an A/AAAA record for `velora.example.com` → the box. Caddy fetches the certificate on the
first request; check with `curl -I https://velora.example.com/health`.

**Home box instead of a VPS (ADR 012):** skip Caddy and DNS; install Tailscale and run
`sudo tailscale serve --bg --https=443 http://127.0.0.1:8080`. The app's URL becomes
`https://<box>.<tailnet>.ts.net`, reachable only by your devices.

## 5. First deploy and an account

```sh
VELORA_HOST=you@box ./deploy/deploy.sh              # build → copy → migrate → switch → restart → health
ssh you@box 'sudo -u velora bash -c "set -a; . /etc/velora/env; set +a; /opt/velora/current/velora-admin create-user me"'
ssh you@box 'journalctl -u velora -n 20 --no-pager'   # scan done, listening
```

Then **roll back on purpose once**, and forward again:

```sh
VELORA_HOST=you@box ./deploy/rollback.sh
VELORA_HOST=you@box ./deploy/deploy.sh
```

`systemctl stop velora` should show `shutting down` → `stopped` in the journal within a second or
two: the drain from M13.

## 6. Backups — and one restore, timed

The timer dumps nightly at ~03:30 into `/var/backups/velora` (14 kept) and copies the newest to
`VELORA_BACKUP_REMOTE` if set. Run one now and restore it:

```sh
sudo systemctl start velora-backup && journalctl -u velora-backup -n 5 --no-pager
sudo -u velora /opt/velora/bin/restore.sh "$(ls -1t /var/backups/velora/*.dump | head -1)" velora_restore
```

The restore prints row counts to compare with the live database, and the commands to swap it in.
A backup you have never restored is a hope, not a backup.

## 7. The app

Production builds can't use plain HTTP (App Transport Security). Point the app at HTTPS:
`EXPO_PUBLIC_API_URL=https://velora.example.com` in `mobile/eas.json` (the `production` profile),
then `npx eas-cli@latest build --profile production`. Note your upload bandwidth: a film streams
at its own bitrate (no transcoding, ADR 005), so an 8 Mbit/s file needs 8 Mbit/s of upload.

## Day-2 commands

| | |
|---|---|
| logs | `journalctl -u velora -f` (JSON; `| jq` helps) |
| status | `systemctl status velora` · `curl -s localhost:8080/metrics` on the box |
| rescan | the app's pull-to-refresh, or `curl -X POST -H "Authorization: Bearer …" https://…/api/scan` |
| new user / password | `velora-admin create-user <name>` / `set-password <name>` (as velora, with the env) |
| what's deployed | `readlink /opt/velora/current` |
