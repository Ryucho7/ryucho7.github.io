#!/bin/bash
# 네트워크·메모리 사용을 분리하고 공개 중계 전용 프로세스에는 AWS API 권한을 주지 않는다.
set -euo pipefail
cd /opt/outing/releases
chmod 755 /opt/outing /opt/outing/releases
chmod 644 ./*.jar ./*.py */src/main/resources/*.sql */src/main/resources/sql/*.sql
python3 launch.py
cat >/etc/systemd/system/outing.service <<'EOF'
[Unit]
After=docker.service
Requires=docker.service
[Service]
WorkingDirectory=/opt/outing/releases
ExecStart=/usr/bin/python3 -B hub.py --relay
Restart=always
DynamicUser=true
StateDirectory=outing
Environment=FLOW_HOME=/var/lib/outing
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now outing
# EC2가 켜져 있을 때만 로컬 HTTP 무응답을 감시한다.
bash install-watch.sh
