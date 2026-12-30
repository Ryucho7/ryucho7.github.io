"""포트폴리오 연동 실습을 loopback에만 제공한다. 파일과 호출 경로는 고정한다."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import json, os, re, sys
import journey

ROOT=Path(__file__).resolve().parents[1]
# 동적 서비스 계정에는 홈 디렉터리가 없으므로 설정된 상태 경로를 먼저 사용한다.
HOME=Path(os.environ.get('FLOW_HOME') or ('D:/UnionPOS-Data/FlowLabs/Connect' if Path('D:/').is_dir() else Path.home()/'.sixflow'))
DB=HOME/'journeys.db'
HOST='127.0.0.1:19400'
RELAY='--relay' in sys.argv
USE_MODEL='--bedrock' in sys.argv and not RELAY

class Lab(BaseHTTPRequestHandler):
    """교차 출처 요청과 외부 호스트를 거절한다. 입력 본문이나 비밀값을 기록하지 않는다."""
    def log_message(self,*args):pass
    def send(self,code,data,kind='application/json'):
        self.send_response(code)
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Content-Type',kind+'; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        path=urlsplit(self.path).path
        if RELAY or self.headers.get('Host')!=HOST:return self.send(403,b'{}')
        if path in ('/','/studio.html'):
            return self.send(200,(ROOT/'통합_실습과_기술면접.html').read_bytes(),'text/html')
        if path=='/PretendardVariable.woff2':
            return self.send(200,(ROOT/'PretendardVariable.woff2').read_bytes(),'font/woff2')
        self.send(404,b'{}')
    def do_POST(self):
        if (self.path!='/lab' or self.headers.get('Host')!=HOST or
            self.headers.get('Origin')!='http://'+HOST or self.headers.get_content_type()!='application/json' or
            self.headers.get_all('X-Visit') is None or len(self.headers.get_all('X-Visit'))!=1):
            return self.send(403,b'{}')
        key=self.headers['X-Visit']
        try:
            size=int(self.headers.get('Content-Length',0))
            if not 0<size<=512 or not re.fullmatch('[a-f0-9]{64}',key):raise ValueError()
            body=json.loads(self.rfile.read(size))
            if not isinstance(body,dict) or set(body)-{'action','seat','cups'}:raise ValueError()
            action=body['action']
            if action=='summary' and USE_MODEL:
                import nova
                state=journey.run(DB,key,'status')
                data={'summary':nova.summarize(HOME,state['result']['help'])}
            else:
                data=journey.run(DB,key,action,body.get('seat','B3'),body.get('cups',2))
                data['model']=USE_MODEL
        except (KeyError,ValueError,TypeError):
            return self.send(400,b'{}')
        except Exception:
            # 응답 유실 시 클라이언트에서 재전송하지 않고 조회와 대조를 유도한다.
            return self.send(409,b'{"check":true}')
        self.send(200,json.dumps(data).encode())

if __name__=='__main__':
    HOME.mkdir(parents=True,exist_ok=True)
    journey.db_init(DB)
    print('실습 열기  http://'+HOST,flush=True)
    ThreadingHTTPServer(('0.0.0.0' if RELAY else '127.0.0.1',19400),Lab).serve_forever()
