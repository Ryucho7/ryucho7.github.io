"""API Gateway에서 고정된 체험 작업만 전달한다. 원문과 방문 키는 로그에 적지 않는다."""
import re,json,http.client,os
def reply(status,payload):
    return {'statusCode':status,'headers':{'content-type':'application/json','cache-control':'no-store'},
            'body':json.dumps(payload)}
def handler(event,context):
    h=event.get('headers',{})
    key=h.get('x-visit','')
    body=event.get('body','')
    if (event.get('rawPath')!='/api/outing' or event.get('rawQueryString') or
        event['requestContext']['http']['method']!='POST' or event.get('isBase64Encoded')
        or h.get('origin')!='https://ryucho7.github.io' or h.get('content-type')!='application/json'
        or not re.fullmatch('[a-f0-9]{64}',key) or not body or len(body)>240):
        return reply(403,{})
    try:
        data=json.loads(body)
        if (not isinstance(data,dict) or set(data)!={'action','seat','cups'} or
            data['action'] not in ('status','reserve','confirm','order','wallet','charge','close','send','help','return','credit','adjust','reconcile') or
            not re.fullmatch('[A-F][1-8]',data['seat']) or type(data['cups'])!=int or not 2<=data['cups']<=4):
            return reply(400,{})
    except (ValueError,TypeError):return reply(400,{})
    conn=http.client.HTTPConnection(os.environ['HOST'],19400,timeout=16)
    try:
        conn.request('POST','/lab',json.dumps(data).encode(),{'Host':'127.0.0.1:19400','Origin':'http://127.0.0.1:19400',
            'X-Visit':key,'Content-Type':'application/json'})
        r=conn.getresponse()
        if r.status!=200:return reply(409 if r.status==409 else 503,{})
        return reply(200,json.loads(r.read(24000)))
    except Exception:return reply(503,{})
    finally:conn.close()
