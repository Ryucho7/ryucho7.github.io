"""주문·정산 비상 배포. 검증한 JAR만 기존 서비스별 SSM 문서에 맡긴다."""
import argparse
import json
import os
import re
import subprocess
import time
import zipfile
from common import ROOT, Lab, build_env, git, outputs, record, remote, require, run, sha, snapshot

# 운영 브랜치와 파일명은 두 저장소의 verify.yml과 일치해야 한다.
TARGETS = {
    'orders': ('JUNE_PROJECT','orderflow','feature/14-gradle','orderflow-0.1.0-SNAPSHOT.jar'),
    'settlement': ('SettlementFlow','settlementflow','main','settlementflow-0.1.0.jar')
}
# 기존 문서 v2의 버킷 이름만 치환한 값. 문서가 변경되면 잠금·복구 계약부터 다시 확인한다.
PROGRAMS = {'orders':'b1624bedbb181dd04c9e2bd610918f6949133cac27786a547e0c0580328ad537',
            'settlement':'553fe8c94dcef58022e2e4f40b7d2aec4f9c571c7b44f6cb6596a08746422ab4'}
CI = 'ryucho7-flow-delivery-12'


def build(flow):
    folder, _, branch, jar = TARGETS[flow]
    repo = ROOT.parent / folder
    commit, base = snapshot(repo, 'refs/heads/'+branch)
    src = base/'src'
    print(flow, commit, base, flush=True)
    if os.name != 'nt':
        (src/'gradlew').chmod(0o755)
    cmd = [str(src/'gradlew.bat') if os.name == 'nt' else './gradlew','--no-daemon','clean','build']
    subprocess.run(cmd, cwd=src, env=build_env(), check=True)
    if flow == 'orders':
        require((src/'ledger/build/libs/ledger-0.1.0-SNAPSHOT.jar').is_file(), '원장 JAR 누락')
    path = src/'build/libs'/jar
    with zipfile.ZipFile(path) as archive:
        require(archive.testzip() is None and any(n.startswith('BOOT-INF/classes/db/migration/V')
                for n in archive.namelist()), 'JAR 또는 마이그레이션 검사 실패')
    data = path.read_bytes()
    print('빌드 검증 완료', sha(data))
    return commit, data


def plan(flow, commit, state):
    """CI 번호를 선점하지 않고 현재 번호의 다음 시도만 쓴다. 같은 커밋은 재기동하지 않는다."""
    match = re.fullmatch(r'([1-9]\d{0,9}) ([1-9]\d{0,5}) ([0-9a-f]{40})', state)
    require(match, '기존 배포 상태 불명')
    seq, attempt, old = match.groups()
    require(old != commit and int(attempt)<999999, '동일 버전 또는 시도 한도 도달')
    repo = ROOT.parent / TARGETS[flow][0]
    git(repo, 'merge-base','--is-ancestor',old,commit)
    paths = ['src/main','build.gradle','settings.gradle','gradle','gradlew',
             'ledger/build.gradle' if flow=='orders' else 'ui']
    require(git(repo,'diff','--name-only',old,commit,'--',*paths), '실행 코드 변경 없음')
    return f'{flow}/{seq}-{int(attempt)+1}-{commit}'


def state_script(flow):
    """읽기 전용 점검. 입력받은 명령·경로를 연결하지 않고 두 고정 서비스만 허용한다."""
    app = {'orders':'api','settlement':'app'}[flow]
    return f"""set -eu
cd /opt/flow
exec 9<.delivery.lock
flock -sn 9
test -f ready && test ! -e .delivery-pending || exit 1
id=$(docker compose --project-directory /opt/flow/{flow} -p ryu07-{flow} ps -q {app})
commit=$(docker inspect -f '{{{{ index .Config.Labels "io.ryucho7.commit" }}}}' "$id")
test "$(sha256sum {flow}/ci.jar | cut -d' ' -f1)" = "$(docker exec "$id" sha256sum /app/app.jar | cut -d' ' -f1)"
printf '%s %s' "$(cat {flow}/ci.sequence)" "$commit"
"""


def outcome(raw, digest):
    """오래된 결과나 다른 빌드의 응답을 성공으로 처리하지 않는다."""
    for status in ('VERIFIED','ROLLED_BACK','REJECTED','MANUAL_CHECK'):
        if raw == f'{status} {digest}\n'.encode():
            return status
    return 'UNKNOWN'


class Service:
    def __init__(self, lab, flow):
        self.flow = flow
        self.host, self.bucket = lab.values['Instance'], lab.values['Bucket']
        self.ssm, self.s3 = lab.client('ssm'), lab.client('s3')
        stack = lab.stack(CI)
        require({'Key':'Parent','Value':lab.parent['StackId']} in stack['Tags'], '배포 스택 연결 확인 필요')
        self.doc = outputs(stack)[flow.title()+'Document']
        doc = self.ssm.get_document(Name=self.doc)
        body = json.loads(doc['Content'])
        steps = body['mainSteps']
        require(doc['DocumentVersion']=='2' and len(steps)==1 and steps[0]['action']=='aws:runShellScript'
                and len(steps[0]['inputs']['runCommand'])==1 and
                sha(steps[0]['inputs']['runCommand'][0].replace(self.bucket,'BUCKET').encode())==PROGRAMS[flow],
                '기존 SSM 배포 문서 확인 필요')

    def state(self):
        info = self.ssm.describe_instance_information(Filters=[dict(Key='InstanceIds',Values=[self.host])])
        require(any(x['PingStatus']=='Online' for x in info['InstanceInformationList']), 'SSM 오프라인 · 자동 기동 안 함')
        cid = self.ssm.send_command(InstanceIds=[self.host],DocumentName='AWS-RunShellScript',
                  Parameters={'commands':[state_script(self.flow)]},TimeoutSeconds=30)['Command']['CommandId']
        self.ssm.get_waiter('command_executed').wait(CommandId=cid,InstanceId=self.host,
                                                     WaiterConfig={'Delay':2,'MaxAttempts':20})
        result = self.ssm.get_command_invocation(CommandId=cid,InstanceId=self.host)
        require(result['Status']=='Success', '기존 실행본 조회 실패')
        return result['StandardOutputContent'].strip()

    def result(self, key, digest, polls=1):
        from botocore.exceptions import ClientError
        for n in range(polls):
            if n:
                time.sleep(9)
            try:
                raw = self.s3.get_object(Bucket=self.bucket,Key='results/'+key)['Body'].read()
                return outcome(raw, digest)
            except ClientError as e:
                if e.response['Error']['Code']!='NoSuchKey':
                    raise
        return 'UNKNOWN'

    def publish(self, commit, data):
        _, name, branch, _ = TARGETS[self.flow]
        def latest():
            require(remote(name, branch)==commit, '원격 브랜치가 빌드한 커밋과 다릅니다.')
        latest()
        state = self.state()
        self.key = key = plan(self.flow, commit, state)
        digest = sha(data)
        seq, attempt, _ = key.split('/')[1].split('-')
        record('jar.prepare',key=key,digest=digest)
        print('결과 조회용 인자', self.flow, 'status', key, digest, flush=True)
        # 응답 유실·동시 실행 때 같은 좌표의 재전송을 막는다. 버킷 수명 이후에는 SSM 이력도 확인한다.
        self.s3.put_object(Bucket=self.bucket,Key='apps/'+key+'.jar',Body=data,IfNoneMatch='*')
        require(self.state()==state, '서버 버전 변경 · 배포 중단')
        latest()
        params = dict(Commit=[commit],Digest=[digest],Sequence=[seq],Attempt=[attempt])
        record('jar.send',key=key,digest=digest)
        command = self.ssm.send_command(InstanceIds=[self.host],DocumentName=self.doc,DocumentVersion='2',
                                        Parameters=params,TimeoutSeconds=120)
        print('SSM 접수', command['Command']['CommandId'], flush=True)
        return self.result(key, digest, 168)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('flow',choices=TARGETS)
    parser.add_argument('action',choices=['build','deploy','status'])
    parser.add_argument('receipt', nargs='*')
    parser.add_argument('--confirm')
    args = parser.parse_args()
    if args.action=='status':
        require(len(args.receipt)==2 and re.fullmatch(args.flow+r'/[1-9]\d{0,9}-[1-9]\d{0,5}-[a-f0-9]{40}',args.receipt[0])
                and re.fullmatch('[a-f0-9]{64}',args.receipt[1]), '결과 키와 SHA-256 확인 필요')
        result = Service(Lab(),args.flow).result(*args.receipt)
    else:
        require(not args.receipt, '불필요한 인자')
        commit, data = build(args.flow)
        if args.action=='build':
            return
        require(args.confirm == commit, '배포할 전체 커밋을 --confirm 으로 지정하세요.')
        service = Service(Lab(),args.flow)
        result = service.publish(commit,data)
    record('jar.result',flow=args.flow,result=result,key=args.receipt[0] if args.receipt else service.key)
    print(result)
    require(result=='VERIFIED', '배포 성공 미확인 · 재전송 전 서버와 SSM 이력 확인 필요')


if __name__=='__main__':
    run(main)
