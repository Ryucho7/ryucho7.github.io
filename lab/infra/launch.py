"""첫 부팅 전용. 전용 호스트의 Docker 서비스만 구동한다. 암호는 EC2에서 생성한다."""
import os, json, subprocess as sp, secrets, time, pathlib
from pathlib import Path
os.chdir('/opt/outing/releases')
os.umask(0o077)
services=json.loads(Path('stack.json').read_text())['services']
def run(*a):
    return sp.check_output(['docker',*a],text=True).strip()
# 재실행 시 DB 비밀번호를 바꾸지 않는다.
keys=Path('../keys.json')
if not keys.exists():
    keys.write_text(json.dumps({k:secrets.token_hex(32) for k in ['LAB_TOKEN_VALUE','LAB_FEED_VALUE','LAB_DEMO_VALUE']}))
values=json.loads(keys.read_text())
for net in ['default','docs']:
    if not run('network','ls','-q','--filter','name=^six-'+net+'$'):
        run('network','create',*(['--internal'] if net=='docs' else []),'six-'+net)
for name in ['orders-db','sales-db','ticket-db','support-db','delivery-db','pay-db',
             'order-cache','ticket-cache','support-cache','redis','mongo','support-log','files','kafka','engine',
             'pay','support','tickets','cafe-orders','sales','delivery']:
    c=services[name]
    label='six-'+name
    if run('ps','-a','--filter','name=^/'+label+'$','-q'):continue
    nets=list(c['networks'])
    args=['create','--name',label,'--restart','unless-stopped','--network','six-'+nets[0],'--network-alias',name,
          '--log-opt','max-size=4m','--log-opt','max-file=2']
    for alias in (c['networks'][nets[0]] or {}).get('aliases',[]):args+=['--network-alias',alias]
    env=c.get('environment',{})
    cmd=c.get('command') or []
    if name.endswith('-db'):
        # 각 서비스에 전용 영구 볼륨을 주고 커넥션과 버퍼를 작게 유지한다.
        args+=['-v',label+':/var/lib/postgresql/data']
        cmd=['postgres','-c','shared_buffers=12MB','-c','max_connections=32','-c','work_mem=1MB']
    if name in ('mongo','support-log'):
        args+=['-v',label+':/data/db']
        cmd=['mongod','--wiredTigerCacheSizeGB','0.25','--bind_ip_all']
    if name=='kafka':
        # 소규모 브로커의 로그 압축용 버퍼가 시작 시 힙을 소진하지 않도록 제한한다.
        env['KAFKA_HEAP_OPTS']='-Xms64m -Xmx320m -XX:MaxDirectMemorySize=64m -XX:+UseSerialGC'
        env['KAFKA_LOG_CLEANER_DEDUPE_BUFFER_SIZE']='16777216'
        env['KAFKA_LOG_RETENTION_HOURS']='12'
        env['KAFKA_NUM_PARTITIONS']='1'
    if cmd and cmd[0]=='java':
        cmd=['java','-Xms32m','-Xmx144m','-Xss512k','-XX:+UseSerialGC','-XX:ActiveProcessorCount=2',
             '-XX:ReservedCodeCacheSize=48m','-XX:MaxDirectMemorySize=48m','-jar','/app.jar']
        env['SPRING_DATASOURCE_HIKARI_MINIMUM_IDLE']='1'
        env['SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE']='4'
        env['SERVER_TOMCAT_THREADS_MAX']='15'
    for m in c.get('volumes',[]):
        assert m['source'].startswith('/opt/outing/releases/')
        args+=['-v',m['source']+':'+m['target']+':ro']
    for p in c.get('ports',[]):
        assert p['host_ip']=='127.0.0.1'
        args+=['-p','127.0.0.1:'+str(p['published'])+':'+str(p['target'])]
    if c.get('user'):args+=['--user',c['user']]
    if env:
        f=Path('../'+label+'.env')
        f.write_text(''.join(k+'='+values.get(v,v)+'\n' for k,v in env.items()))
        args+=['--env-file',str(f)]
    run(*args,c['image'],*cmd)
    for other in nets[1:]:run('network','connect','six-'+other,label)
    run('start',label)
    print('started',label,flush=True)
    if cmd and cmd[0]=='java':time.sleep(9)
