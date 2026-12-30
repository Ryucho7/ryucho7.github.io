"""공개 목록으로 비상 홈페이지를 만들고 버전별 검증 후 HTTPS 주소를 전환한다."""
import argparse
import base64
import io
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time
import urllib.request
import zipfile

from common import Lab, ROOT, WORK, build_env, record, require, run, sha
from hosting import ALIAS, STACK, settings, setup
from index import TYPES

PROBES = ('/', '/classic.html', '/cafe-3d/', '/blog/', '/interview.html', '/direct.html',
          '/cafe-3d/app.js', '/lab28.css')
HOME = 'https://ryucho7.github.io/'


def package():
    """Pages 패키징과 분리한 복사본에만 비상 주소의 제약을 적용한다."""
    WORK.mkdir(parents=True,exist_ok=True)
    base = Path(tempfile.mkdtemp(dir=WORK,prefix='site-'))
    bash = 'C:/Program Files/Git/bin/bash.exe' if os.name=='nt' else 'bash'
    subprocess.run([bash,'tools/pages.sh'], cwd=ROOT, check=True,
                   env=dict(build_env(),RUNNER_TEMP=base.as_posix()))
    files = {}
    for path in (base/'site').rglob('*'):
        require(not path.is_symlink(), '심볼릭 링크 발견')
        if path.is_dir():
            continue
        name = path.relative_to(base/'site').as_posix()
        require(path.suffix in TYPES and re.fullmatch(r'[a-zA-Z0-9_-]+(?:/[a-zA-Z0-9_-]+)*\.\w+',name)
                and 0 < path.stat().st_size < 4000000, '공개 파일 확인 필요 '+name)
        files[name] = path.read_bytes()
    # 기존 주문 API의 출처 검사를 유지한다. 기본 3D 화면은 이미 지원하는 브라우저 모의 모드로 연다.
    for name in ['index.html','cafe-3d/index.html']:
        script = b'<script defer src="' + (b'cafe-3d/' if name=='index.html' else b'') + b'cloud.js"></script>'
        require(files[name].count(script)==1,'상점가 연결 코드 확인 필요')
        files[name] = files[name].replace(script,b'')
    del files['cafe-3d/cloud.js'], files['cafe-3d/guest.html']
    for name, data in files.items():
        if name.endswith('.html'):
            for link in ('classic.html','blog/','interview.html','direct.html'):
                data = data.replace(('href="'+HOME+link).encode(),('href="/'+link).encode())
            files[name] = data
    require(all(asset(k) in files for k in PROBES), '필수 페이지 누락')
    require(all('blog/'+slug+'/index.html' in files for slug in
                ('approval','settings','pages','receipts','deployment','redis','migration','actions')),
            '블로그 본문 누락')
    entries = {'site/'+name:body for name,body in files.items()}
    entries['index.py'] = Path(__file__).with_name('index.py').read_bytes()
    # 시각이나 순회 순서에 따라 확인용 해시가 바뀌지 않게 한다.
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer,'w') as archive:
        for name,body in sorted(entries.items()):
            archive.writestr(zipfile.ZipInfo(name),body,compress_type=zipfile.ZIP_DEFLATED)
    blob = buffer.getvalue()
    (base/'direct.zip').write_bytes(blob)
    with zipfile.ZipFile(base/'direct.zip') as archive:
        archive.extractall(base/'preview')
    print('비상 홈페이지',base/'preview/site',len(files),'개',sha(blob),flush=True)
    return blob,files


def asset(path):
    return path.lstrip('/') + ('index.html' if path.endswith('/') else '')


def event(path):
    return {'rawPath':path,'requestContext':{'http':{'method':'GET'}}}


def switch(host, before, target, expected=None):
    """전환 응답이 유실되면 재전송하지 않는다. 복구에도 내 전환에서 받은 수정 번호만 사용한다."""
    require(before['FunctionVersion']!=target, '이미 연결된 버전입니다.')
    # 명시적 수동 복구는 현재 버전이 응답하지 않을 때도 이전 후보 검증 후 허용한다.
    print('전환 전',before['FunctionVersion'],'후보',target,flush=True)
    host.probe(target, expected)
    if expected is not None and before['FunctionVersion']!='1':
        host.verify(before['FunctionVersion'], None)
    record('site.switch',previous=before['FunctionVersion'],target=target)
    after = host.change(before, target)
    try:
        host.verify(target, expected)
    except Exception:
        # 전환이 확인된 경우에만 복구한다. 동시 배포가 끼어들면 RevisionId 충돌로 중단한다.
        old = before['FunctionVersion']
        record('site.restore',previous=target,target=old)
        host.change(after, old)
        host.verify(old, None)
        record('site.restored',version=old)
        raise ValueError('ROLLED_BACK · 직전 버전 복구 확인 '+old) from None
    record('site.verified',version=target)
    print('VERIFIED',target)


class Site:
    def __init__(self, lab):
        cfg = settings(lab)
        self.fn,self.url = cfg['Function'],cfg['Endpoint']
        require(re.fullmatch(r'https://[a-z0-9]+\.execute-api\.ap-southeast-2\.amazonaws\.com',self.url),
                '비상 주소 확인 필요')
        self.api = lab.client('lambda')

    def current(self):
        alias = self.api.get_alias(FunctionName=self.fn,Name=ALIAS)
        require(not alias.get('RoutingConfig',{}).get('AdditionalVersionWeights'), '분할 전환 상태 확인 필요')
        return alias

    def publish(self, blob):
        """동일한 패키지는 기존 불변 버전을 재사용한다. 미확정 요청을 반복하지 않는다."""
        digest = base64.b64encode(bytes.fromhex(sha(blob))).decode()
        for page in self.api.get_paginator('list_versions_by_function').paginate(FunctionName=self.fn):
            for item in page['Versions']:
                if item['Version'].isdigit() and item['CodeSha256']==digest:
                    return item['Version']
        latest = self.api.get_function_configuration(FunctionName=self.fn)
        uploaded = self.api.update_function_code(FunctionName=self.fn,ZipFile=blob,Publish=True,
                                                 RevisionId=latest['RevisionId'])
        require(uploaded['CodeSha256']==digest and uploaded['Version'].isdigit(),'업로드 결과 확인 필요')
        version = uploaded['Version']
        self.api.get_waiter('published_version_active').wait(FunctionName=self.fn,Qualifier=version)
        return version

    def probe(self, version, expected):
        """전환 전에는 특정 버전을 직접 호출하고, 전환 후에는 외부 HTTPS 응답을 별도로 대조한다."""
        for path in PROBES:
            res = self.api.invoke(FunctionName=self.fn,Qualifier=version,Payload=json.dumps(event(path)).encode())
            require(not res.get('FunctionError') and res['ExecutedVersion']==version, '후보 함수 오류')
            reply = json.load(res['Payload'])
            require(reply['statusCode']==200 and reply['headers']['x-flow-version']==version and
                    (expected is None or base64.b64decode(reply['body'])==expected[asset(path)]),
                    '후보 검증 실패 '+path)

    def change(self, prior, version):
        return self.api.update_alias(FunctionName=self.fn,Name=ALIAS,FunctionVersion=version,
                                     RevisionId=prior['RevisionId'])

    def verify(self, version, expected):
        import urllib.error
        # 1번은 최초 설치 직후의 비공개 자료 없는 503 상태다.
        for path in (('/',) if version=='1' else PROBES):
            for delay in (0,2,4):
                time.sleep(delay)
                try:
                    with urllib.request.urlopen(self.url+path,timeout=8) as response:
                        if (response.geturl()==self.url+path and response.status==200 and
                                response.headers.get('x-flow-version')==version and
                                (expected is None or response.read()==expected[asset(path)])):
                            break
                except urllib.error.HTTPError as error:
                    if version=='1' and error.code==503 and error.read()==b'Not published':
                        break
                except OSError:
                    pass
            else:
                raise ValueError('공개 응답 확인 실패 '+path)
        require(self.current()['FunctionVersion']==version,'동시 전환 확인 필요')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=['build','setup','deploy','status','rollback'])
    parser.add_argument('--confirm')
    parser.add_argument('--version')
    parser.add_argument('--from-version')
    args = parser.parse_args()
    if args.action in ('build','deploy'):
        blob, files = package()
        if args.action=='build':
            return
        require(args.confirm==sha(blob),'먼저 build 결과의 전체 SHA-256을 확인하세요.')
    lab = Lab()
    if args.action=='setup':
        require(args.confirm==STACK,'최초 설치 스택 이름 확인 필요')
        setup(lab)
    site = Site(lab)
    before = site.current()
    print('비상 주소',site.url,'현재 버전',before['FunctionVersion'])
    if args.action in ('deploy','rollback'):
        require(args.from_version==before['FunctionVersion'], '기준 버전 변경 · status 확인 필요')
        if args.action=='deploy':
            record('site.upload',digest=sha(blob))
            version = site.publish(blob)
            record('site.candidate',version=version,digest=sha(blob))
            switch(site,before,version,files)
        else:
            require(args.version and re.fullmatch('[1-9][0-9]*',args.version)
                    and 1<int(args.version)<int(args.from_version) and args.confirm==STACK,'복구 대상 확인 필요')
            switch(site,before,args.version)
    else:
        site.verify(before['FunctionVersion'],None)
        if args.action=='status':
            active = site.api.get_function_configuration(FunctionName=site.fn,Qualifier=before['FunctionVersion'])
            digest = base64.b64decode(active['CodeSha256']).hex()
            print('실행 ZIP SHA-256',digest)
            if args.confirm:
                require(args.confirm==digest, '활성 버전과 예상 ZIP이 다릅니다.')
        print('공개 응답 확인', '초기 503' if before['FunctionVersion']=='1' else '정상')


if __name__=='__main__':
    run(main)
