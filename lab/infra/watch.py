"""21단계. 이미 실행 중인 통합 체험의 로컬 HTTP 무응답만 제한적으로 복구한다."""
import http.client
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import time
from datetime import datetime, timezone, timedelta

# DB, Kafka, 네트워크 장비와 다른 스택은 허용 목록에 없다.
PORTS = {'outing':19400,'cafe-orders':19401,'sales':19402,'tickets':19403,
         'support':19404,'delivery':19405,'pay':19406}
HOME = Path('/var/lib/outing-watch')
KST = timezone(timedelta(hours=9))


def ping(port, timeout=2):
    """업무 데이터에 접근하지 않는 경로로 HTTP 응답 여부만 확인한다."""
    connection=http.client.HTTPConnection('127.0.0.1',port,timeout=timeout)
    try:
        connection.request('GET','/__flow_liveness__',headers={'Connection':'close'})
        response=connection.getresponse()
        # 인증 거절이나 없는 경로도 HTTP 처리기가 응답했다는 증거다.
        return 'reply' if response.status<500 else 'http-error'
    except (OSError,http.client.HTTPException):
        return 'silent'
    finally:
        connection.close()


def check(state, observations, now, blocked=False):
    """실패 세 번과 복구 확인 두 번은 연속 관측만 센다. 한 번에 대상 하나만 선택한다."""
    consecutive=0<now-state.get('last',0)<=100
    state['last']=now
    history=state.setdefault('events',[])
    attempts=state['attempts']=[t for t in state.get('attempts',[]) if now-t<1800]
    slots=state.setdefault('slots',{})
    stalled=sum(value=='silent' for value in observations.values())
    def log(app,event):
        history.append([now,app,event])
        del history[:-80]
    action=None
    for app,value in observations.items():
        slot=slots.setdefault(app,{'bad':0,'good':0,'mode':'normal'})
        if not consecutive:
            slot.update(bad=0,good=0)
        slot['bad']=slot['bad']+1 if value=='silent' else 0
        slot['good']=slot['good']+1 if value=='reply' else 0
        slot['probe']=value
        if value=='manual':
            slot['mode']='manual'
            continue
        if value=='reply':
            if slot['mode']!='normal' and slot['good']>=2:
                log(app,'recovered')
                slot['mode']='normal'
            continue
        if value=='http-error':
            if slot['mode']!='inspect':
                log(app,'http-error')
            slot['mode']='inspect'
            continue
        if value!='silent':
            continue
        if slot['bad']==1:
            log(app,'silent')
            slot['mode']='suspect'
        if slot['bad']<3:
            continue
        reason=('hold' if blocked or stalled!=1 else 'limit' if len(attempts)>=2
                else 'cooldown' if attempts and now-attempts[-1]<600 else None)
        if reason:
            if slot['mode']!=reason:
                log(app,reason)
            slot['mode']=reason
            continue
        # 호출 의사를 디스크에 기록한다. 결과 유실 때도 즉시 중복 실행하지 않는다.
        attempts.append(now)
        log(app,'attempt')
        slot.update(mode='verifying',bad=0,good=0)
        action=app
    return action


def shell(*args):
    return subprocess.check_output(args,text=True,timeout=26,stderr=subprocess.DEVNULL).strip()


def running():
    """사용자가 직접 중지한 프로세스나 시작 중인 컨테이너를 깨우지 않는다."""
    ids=shell('docker','ps','--filter','status=running','--format','{{.Names}} {{.ID}}').splitlines()
    active={n[4:]:ident for n,ident in (line.split() for line in ids)
            if n.startswith('six-') and n[4:] in PORTS and n!='six-outing'}
    if shell('systemctl','show','outing.service','-p','ActiveState','--value')=='active':
        active['outing']=shell('systemctl','show','outing.service','-p','MainPID','--value')
    return active


def protected():
    """배포·점검 중이거나 최근 미확정 작업이 하나라도 있다면 자동 조작을 보류한다."""
    if (HOME/'maintenance').exists():
        return True
    lifecycle=shell('systemctl','is-system-running')
    if lifecycle!='running':
        return True
    uri='file:/var/lib/private/outing/journeys.db?mode=ro'
    with sqlite3.connect(uri,uri=True,timeout=1) as db:
        rows=db.execute('select state from outing where updated>=?',(int(time.time())-1800,))
        return any(json.loads(row[0]).get('pending') for row in rows)


def save(state):
    tmp=HOME/'state.tmp'
    tmp.write_text(json.dumps(state,separators=(',',':')),encoding='utf8')
    tmp.replace(HOME/'state.json')


def tick():
    """짧게 실행하고 종료한다. EC2 기동 권한이나 외부 요청 경로는 없다."""
    os.umask(0o077)
    HOME.mkdir(exist_ok=True,mode=0o700)
    path=HOME/'state.json'
    state=json.loads(path.read_text()) if path.exists() else {}
    boot=Path('/proc/sys/kernel/random/boot_id').read_text().strip()
    if state.get('boot')!=boot:
        state.update(boot=boot,slots={},last=0)
    if float(Path('/proc/uptime').read_text().split()[0])<240:
        return
    ids=running()
    # 외부 재기동 또는 수동 교체 후에는 이전 프로세스의 실패를 새 프로세스와 합치지 않는다.
    for app in PORTS:
        if state.get('ids',{}).get(app)!=ids.get(app):
            slot=state.setdefault('slots',{}).get(app)
            if slot:
                slot.update(bad=0,good=0)
    state['ids']=ids
    observations={app:(ping(port) if app in ids else 'manual') for app,port in PORTS.items()}
    now=int(time.time())
    try:
        hold=protected() if 'silent' in observations.values() else False
    except Exception:
        hold=True
    app=check(state,observations,now,hold)
    save(state)
    if app:
        # 자동 복구는 재확인된 단일 앱에만 허용한다. 결제·주문 호출은 복구 경로에 없다.
        result='deferred'
        try:
            if (not protected() and ping(PORTS[app])=='silent'
                    and running().get(app)==ids[app]):
                if app=='outing':
                    shell('systemctl','try-restart','outing.service')
                else:
                    shell('docker','restart','--time','15',ids[app])
                result='requested'
        except Exception:
            result='uncertain'
        state['events'].append([int(time.time()),app,result])
        save(state)
        print(datetime.now(KST).isoformat(),app,result)


if __name__=='__main__':
    tick()
