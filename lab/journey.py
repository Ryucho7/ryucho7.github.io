"""한 번의 나들이를 묶는 실습용 조정자. 다른 서비스의 DB에 직접 접속하지 않는다."""
from contextlib import closing
import hashlib, json, sqlite3, threading, time, uuid
from http.client import HTTPConnection
from pathlib import Path

CAFE = '/api/v1/playground'
SALES = '/api/statement'
STEPS = ['reserve','confirm','order','wallet','charge','close','send','help','return','credit','adjust']
LOCKS = [threading.Lock() for _ in range(67)]

class Pending(Exception):
    """요청의 결과가 확정되지 않았거나 예상한 값과 달라 다음 처리를 중지한다."""

def http(service, path, key, payload=None):
    """정해진 내부 포트에만 보낸다. 원격 오류나 시간 초과에 쓰기를 반복하지 않는다."""
    port={'order':19401,'settlement':19402,'ticket':19403,'support':19404,'delivery':19405,'pay':19406}[service]
    conn=HTTPConnection('127.0.0.1',port,timeout=8)
    try:
        body=None if payload is None else json.dumps(payload).encode()
        conn.request('GET' if body is None else 'POST',path,body,
                     {'X-Visit':key,'X-Area':'cafe','Content-Type':'application/json'})
        resp=conn.getresponse()
        if resp.status!=200:raise Pending(f'{service} · HTTP {resp.status}')
        data=resp.read(262145)
        if len(data)>262144:raise Pending('응답 크기 초과')
        if path=='/api/ask':
            return [json.loads(s[5:]) for s in data.decode().splitlines() if s.startswith('data:')]
        return json.loads(data)
    finally:conn.close()

def require(ok):
    if not ok:raise Pending('기록을 대조하지 못했습니다.')

def item(rows,id):
    return next((r for r in rows if r.get('id')==id),None)

def db_init(path):
    with closing(sqlite3.connect(path)) as db, db:
        db.execute('''create table if not exists outing (
          owner text primary key, state text not null, updated integer not null)''')
        db.execute('delete from outing where updated < ?', (int(time.time())-86400,))

def save(db,owner,state):
    db.execute('insert or replace into outing values(?,?,?)',(owner,json.dumps(state),int(time.time())))
    db.commit()

def initiate():
    return {'ids':{s:str(uuid.uuid4()) for s in STEPS},'result':{},'pending':None}

def run(path,key,action,seat='B3',cups=2):
    """먼저 저장한 작업 번호와 단계가 같은 요청만 대조한다. 방문자별 잠금으로 더블 클릭을 직렬화한다."""
    owner=hashlib.sha256(key.encode()).hexdigest()
    with LOCKS[int(owner[:4],16)%len(LOCKS)],closing(sqlite3.connect(path,timeout=10)) as db, db:
        row=db.execute('select state from outing where owner=?',(owner,)).fetchone()
        state=json.loads(row[0]) if row else initiate()
        done=state['result']
        if action=='status':
            if 'send' in done:
                trip=http('delivery','/api/state',key)
                require(trip.get('id')==state['ids']['send'])
                done['send']['seconds']=trip['tick']
            return public(state)
        if action in done:return public(state)
        if action=='reconcile':
            if not state['pending']:return public(state)
            action=state['pending']
            write=False
        else:
            require(len(done)<len(STEPS) and action==STEPS[len(done)] and not state['pending'])
            if action=='reserve':
                require(seat in [f'{row}{n}' for row in 'ABCDEF' for n in range(1,9)])
                require(type(cups)==int and 2<=cups<=4)
                state.update(seat=seat,cups=cups)
            state['pending']=action
            save(db,owner,state)
            write=True
        try:
            result=apply(key,state,action,write)
        except Pending as exc:
            # 좌석 충돌은 미확정 결제와 구별한다. 자기 표가 없을 때만 다른 좌석을 고를 수 있다.
            if action=='reserve' and str(exc)=='ticket · HTTP 409' and not http('ticket','/api/mine',key):
                state=initiate()
                save(db,owner,state)
                return dict(public(state),message='먼저 선점된 자리입니다. 다른 좌석을 고르세요.')
            raise
        done[action]=result
        state['pending']=None
        save(db,owner,state)
        return public(state)

def public(state):
    """내부 식별자와 방문 키를 화면에 그대로 전달하지 않는다."""
    return {k:v for k,v in state.items() if k!='ids'}

def apply(key,state,step,write):
    """write가 거짓이면 잃어버린 응답을 원본 조회로만 복구한다."""
    ids=state['ids'];done=state['result'];cups=state['cups'];seat=state['seat']
    def api(service,path,data=None):
        if data is not None and not write:raise Pending('조회 중 쓰기 금지')
        return http(service,path,key,data)
    def mine():
        return item(api('ticket','/api/mine'),ids['reserve'])
    def entry():
        row=item(api('settlement',SALES)['entries'],ids['order'])
        require(row and row['cups']==cups and row['gross']==cups*3500)
        return row
    if step in ('reserve','confirm'):
        if write and step=='reserve':
            api('ticket','/api/hold',dict(id=ids['reserve'],show='dawn',seats=[seat]))
        elif write:
            api('ticket','/api/pay',dict(id=ids['reserve'],decline=False))
        t=mine()
        require(t and t['seats']==[seat] and t['concert']=='dawn' and t['state']==('HELD' if step=='reserve' else 'PAID'))
        return {'seat':seat,'amount':t['amount'],'state':t['state']}
    if step=='order':
        if write:
            t=mine()
            require(t and t['state']=='PAID')
            api('order',CAFE,dict(id=ids['order'],cups=cups))
        row=entry()
        return {'cups':cups,'gross':row['gross'],'reference':ids['order'][:8]}
    if step in ('wallet','charge','credit'):
        kind,amount={'wallet':('TOPUP',20000),'charge':('PAY',done['order']['gross']),
                     'credit':('REFUND',done.get('return',{}).get('refund',0))}[step]
        cmd={'kind':kind,'id':ids[step],'amount':amount}
        if step=='credit':cmd['original']=ids['charge']
        if write:api('pay','/api/run',cmd)
        wallet=api('pay','/api/state')
        row=item(wallet['rows'],ids[step])
        require(row and row['kind']==kind and row['amount']==amount and wallet['ok'] and
                row['original']==cmd.get('original'))
        expected=20000-(0 if step=='wallet' else done['order']['gross'])+(amount if step=='credit' else 0)
        require(wallet['balances']['me']==expected)
        return {'amount':amount,'balance':expected}
    if step in ('close','adjust'):
        target=0 if step=='close' else 1
        if write:api('settlement',SALES,dict(id=ids['order'],refunded=target))
        row=entry()
        paid=done['charge']['amount']-done.get('credit',{}).get('amount',0)
        require(row['refunded']==target and row['net']==row['closed']==paid-row['fee']
                and row['version']==target+1 and (not target or row['delta']==row['net']-done['close']['net']))
        return {k:row[k] for k in ('fee','net','delta','version')}
    if step=='send':
        # 공연 좌석 구역에 맞는 수령 장소를 정한다. 결제와 마감을 확인한 커피만 배차한다.
        area='ABCDEF'.index(done['confirm']['seat'][0])//2
        require(done['close']['net']+done['close']['fee']==done['charge']['amount'])
        if write:api('delivery','/api/run',dict(id=ids[step],destination=area))
        trip=api('delivery','/api/state')
        require(trip.get('id')==ids[step] and trip['destination']==area and not trip['cancelled'])
        return {'seconds':trip['tick'],'meters':trip['meters'],'rider':trip['rider'],'destination':area}
    if step=='help':
        q='영수증이 출력되지 않아요'
        if write:api('support','/api/ask',dict(id=ids[step],q=q))
        # stats는 조회용 POST다. 재확인할 때 질문을 또 생성하지 않는다.
        records=http('support','/api/stats',key,{})['history']
        row=item(records,ids[step])
        require(row and row['q']==q and row['reply']['source'])
        return {'answer':row['reply']['answer'],'source':row['reply']['source']}
    if step=='return':
        # 주문은 누적 잔 수를 받고 지갑은 차액을 받는다. 두 계약을 섞지 않는다.
        if write:api('order',CAFE+'/refund',dict(id=ids['order'],cups=1))
        row=entry()
        require(row['refunded']==1)
        return {'refund':row['gross']//row['cups'],'net':row['net']}
    raise Pending('알 수 없는 단계')
