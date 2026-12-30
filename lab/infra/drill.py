"""로컬 실습용. 이 실행이 만든 새 모의 서버만 지연시키고 같은 판정 함수로 복구한다."""
import os
import secrets
import subprocess
import time
from watch import check, ping

# 실제 서비스 코드, 인증값, 볼륨은 연결하지 않는다. 모의 서버는 재기동하면 지연을 해제한다.
SERVER = """
from http.server import BaseHTTPRequestHandler,HTTPServer
from pathlib import Path
from time import sleep
delay=Path('/tmp/drill-delay')
delay.unlink(missing_ok=True)
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if delay.exists(): sleep(60)
        self.send_response(204)
        self.end_headers()
HTTPServer(('',8000), Handler).serve_forever()
"""

def docker(*args):
    return subprocess.check_output(['docker',*args],text=True,timeout=30).strip()


def wait_http(port):
    for _ in range(15):
        if ping(port,.4)=='reply':
            return
        time.sleep(.2)
    raise RuntimeError('모의 서버 기동 실패')


def drill():
    if os.environ.get('DOCKER_HOST') or not docker('context','inspect','--format',
            '{{.Endpoints.docker.Host}}').startswith(('unix://','npipe://')):
        raise RuntimeError('로컬 Docker에서만 실행하세요.')
    name='recovery-lab-'+secrets.token_hex(6)
    ident=docker('run','-d','--pull=never','--name',name,'--network','bridge',
        '-p','127.0.0.1::8000','--read-only','--tmpfs','/tmp:size=1m',
        '--user','10001','--memory','64m','--cap-drop=ALL','--security-opt','no-new-privileges',
        'python:3.12-slim','python','-B','-u','-c',SERVER)
    try:
        port=int(docker('port',ident,'8000/tcp').split(':')[-1])
        wait_http(port)
        docker('exec',ident,'touch','/tmp/drill-delay')
        state={}
        started=time.monotonic()
        for turn in range(5):
            result=ping(port,.45)
            # 대기만 줄여서 실습한다. 시간 판정에는 60초 간격의 논리 시계를 전달한다.
            target=check(state,{'drill':result},1800000000+60*turn)
            print(turn+1,result,state['slots']['drill']['mode'],flush=True)
            if target=='drill':
                if docker('inspect','--format','{{.Name}}',ident)!='/'+name:
                    raise RuntimeError('격리 대상 불일치')
                docker('restart','--time','1',ident)
                # 임시 호스트 포트는 Docker 재시작 후 달라질 수 있다.
                port=int(docker('port',ident,'8000/tcp').split(':')[-1])
                wait_http(port)
        events=[item[-1] for item in state['events']]
        if events!=['silent','attempt','recovered']:
            raise RuntimeError('복구 경로 확인 필요')
        print('모의 서버 복구 확인',round(time.monotonic()-started,2),'초')
    finally:
        docker('rm','-f',ident)


if __name__=='__main__':
    drill()
