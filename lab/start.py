"""검증한 커밋을 별도 공간에서 빌드한다. 현재 작업 트리와 운영 .env는 읽지 않는다."""
import os, sys, shutil, subprocess, secrets, pathlib, time, tempfile, urllib.request, json
from pathlib import Path
root=Path(__file__).resolve().parent
workspace=root.parent.parent
pins={
   "order": [
      "JUNE_PROJECT",
      "a213c9dd62cb39b2047d7dcdf15fff358899122d"
   ],
   "settlement": [
      "SettlementFlow",
      "7c87a0c92ef15b01ed3074fe6bf361fb36d15200"
   ],
   "ticket": [
      "TicketFlow",
      "004965d6d4e1ce103df5a2897039bfa9b64f7943"
   ],
   "support": [
      "SupportFlow",
      "b1c69ddb1dac5771f497a71a680d1bfb41600c0c"
   ],
   "delivery": [
      "DeliveryFlow",
      "9a79cc1e572fa88289cf594674404793b1bdb928"
   ],
   "pay": [
      "PayFlow",
      "d9deed3b90948f3357ba1d7c572674cff4fbc804"
   ]
}
def run(*cmd,here=root):
    subprocess.run(cmd,cwd=here,check=True)

def prepare(target):
    # 체크아웃 대신 git archive를 사용한다. 다른 작업의 미커밋 소스를 섞지 않는다.
    for service,(folder,ref) in pins.items():
        repo=workspace/folder
        if service=='order' and not repo.is_dir():repo=workspace/'orderflow'
        if not (repo/'.git').exists():raise RuntimeError(f"{folder} 저장소가 필요합니다.")
        wd=target/service
        wd.mkdir()
        archive=target/(service+'.tar')
        run('git','-C',repo,'archive','-o',archive,ref)
        run('tar','-xf',archive,here=wd)
        opts=['-x','buildUi'] if service=='settlement' else []
        wrapper=wd/('gradlew.bat' if os.name=='nt' else 'gradlew')
        run(wrapper,':bootJar',*opts,here=wd)
        jar,=list((wd/'build/libs').glob('*.jar'))
        shutil.copyfile(jar,target/(service+'.jar'))
    run('docker','build','-t','sixflow-engine:lab',target/'support/engine')

def compose(target,stop=False):
    os.environ['LAB_BUILD']=target.resolve().as_posix()
    for key in ['LAB_TOKEN','LAB_DEMO','LAB_FEED']:os.environ[key]=secrets.token_hex(32)
    if stop:
        run('docker','compose','-p','sixflowlab','stop')
        return
    run('docker','compose','-p','sixflowlab','up','-d')
    todo={1:'/api/v1/playground',2:'/api/statement',3:'/api/shows',4:'/api/stats',5:'/api/state',6:'/api/state'}
    key=secrets.token_hex(32)
    # 준비 확인은 조회 전용이다. 주문, 결제, 모델 호출은 하지 않는다.
    for _ in range(75):
        for i,route in list(todo.items()):
            try:
                req=urllib.request.Request(f'http://127.0.0.1:{19400+i}'+route,
                    data=b'{}' if i==4 else None,headers={'X-Visit':key,'Content-Type':'application/json','X-Area':'cafe'})
                with urllib.request.urlopen(req,timeout=3) as r:
                    json.load(r)
                del todo[i]
            except OSError:pass
        if not todo:
            print('여섯 API 준비 완료',flush=True)
            return
        time.sleep(2)
    raise RuntimeError(f"준비되지 않은 서버 번호 {list(todo)}")

if __name__=='__main__':
    base=Path(os.environ.get('FLOW_HOME', 'D:/UnionPOS-Data/FlowLabs/Connect' if Path('D:/').is_dir() else str(Path.home()/'.sixflow')))
    base.mkdir(parents=True,exist_ok=True)
    mode=sys.argv[1] if len(sys.argv)>1 else 'start'
    if mode=='stop':compose(base,True)
    elif mode=='serve':run(sys.executable,root/'hub.py')
    elif mode in ('start','build'):
        if subprocess.check_output(['docker','ps','-q','--filter','label=com.docker.compose.project=sixflowlab']).strip():
            raise RuntimeError('실습이 이미 실행 중입니다. 기존 연결은 serve를 사용하세요.')
        target=Path(tempfile.mkdtemp(prefix='six-',dir=base))
        print(target,flush=True)
        prepare(target)
        compose(target)
        if mode=='start':run(sys.executable,root/'hub.py')
    else:raise SystemExit('start | build | serve | stop')
