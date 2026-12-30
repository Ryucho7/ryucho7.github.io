"""30단계 공통 경계. 로컬 빌드에는 개인 AWS 세션을 전달하지 않는다."""
from datetime import datetime, timedelta, timezone
import json
import hashlib
import os
from pathlib import Path
import re
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[2]
WORK = Path(os.environ.get('FLOW_WORK', 'D:/UnionPOS-Data/JUNE_PROJECT/builds/direct30' if os.name == 'nt'
                           else str(Path.home() / '.orderflow/direct30')))
PARENT = 'ryucho7-flow-lab-07'
REGION = 'ap-southeast-2'


def require(test, message):
    if not test:
        raise ValueError(message)


def record(action, **fields):
    """중단된 작업을 재조회할 수 있도록 공개 버전과 결과 키만 한국시간으로 남긴다."""
    WORK.mkdir(parents=True,exist_ok=True)
    now = datetime.now(timezone(timedelta(hours=9))).isoformat(timespec='seconds')
    with (WORK/'history.jsonl').open('a',encoding='utf8') as log:
        print(json.dumps(dict(at=now,action=action,**fields),ensure_ascii=False),file=log,flush=True)
        os.fsync(log.fileno())


def sha(data):
    return hashlib.sha256(data).hexdigest()


def git(repo, *args):
    return subprocess.check_output(['git', '-C', str(repo), *args], encoding='utf8').strip()


def remote(name, branch):
    """로컬 origin 변경이나 다른 계정 선택과 관계없이 개인 공개 브랜치만 비교한다."""
    line = git(ROOT, 'ls-remote', '--exit-code', 'https://github.com/Ryucho7/'+name+'.git',
               'refs/heads/'+branch)
    return line.split()[0]


def snapshot(repo, ref):
    """현재 작업 폴더의 미커밋 변경과 비밀 파일을 포함하지 않는다."""
    commit = git(repo, 'rev-parse', '--verify', ref+'^{commit}')
    require(re.fullmatch('[0-9a-f]{40}', commit), '커밋 확인 필요')
    WORK.mkdir(parents=True, exist_ok=True)
    base = Path(tempfile.mkdtemp(prefix=commit[:8]+'-', dir=WORK))
    git(repo, 'archive', '--format=zip', '--output='+str(base/'source.zip'), commit)
    with zipfile.ZipFile(base/'source.zip') as source:
        require(all(i.external_attr >> 28 != 10 for i in source.infolist()), '심볼릭 링크 제외 필요')
        source.extractall(base/'src')
    return commit, base


def build_env():
    return {k:v for k,v in os.environ.items() if not k.upper().startswith(('AWS_', 'GH_', 'GITHUB_'))}


class Lab:
    """프로필·리전·실습 스택을 고정하고 명령 응답이 없어도 SDK 재전송을 허용하지 않는다."""
    def __init__(self):
        import boto3
        from botocore.config import Config
        session = boto3.Session(profile_name='ryucho7-lab', region_name=REGION)
        cfg = Config(ignore_configured_endpoint_urls=True, retries={'total_max_attempts':1})
        self.client = lambda name: session.client(name, config=cfg)
        identity = self.client('sts').get_caller_identity()
        require(not identity['Arn'].endswith(':root'), '루트 사용 불가')
        self.cfn = self.client('cloudformation')
        self.parent = self.stack(PARENT)
        require({'Key':'Project','Value':PARENT} in self.parent['Tags'] and
                self.parent['StackId'].startswith(f"arn:aws:cloudformation:{REGION}:{identity['Account']}:"),
                '개인 실습 환경 확인 필요')
        self.values = outputs(self.parent)

    def stack(self, name):
        return self.cfn.describe_stacks(StackName=name)['Stacks'][0]


def outputs(stack):
    require(stack['StackStatus'] in ('CREATE_COMPLETE','UPDATE_COMPLETE'), '스택 상태 확인 필요')
    return {v['OutputKey']:v['OutputValue'] for v in stack['Outputs']}


def run(main):
    """인증·명령 응답에 포함된 계정과 내부 주소를 오류 로그에 복사하지 않는다."""
    try:
        main()
    except ValueError as error:
        raise SystemExit(str(error)) from None
    except Exception as error:
        code = getattr(error, 'response', {}).get('Error', {}).get('Code', '')
        raise SystemExit(f'{type(error).__name__} {code} · 전송 결과 미확정 시 상태부터 조회하세요.') from None
