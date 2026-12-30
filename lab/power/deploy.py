"""시드니 실습 계정에서만 실행하는 19단계 배포. 기존 스택과 웹 API의 역할은 건드리지 않는다."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
import json
import os
import sys
import boto3

KST = timezone(timedelta(hours=9))
UTC = timezone.utc
REGION = 'ap-southeast-2'
STACK = 'ryucho7-power19'
APPS = ['ryucho7-flow-lab-07','ryucho7-ticketflow','ryucho7-sixflow']
# 시각은 KST로 지정하고 AWS API에는 UTC 절대 시각으로 전달한다.
OPEN = 9
HOURS = 10


def attach(profile):
    session = boto3.Session(profile_name=profile, region_name=REGION)
    account = session.client('sts').get_caller_identity()['Account']
    if account != os.environ['LAB_ACCOUNT']:
        raise RuntimeError('계정 불일치')
    plan = session.client('freetier',region_name='us-east-1').get_account_plan_state()
    if plan['accountPlanType'] != 'FREE' or plan['accountPlanStatus'] != 'ACTIVE':
        raise RuntimeError('무료 플랜 확인 실패')
    cf = session.client('cloudformation')
    ids = [cf.describe_stack_resource(StackName=app,LogicalResourceId='Host')
           ['StackResourceDetail']['PhysicalResourceId'] for app in APPS]
    info = session.client('ec2').describe_instances(InstanceIds=ids)
    hosts = [i for r in info['Reservations'] for i in r['Instances']]
    if len(set(ids)) != 3 or len(hosts) != 3 or any(
            i['InstanceType']!='t3.small' or i['RootDeviceType']!='ebs'
            or i['State']['Name'] not in ('running','stopped','pending','stopping') for i in hosts):
        raise RuntimeError('서버 구성 확인 필요')
    return session, account, ids, plan['accountPlanExpirationDate'].astimezone(UTC)


def template(account, ids, end):
    """호출 역할에는 이 함수만, 실행 역할에는 지정된 서버 세 대의 전원 권한만 준다."""
    group = f'arn:aws:scheduler:{REGION}:{account}:schedule-group/{STACK}'
    fn = f'arn:aws:lambda:{REGION}:{account}:function:{STACK}'
    def allow(actions, resources):
        return dict(Effect='Allow',Action=actions,Resource=resources)
    def role(service, policies):
        trust = dict(Effect='Allow',Action='sts:AssumeRole',Principal={'Service':service+'.amazonaws.com'})
        if service=='scheduler':
            trust['Condition']={'StringEquals':{'aws:SourceAccount':account,'aws:SourceArn':group}}
        return dict(Type='AWS::IAM::Role',Properties=dict(
            AssumeRolePolicyDocument=dict(Version='2012-10-17',Statement=[trust]),
            Policies=[dict(PolicyName='PowerOnly',PolicyDocument=dict(Version='2012-10-17',Statement=policies))]))
    resources = {
        'Group':dict(Type='AWS::Scheduler::ScheduleGroup',Properties=dict(Name=STACK)),
        'Invoker':role('scheduler',[allow('lambda:InvokeFunction',fn)]),
        'Worker':role('lambda',[
            allow(['ec2:StartInstances','ec2:StopInstances'],[f'arn:aws:ec2:{REGION}:{account}:instance/{i}' for i in ids]),
            allow('scheduler:GetSchedule',f'arn:aws:scheduler:{REGION}:{account}:schedule/{STACK}/weekend-close'),
            allow(['ec2:DescribeInstances','freetier:GetAccountPlanState'],'*'),
            allow(['logs:CreateLogStream','logs:PutLogEvents'],
                  f'arn:aws:logs:{REGION}:{account}:log-group:/aws/lambda/{STACK}:*')]),
        'Logs':dict(Type='AWS::Logs::LogGroup',Properties=dict(LogGroupName='/aws/lambda/'+STACK,RetentionInDays=7)),
        'WorkerFn':dict(Type='AWS::Lambda::Function',DependsOn='Logs',Properties=dict(
            FunctionName=STACK,Runtime='python3.13',Handler='index.handler',Timeout=55,MemorySize=192,
            Role={'Fn::GetAtt':['Worker','Arn']},
            Environment=dict(Variables=dict(HOSTS=','.join(ids),OPEN_KST=str(OPEN),HOURS=str(HOURS),END_AT=end.isoformat())),
            Code=dict(ZipFile=Path(__file__).with_name('power.py').read_text(encoding='utf-8')))),
        'AsyncPolicy':dict(Type='AWS::Lambda::EventInvokeConfig',Properties=dict(
            FunctionName={'Ref':'WorkerFn'},Qualifier='$LATEST',MaximumEventAgeInSeconds=120,MaximumRetryAttempts=0))
    }
    return dict(Resources=resources)


def schedule(action, first, end, account, role, once=False):
    """반복의 첫 호출은 StartDate로 고정한다. 한국은 일광절약시간 변경이 없다."""
    if first.tzinfo is None or first.microsecond or first.second:
        raise ValueError('정확한 분 단위의 시각이 필요합니다.')
    utc = first.astimezone(UTC)
    request = dict(GroupName=STACK, Name=action, State='ENABLED', ActionAfterCompletion='DELETE',
                   ScheduleExpressionTimezone='Asia/Seoul',FlexibleTimeWindow=dict(Mode='OFF'),
                   Target=dict(Arn=f'arn:aws:lambda:{REGION}:{account}:function:{STACK}',RoleArn=role,
                    RetryPolicy=dict(MaximumRetryAttempts=0,MaximumEventAgeInSeconds=120),
                    Input=json.dumps(dict(action=action,due='<aws.scheduler.scheduled-time>'))))
    if once:
        request['ScheduleExpression']=first.astimezone(KST).strftime('at(%Y-%m-%dT%H:%M:%S)')
    else:
        request.update(StartDate=utc, EndDate=end, ScheduleExpression=(
            'rate(1 hour)' if action=='guard' else 'rate(1 day)'))
    return request


def windows(now):
    """첫 예약 후보가 배포 중 지나가지 않도록 준비 시간을 확보한다."""
    local = now.astimezone(KST)
    for action, hour in [('stop',(OPEN+HOURS)%24), ('guard',local.hour), ('start',OPEN)]:
        first = local.replace(hour=hour,minute=10 if action=='guard' else 0,second=0,microsecond=0)
        if first <= local+timedelta(minutes=2):
            first += timedelta(hours=1) if action=='guard' else timedelta(days=1)
        if action!='guard':
            while first.weekday()>=5:
                first+=timedelta(days=1)
        yield action, first


def verify(scheduler, request):
    """AWS에 저장된 시각·시간대·대상·재시도까지 다시 읽어 대조한다."""
    saved=scheduler.get_schedule(Name=request['Name'],GroupName=STACK)
    for key, value in request.items():
        if saved.get(key)!=value:
            raise RuntimeError('예약 불일치 '+key)
    if 'StartDate' in saved:
        first=saved['StartDate']
        if first <= datetime.now(UTC):
            raise RuntimeError('이미 실행 시각 경과')
        print(saved['Name'],first.astimezone(KST).isoformat(),first.astimezone(UTC).isoformat())


def deploy(session, account, ids, end, step):
    cf=session.client('cloudformation')
    if step=='create':
        cf.create_stack(StackName=STACK,TemplateBody=json.dumps(template(account,ids,end),ensure_ascii=False),
                        Capabilities=['CAPABILITY_IAM'],OnFailure='ROLLBACK')
        return
    if cf.describe_stacks(StackName=STACK)['Stacks'][0]['StackStatus'] not in ('CREATE_COMPLETE','UPDATE_COMPLETE'):
        raise RuntimeError('인프라 배포 상태 확인 필요')
    client=session.client('lambda')
    config=client.get_function_configuration(FunctionName=STACK)['Environment']['Variables']
    if config!=template(account,ids,end)['Resources']['WorkerFn']['Properties']['Environment']['Variables']:
        raise RuntimeError('대상 또는 운전 시간 불일치')
    # 전원은 바꾸지 않고 실제 실행 역할의 권한과 예산 조회를 먼저 시험한다.
    response=client.invoke(FunctionName=STACK,Payload=b'{"action":"check"}')
    result=json.load(response['Payload'])
    if result.get('budget')!='ok' or not result.get('dryRun'):
        raise RuntimeError('예약 보류 '+str(result.get('budget',result.get('errorType','unknown'))))
    print('검사 통과',result)
    if step=='check':
        return
    iam_id=cf.describe_stack_resource(StackName=STACK,LogicalResourceId='Invoker')['StackResourceDetail']['PhysicalResourceId']
    role=f'arn:aws:iam::{account}:role/{iam_id}'
    sc=session.client('scheduler')
    if any(x['Name']!='check' for x in sc.list_schedules(GroupName=STACK).get('Schedules',[])):
        raise RuntimeError('이미 예약이 있습니다. 기존 일정을 먼저 확인하세요.')
    # 중지와 보조 점검이 저장되고 검증된 후에만 시작 예약을 만든다.
    for action,first in windows(datetime.now(KST)):
        req=schedule(action,first,end,account,role)
        sc.create_schedule(**req)
        verify(sc,req)


if __name__=='__main__':
    if sys.argv[1:] not in (['create'],['check'],['schedule']):
        raise SystemExit('create | check | schedule')
    deploy(*attach(os.environ['AWS_PROFILE']),sys.argv[1])
