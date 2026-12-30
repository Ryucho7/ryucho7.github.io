"""동일한 조회 경로로 짧게 예열하고 PSS와 스왑, 응답 시간을 함께 측정한다."""
from pathlib import Path
from statistics import median
import json,subprocess,time,http.client,secrets
APPS=['cafe-orders','sales','tickets','support','delivery','pay']
PATHS=['/api/v1/playground','/api/statement','/api/shows','/api/stats','/api/state','/api/state']
KEY=secrets.token_hex(32)
def probe(i):
    # 실습 시작 시 사용해 온 조회만 호출한다. stats는 빈 조건의 읽기 전용 POST다.
    conn=http.client.HTTPConnection('127.0.0.1',19401+i,timeout=5)
    then=time.monotonic()
    try:
        conn.request('POST' if i==3 else 'GET',PATHS[i],b'{}' if i==3 else None,
                     {'X-Visit':KEY,'X-Area':'cafe','Content-Type':'application/json'})
        resp=conn.getresponse()
        if resp.status!=200 or not isinstance(json.loads(resp.read()),(dict,list)):
            raise ValueError('not ready')
        return (time.monotonic()-then)*1000
    finally:
        conn.close()

def fields(path):
    return {line.split(':')[0]:int(line.split()[1]) for line in Path(path).read_text().splitlines() if ' kB' in line}

def measure():
    for i in range(6): probe(i)
    times=[probe(i) for _ in range(5) for i in range(6)]
    readings=[]
    for _ in range(3):
        ids=subprocess.check_output(['docker','inspect','--format','{{.State.Pid}}']+['six-'+name for name in APPS],text=True).split()
        apps=[fields('/proc/'+pid+'/smaps_rollup') for pid in ids]
        m=fields('/proc/meminfo')
        readings.append(dict(available=m['MemAvailable']/1024,usedPercent=(1-m['MemAvailable']/m['MemTotal'])*100,
             swap=(m['SwapTotal']-m['SwapFree'])/1024,pss=sum(a['Pss'] for a in apps)/1024,
             swapPss=sum(a['SwapPss'] for a in apps)/1024))
        time.sleep(1)
    print(json.dumps(dict(samples=len(times),medianMs=round(median(times),1),maxMs=round(max(times),1),
           **{k:round(median(r[k] for r in readings),1) for k in readings[0]})))
if __name__=='__main__':
    measure()
