"""20단계. AWS 기본 지표와 실행 중인 서버의 요약 수치만 가져온다."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
import argparse
import json
import os
import shutil
import time

import boto3
from botocore.config import Config

KST = timezone(timedelta(hours=9))
UTC = timezone.utc
REGION = 'ap-southeast-2'
BOARD = 'ryucho7-projects-20'
FILE = '20단계_통합_모니터링.html'
ROOT = Path(__file__).resolve().parents[2]
# 체험 이름별로 이미 운영하는 스택과 논리 ID만 허용한다. 브라우저 입력은 받지 않는다.
APPS = {
    'cafe': ('flow-play-13','Public','flow-lab-07',[('flow-play-13','Relay')]),
    'ticket': ('ticketflow','Api','ticketflow',[('ticketflow','Relay')]),
    'outing': ('sixflow','Api','sixflow',[('sixflow','Relay')]),
    'street': ('street-3d','Public',None,[('street-3d','Guest'),('street-3d-spring','Spring')]),
}
# API의 총응답시간과 표본 수를 보존해 조회 범위가 바뀌어도 평균을 다시 계산한다.
METRICS = {
    'requests': ('ApiGateway','Count','ApiId','Sum'),
    'client': ('ApiGateway','4xx','ApiId','Sum'),
    'server': ('ApiGateway','5xx','ApiId','Sum'),
    'latency': ('ApiGateway','Latency','ApiId','Average'),
    'cpu': ('EC2','CPUUtilization','InstanceId','Average'),
    'failed': ('EC2','StatusCheckFailed','InstanceId','Maximum'),
    'calls': ('Lambda','Invocations','FunctionName','Sum'),
    'errors': ('Lambda','Errors','FunctionName','Sum'),
}
# SSM에 전달하는 고정된 읽기 명령이다. 주문, 환경 변수, 로그나 토큰은 읽지 않는다.
READ = """awk '/^MemTotal:/{t=$2} /^MemAvailable:/{a=$2} END{if(t>0&&a>0) print t,a;else exit 1}' /proc/meminfo
df -Pk / | awk 'NR==2 {print $2,$3,$4}'
if test -r /var/lib/outing-watch/state.json; then
python3 -I -B - <<'PY'
import json
s=json.load(open('/var/lib/outing-watch/state.json'))
print('WATCH',json.dumps([s['last'],sum(d['probe']=='reply' for d in s['slots'].values()),s['events'][-8:]]))
PY
fi"""


def summary(text):
    """기존 메모리 응답을 유지한다. 21단계 활동의 고정 이름과 시각만 허용한다."""
    body,_,tail=text.partition('WATCH ')
    result=memory(body)
    if tail:
        try:
            latest,healthy,events=json.loads(tail)
            apps={'outing','cafe-orders','sales','tickets','support','delivery','pay'}
            kinds={'silent','attempt','requested','deferred','uncertain','recovered','hold','cooldown','limit','http-error'}
            if type(latest)==int and type(healthy)==int and 0<=healthy<=7:
                result['watch']={'at':latest,'healthy':healthy,'events':[
                    [ts,app,kind] for ts,app,kind in events[-8:] if type(ts)==int and app in apps and kind in kinds]}
        except (TypeError,ValueError,IndexError):
            pass
    return result


def connect():
    """기존 개인 프로필만 사용한다. 무료 상태가 불명확하면 추가 조회를 보류한다."""
    session = boto3.Session(profile_name=os.environ['AWS_PROFILE'],region_name=REGION)
    owner = session.client('sts').get_caller_identity()
    if owner['Account'] != os.environ['LAB_ACCOUNT'] or owner['Arn'].endswith(':root'):
        raise RuntimeError('account')
    plan=session.client('freetier',region_name='us-east-1').get_account_plan_state()
    if (plan['accountPlanType']!='FREE' or plan['accountPlanStatus']!='ACTIVE'
        or plan['accountPlanExpirationDate']<=datetime.now(UTC)):
        raise RuntimeError('plan')
    return session,plan


def discover(cf):
    """논리 ID로 대상 리소스를 찾는다. 실제 ID는 화면 파일에 넣지 않는다."""
    cache = {}
    def resource(stack, key, kind):
        if stack not in cache:
            pages = cf.get_paginator('list_stack_resources').paginate(StackName='ryucho7-'+stack)
            cache[stack]={v['LogicalResourceId']:v for p in pages for v in p['StackResourceSummaries']}
        item = cache[stack][key]
        if item['ResourceType']!=kind or item['ResourceStatus'] not in ('CREATE_COMPLETE','UPDATE_COMPLETE'):
            raise RuntimeError('stack')
        return item['PhysicalResourceId']
    result={}
    for key,(stack,api,host,functions) in APPS.items():
        result[key]=dict(api=resource(stack,api,'AWS::ApiGatewayV2::Api'),
            host=resource(host,'Host','AWS::EC2::Instance') if host else None,
            functions=[resource(s,f,'AWS::Lambda::Function') for s,f in functions])
    return result


def metrics(refs):
    for key,obj in refs.items():
        for kind,(_,_,dim,_) in METRICS.items():
            ids={'ApiId':[obj['api']],'InstanceId':[obj['host']],'FunctionName':obj['functions']}[dim]
            for index,ident in enumerate(ids):
                if ident:
                    yield key,kind,index,ident


def board(refs):
    """하나의 비공개 보드에 32개 기본 지표를 그린다. 유료 상세 지표를 켜지 않는다."""
    names={'cafe':'카페','ticket':'예매','outing':'통합','street':'상점가'}
    labels=['요청 수','평균 응답 시간 · ms','클라이언트 오류 · 4xx','서버 오류 · 5xx',
            'EC2 CPU · %','EC2 상태 검사 실패','Lambda 호출','Lambda 오류']
    widgets=[]
    for n,(kind,title) in enumerate(zip(['requests','latency','client','server','cpu','failed','calls','errors'],labels)):
        ns,metric,dim,stat=METRICS[kind]
        lines=[]
        for key,m,i,ident in metrics(refs):
            if m==kind:
                label=names[key]
                if key=='street' and dim=='FunctionName':
                    label+=' Spring' if i else ' Guest'
                lines.append(['AWS/'+ns,metric,dim,ident,dict(label=label)])
        widgets.append(dict(type='metric',x=n%2*12,y=n//2*6,width=12,height=6,
            properties=dict(metrics=lines,title=title,region=REGION,view='timeSeries',
                            period=300,stat=stat,stacked=False,yAxis={'left':{'min':0}})))
    return dict(start='-PT6H',periodOverride='inherit',widgets=widgets)


def install(cw,refs):
    """대시보드는 리전 공통이다. 무료 수량을 넘기거나 기존 동명 보드를 덮어쓰지 않는다."""
    doc=board(refs)
    if sum(len(w['properties']['metrics']) for w in doc['widgets'])>50:
        raise RuntimeError('too many metrics')
    found=[x['DashboardName'] for p in cw.get_paginator('list_dashboards').paginate()
           for x in p['DashboardEntries']]
    if BOARD not in found:
        if len(found)>=3:
            raise RuntimeError('dashboard limit')
        reply=cw.put_dashboard(DashboardName=BOARD,DashboardBody=json.dumps(doc,ensure_ascii=False))
        if reply.get('DashboardValidationMessages'):
            raise RuntimeError('dashboard validation')
    saved=json.loads(cw.get_dashboard(DashboardName=BOARD)['DashboardBody'])
    if saved!=doc:
        raise RuntimeError('different dashboard')
    print('AWS 통합 보드 확인',len(saved['widgets']),'개 그래프')


def memory(text):
    """OS의 사용 가능 메모리와 루트 볼륨의 현재 사용량이다. 과거 시계열은 만들지 않는다."""
    total,avail,size,used,free=map(int,text.split())
    if not (0<avail<=total and size>0 and 0<=used<=size and 0<=free<=size):
        raise ValueError('sample')
    return dict(mem=round((total-avail)*100/total,1),mib=round(total/1024),
                disk=round(used*100/size,1),free=round(free/1048576,1))


def os_samples(ssm,running):
    """현재 실행 중인 대상만 한 번에 조회한다. 불명확한 결과는 다시 실행하지 않는다."""
    if not running:
        return {}
    cmd=ssm.send_command(DocumentName='AWS-RunShellScript',InstanceIds=list(running),
        TimeoutSeconds=30,Parameters={'commands':[READ],'executionTimeout':['30']})['Command']['CommandId']
    values={}
    for _ in range(10):
        time.sleep(1)
        rows=ssm.list_command_invocations(CommandId=cmd,Details=True)['CommandInvocations']
        if len(rows)==len(running) and all(r['Status'] not in ('Pending','InProgress','Delayed') for r in rows):
            break
    for row in rows:
        if row['Status']=='Success' and row['InstanceId'] in running:
            try:
                values[running[row['InstanceId']]]=summary(row['CommandPlugins'][0]['Output'])
            except (ValueError,KeyError,IndexError):
                continue
    return values


def points(cw,kind,ident,start,end):
    """5분 × 288구간. 누락은 누락으로 남기고 시간순으로 정렬한다."""
    ns,metric,dim,stat=METRICS[kind]
    stats=['Sum','SampleCount'] if kind=='latency' else [stat]
    data=cw.get_metric_statistics(Namespace='AWS/'+ns,MetricName=metric,
        Dimensions=[dict(Name=dim,Value=ident)],StartTime=start,EndTime=end,
        Period=300,Statistics=stats)['Datapoints']
    pairs=[]
    for point in data:
        ix=int((point['Timestamp']-start).total_seconds()//300)
        if 0<=ix<288:
            pairs.append([ix,*[round(point[k],4) for k in stats]])
    return sorted(pairs)


def collect(session,plan,refs):
    """한 번의 실행에 하루치만 읽는다. 탭 전환과 필터 조작은 AWS를 재호출하지 않는다."""
    now=datetime.now(UTC)
    end=now.replace(minute=now.minute//5*5,second=0,microsecond=0)
    start=end-timedelta(days=1)
    ec=session.client('ec2')
    cw=session.client('cloudwatch')
    ssm=session.client('ssm',config=Config(retries={'total_max_attempts':1}))
    assigned={obj['host']:key for key,obj in refs.items() if obj['host']}
    if len(assigned)!=3:
        raise RuntimeError('scope')
    info=ec.describe_instances(InstanceIds=list(assigned))
    states={i['InstanceId']:i['State']['Name'] for r in info['Reservations'] for i in r['Instances']}
    running={host:key for host,key in assigned.items() if states.get(host)=='running'}
    apps={k:dict(state=states.get(v['host'],'unknown') if v['host'] else 'serverless',
                 series={},missing=[],os=None) for k,v in refs.items()}
    with ThreadPoolExecutor(max_workers=5) as pool:
        samples=pool.submit(os_samples,ssm,running)
        queue=[(k,m,i,pool.submit(points,cw,m,ident,start,end)) for k,m,i,ident in metrics(refs)]
        for k,m,i,job in queue:
            metric=m+str(i) if m in ('calls','errors') else m
            try:
                apps[k]['series'][metric]=job.result()
            except Exception:
                apps[k]['missing'].append(metric)
        try:
            for k,sample in samples.result().items():
                apps[k]['os']=sample
        except Exception:
            pass
    balance=plan['accountPlanRemainingCredits']
    return dict(real=True,at=int(now.timestamp()),end=int(end.timestamp()),apps=apps,
                usd=balance['amount'] if balance['unit']=='USD' else None,
                expires=int(plan['accountPlanExpirationDate'].timestamp()))


def render(data,dest):
    """운영 수치는 Git 바깥의 전용 폴더에만 쓴다. 완성한 결과로 이전 파일을 교체한다."""
    dest=dest.resolve()
    if ROOT in dest.parents or dest==ROOT or any((p/'.git').exists() for p in [dest,*dest.parents]):
        raise ValueError('output directory')
    dest.mkdir(parents=True,exist_ok=True)
    template=(ROOT/FILE).read_text(encoding='utf-8')
    marker='/*PRIVATE_SNAPSHOT*/null'
    if template.count(marker)!=1:
        raise RuntimeError('template')
    payload=json.dumps(data,allow_nan=False,separators=(',',':')).replace('<','\\u003c')
    for name in ('font.css','OFL.txt','PretendardVariable.woff2','Pretendard-OFL.txt'):
        shutil.copyfile(ROOT/name,dest/name)
    target=dest/'내_AWS_통합_모니터링.html'
    tmp=target.with_suffix('.tmp')
    tmp.write_text(template.replace(marker,payload),encoding='utf-8')
    tmp.replace(target)
    return target


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--install',action='store_true',help='AWS 보드 신규 생성 또는 읽기 검증만 실행')
    parser.add_argument('--open',action='store_true',help='수집 후 내 브라우저로 열기')
    args=parser.parse_args()
    try:
        session,plan=connect()
        refs=discover(session.client('cloudformation'))
        if args.install:
            install(session.client('cloudwatch'),refs)
        else:
            data=collect(session,plan,refs)
            target=render(data,Path('D:/UnionPOS-Data/FlowLabs/Monitor20'))
            print('개인 보고서 갱신',target)
            if args.open:
                import webbrowser
                webbrowser.open(target.as_uri())
    except Exception as error:
        print('작업 보류 · 프로필, 무료 플랜과 권한을 확인하세요.',type(error).__name__)
        raise SystemExit(1) from None
