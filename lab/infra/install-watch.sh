#!/bin/bash
# EC2가 켜져 있을 때만 작동한다. 스케줄러와 IAM 권한은 건드리지 않는다.
set -euo pipefail
cd /opt/outing/releases
test -f watch.py
install -d -m 700 /var/lib/outing-watch
install -m 600 -o root -g root watch.py /var/lib/outing-watch/worker.py
cat >/etc/systemd/system/outing-watch.service <<'UNIT'
[Unit]
Description=Check local HTTP response on the outing lab host
After=docker.service outing.service
[Service]
Type=oneshot
ExecStart=/usr/bin/python3 -I -B /var/lib/outing-watch/worker.py
TimeoutStartSec=52
ProtectHome=true
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/var/lib/outing-watch
PrivateTmp=true
RestrictAddressFamilies=AF_INET AF_UNIX
IPAddressDeny=any
IPAddressAllow=localhost
UNIT
cat >/etc/systemd/system/outing-watch.timer <<'UNIT'
[Unit]
Description=Observe only while the lab host is running
[Timer]
OnCalendar=*-*-* *:*:00 Asia/Seoul
AccuracySec=1s
RandomizedDelaySec=0
Persistent=false
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now outing-watch.timer
systemctl start outing-watch.service
