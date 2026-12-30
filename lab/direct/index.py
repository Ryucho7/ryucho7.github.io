"""비상 홈페이지 공개 파일만 제공한다. AWS 서비스 호출과 주문 쓰기는 사용하지 않는다."""
import base64
from pathlib import Path

SITE = Path(__file__).parent / 'site'
TYPES = {'.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
         '.js':'text/javascript; charset=utf-8', '.txt':'text/plain; charset=utf-8', '.woff2':'font/woff2'}


def handler(event, context):
    """HTTP API v2.0의 GET 요청만 받아 원본 바이트를 그대로 전달한다."""
    raw = event.get('rawPath','')
    if event.get('requestContext',{}).get('http',{}).get('method')!='GET':
        return {'statusCode':405,'body':'GET only'}
    parts = (raw + ('index.html' if raw.endswith('/') else '')).split('/')
    if parts[0] or len(parts)<2 or any(not s or s.startswith('.') or any(c in s for c in '\\:%')
                                      for s in parts[1:]):
        return {'statusCode':404,'body':'Not found'}
    file = SITE.joinpath(*parts[1:])
    if file.suffix not in TYPES or not file.is_file() or not file.resolve().is_relative_to(SITE.resolve()):
        return {'statusCode':404,'body':'Not found'}
    return {'statusCode':200,'headers':{'content-type':TYPES[file.suffix],'cache-control':'no-store',
            'x-content-type-options':'nosniff','x-flow-version':context.function_version},
            'isBase64Encoded':True,'body':base64.b64encode(file.read_bytes()).decode('ascii')}
