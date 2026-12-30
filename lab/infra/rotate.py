"""시드니 통합 실습 서버 전용. 기존 JAR와 네트워크를 재사용하고 한 번에 앱 하나만 교체한다."""
import json, os, sqlite3, subprocess as sp, time
from pathlib import Path
from measure import probe, APPS
from jvm import command

def docker(*args):
    return sp.check_output(['docker',*args],text=True,timeout=45,stderr=sp.DEVNULL).strip()


def check_idle():
    # 진행 중인 공개 체험 또는 연결이 있으면 중단한다. 쓰기 재시도는 하지 않는다.
    path='/var/lib/private/outing/journeys.db'
    with sqlite3.connect('file:'+path+'?mode=ro',uri=True) as db:
        if db.execute('select count(*) from outing where updated>?',(int(time.time())-1800,)).fetchone()[0]:
            raise RuntimeError('recent journey')
    for filename in ['/proc/net/tcp','/proc/net/tcp6']:
        for line in Path(filename).read_text().splitlines()[1:]:
            fields=line.split()
            if fields[3]=='01' and 19400<=int(fields[1].split(':')[-1],16)<=19406:
                raise RuntimeError('active connection')


def ready(index):
    for _ in range(55):
        try:
            probe(index)
            return
        except Exception:
            time.sleep(1)
    raise RuntimeError('readiness')


def replace(index):
    app=APPS[index]
    name='six-'+app
    old=name+'-prev21'
    staged=name+'-stage21'
    prev=json.loads(docker('inspect',name))[0]
    cfg=prev['Config']
    host=prev['HostConfig']
    env=Path('/opt/outing/'+name+'.env')
    ports=host['PortBindings']
    nets=prev['NetworkSettings']['Networks']
    # 원래 대상의 이미지, 사용자, 비밀 파일, 읽기 전용 마운트, 포트를 모두 대조한다.
    if (not prev['State']['Running'] or cfg['User']!='10001:10001'
        or cfg['Image'] not in ('eclipse-temurin:21-jre-alpine',prev['Image']) or cfg['Cmd'][0]!='java'
        or host['NetworkMode']!='six-default' or host['RestartPolicy']['Name']!='unless-stopped'
        or set(nets)!=({'six-default','six-docs'} if app=='support' else {'six-default'})
        or len(ports)!=1 or list(ports.values())[0]!=[dict(HostIp='127.0.0.1',HostPort=str(19401+index))]
        or len(host['Binds'])!=1 or not host['Binds'][0].endswith('.jar:/app.jar:ro')
        or not all(row in cfg['Env'] for row in env.read_text().splitlines())):
        raise RuntimeError('configuration mismatch')
    if cfg['Cmd']==command():
        ready(index)
        return
    if {old,staged} & set(docker('ps','-a','--format','{{.Names}}').splitlines()):
        raise RuntimeError('previous rollout')
    check_idle()
    # 새 컨테이너는 비활성 상태로 미리 준비해 두 JVM이 같은 작업을 처리하지 않도록 한다.
    new=docker('create','--name',staged,'--restart','unless-stopped','--network','six-default',
        '--network-alias',app,'--log-opt','max-size=4m','--log-opt','max-file=2',
        '-v',host['Binds'][0],'-p','127.0.0.1:'+str(19401+index)+':'+next(iter(ports)).split('/')[0],
        '--user',cfg['User'],'--env-file',str(env),prev['Image'],*command())
    try:
        if app=='support':
            docker('network','connect','six-docs',new)
        check_idle()
        docker('stop','-t','25',prev['Id'])
        docker('rename',prev['Id'],old)
        docker('rename',new,name)
        docker('start',new)
        ready(index)
        if docker('inspect','-f','{{.RestartCount}}',new)!='0':
            raise RuntimeError('restart')
    except Exception:
        # 이번에 생성한 컨테이너만 제거한다. 이전 앱과 데이터 볼륨은 보존한다.
        docker('rm','-f',new)
        if docker('inspect','-f','{{.Name}}',prev['Id'])=='/'+old:
            docker('rename',prev['Id'],name)
        if docker('inspect','-f','{{.State.Running}}',prev['Id'])=='false':
            docker('start',prev['Id'])
        ready(index)
        raise
    print(app,'ready',flush=True)


if __name__=='__main__':
    os.chdir('/opt/outing/releases')
    check_idle()
    for idx in [3,5,1,2,4,0]:
        replace(idx)
    print('complete',flush=True)
