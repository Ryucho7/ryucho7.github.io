#!/bin/bash
# 최초 기동에 전용 버킷의 이미지 묶음만 내려받는다. 앱은 검증 후 SSM에서 시작한다.
set -euo pipefail
umask 077
mkdir -p /opt/outing
cd /opt/outing
dnf install -y docker
systemctl enable --now docker amazon-ssm-agent
# 작은 실습 서버의 기동 순간에 필요한 메모리를 암호화된 루트 볼륨으로 보완한다.
dd if=/dev/zero of=/swapfile bs=1M count=4096 status=none
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile swap swap defaults 0 0' >> /etc/fstab
for i in $(seq 1 150);do
  aws s3 cp 's3://${Bundle}/runtime.tar' runtime.tgz --region ap-southeast-2 --only-show-errors && break
  sleep 8
done
echo '${RuntimeHash}  runtime.tgz' | sha256sum -c -
docker load -i runtime.tgz
touch images-ready
