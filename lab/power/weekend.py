"""주말 작업 시작 도구. 웹 페이지에서 호출할 수 없으며 개인 AWS 로그인이 필요하다."""
from datetime import datetime, timedelta
import json
import os
import sys
from time import sleep
from deploy import attach, STACK, KST, UTC, schedule, verify
from power import weekend_left, budget


def finish(now, hours):
    """분 단위 종료 예약으로 올림하고 다음 평일로 넘어가는 신청은 거부한다."""
    if now.weekday()<5 or not 1<=hours<=8:
        raise ValueError('토요일과 일요일에만 1~8시간 신청할 수 있습니다.')
    close = (now+timedelta(hours=hours,seconds=59)).replace(second=0,microsecond=0)
    if (close-timedelta(seconds=1)).weekday()<5:
        raise ValueError('일요일 자정까지 끝나도록 시간을 줄이세요.')
    return close


def main(hours):
    now=datetime.now(KST)
    close=finish(now,hours)
    session,account,ids,end=attach(os.environ['AWS_PROFILE'])
    fn=session.client('lambda')
    cfg=fn.get_function_configuration(FunctionName=STACK)['Environment']['Variables']
    if cfg['HOSTS'].split(',')!=ids:
        raise RuntimeError('기존 서버와 예약 대상을 확인하세요.')
    sc=session.client('scheduler')
    # 방문 기반으로 전환한 계정에서는 세 서버 일괄 시작으로 월 예산을 우회하지 않는다.
    if sc.get_schedule(GroupName=STACK,Name='start')['State']=='DISABLED':
        raise RuntimeError('서버별 관리자 명령인 SharedFlow/fleet_deploy.py admin을 사용하세요.')
    ec=session.client('ec2')
    def states():
        rows=ec.describe_instances(InstanceIds=ids)['Reservations']
        return [i['State']['Name'] for r in rows for i in r['Instances']]
    try:
        previous=sc.get_schedule(GroupName=STACK,Name='weekend-close')
    except sc.exceptions.ResourceNotFoundException:
        previous=None
    if previous:
        print('이미 종료 예약이 있습니다.',previous['ScheduleExpression'],previous['ScheduleExpressionTimezone'])
        print('현재 상태',states())
        return
    plan=session.client('freetier',region_name='us-east-1').get_account_plan_state()
    if budget(plan,now,end,int(cfg['HOURS']),hours+1)!='ok':
        raise RuntimeError('주말 추가 사용 예산이나 플랜 상태를 확인하세요.')
    role=session.client('cloudformation').describe_stack_resource(
        StackName=STACK,LogicalResourceId='Invoker')['StackResourceDetail']['PhysicalResourceId']
    request=schedule('weekend-close',close,end,account,f'arn:aws:iam::{account}:role/{role}',True)
    print('종료 예정',close.isoformat(),close.astimezone(UTC).isoformat())
    sc.create_schedule(**request)
    verify(sc,request)
    saved=sc.get_schedule(GroupName=STACK,Name='weekend-close')
    if weekend_left(datetime.now(KST),saved)<=0:
        raise RuntimeError('종료 예약 확인 실패로 시작을 보류했습니다.')
    print('저장된 종료 시각',saved['ScheduleExpression'],saved['ScheduleExpressionTimezone'])
    # 시작 결과가 모호하면 재시작하지 않고 서버 상태와 저장된 종료 시각을 확인한다.
    payload=dict(action='work',due=datetime.now(UTC).isoformat())
    response=fn.invoke(FunctionName=STACK,Payload=json.dumps(payload).encode())
    result=json.load(response['Payload'])
    if result.get('action')!='start' or result.get('budget')!='ok':
        raise RuntimeError('시작 결과 확인 필요. 기존 종료 예약은 유지됩니다.')
    for _ in range(24):
        if states()==['running']*3:
            print('세 서버가 실행 중입니다. 애플리케이션이 준비되기까지 몇 분 걸릴 수 있습니다.')
            return
        sleep(5)
    raise RuntimeError('기동 상태를 확인하세요. 요청은 자동으로 반복하지 않습니다.')


if __name__=='__main__':
    try:
        main(int(sys.argv[1]) if len(sys.argv)==2 else 2)
    except (ValueError,RuntimeError) as error:
        print(error)
        sys.exit(1)
    except Exception as error:
        print('AWS 로그인 또는 실행 상태를 확인하세요.',type(error).__name__)
        sys.exit(1)
