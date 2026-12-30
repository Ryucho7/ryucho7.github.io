"""19단계. 공개 API와 분리된 예약 전용 함수. 한국시간으로만 운전한다."""
import json
import os
from datetime import datetime, timedelta, timezone
from decimal import Decimal as D
from math import ceil

KST = timezone(timedelta(hours=9))
UTC = timezone.utc
# 하루 계산에는 평균 월 길이를 쓴다. 예비금은 API, 로그 등과 청구 지연에 대비한다.
DISK_DAY = D('78') * D('0.096') * 24 / 730
FLEET_HOUR = (D('0.0264') + D('0.005')) * 3
RESERVE = D('15')


def estimate(now, expiry, hours, extra=0):
    """디스크는 주말에도 청구되고 서버는 평일만 가동한다. 오늘은 하루치로 계산한다."""
    days = max(1,ceil((expiry-now).total_seconds()/86400))
    dates = (now.date()+timedelta(days=i) for i in range(days+1))
    weekdays = sum(day.weekday()<5 and day < expiry.date() for day in dates)
    return DISK_DAY * days + FLEET_HOUR * (hours * weekdays + extra) + RESERVE


def budget(plan, now, end, hours, extra=0):
    """잔여 비용을 보수적으로 추산한다. 무료 상태나 잔액이 불명확하면 시작 금지."""
    if plan['accountPlanType'] != 'FREE' or plan['accountPlanStatus'] != 'ACTIVE':
        return 'plan-block'
    expiry = min(end, plan['accountPlanExpirationDate'])
    if now.date() >= expiry.date() or now + timedelta(hours=extra or hours) >= expiry:
        return 'expired'
    credit = plan['accountPlanRemainingCredits']
    if credit['unit'] != 'USD':
        return 'currency-block'
    balance = D(str(credit['amount']))
    # 잔액이 적어지면 우선 하루씩 쉬어 잔여일에 필요한 예산을 보전한다.
    required = estimate(now, expiry, hours, extra)
    return 'ok' if balance >= required else 'credit-block'


def weekend_left(now, schedule):
    """개인 CLI가 미리 등록한 주말 종료 예약만 인정한다. 일요일 자정을 넘기지 않는다."""
    if not schedule or now.weekday()<5:
        return 0
    if (schedule['State']!='ENABLED' or schedule['ScheduleExpressionTimezone']!='Asia/Seoul'
            or schedule['Name']!='weekend-close' or schedule['GroupName']!='ryucho7-power19'
            or json.loads(schedule['Target']['Input'])!={'action':'weekend-close','due':'<aws.scheduler.scheduled-time>'}):
        return 0
    close = datetime.strptime(schedule['ScheduleExpression'],'at(%Y-%m-%dT%H:%M:%S)').replace(tzinfo=KST)
    created = schedule['CreationDate'].astimezone(KST)
    if (created.weekday()<5 or not created<=now<close or close-created>timedelta(hours=8,minutes=2)
            or (close-timedelta(seconds=1)).weekday()<5):
        return 0
    return (close-now).total_seconds()/3600


def decide(event, now, start, hours, end, extra=0):
    """지연된 시작·중지 요청은 재실행하지 않는다. 다음 순찰은 독립된 예약이다."""
    if not (0 <= start < 24 and 1 <= hours <= 10):
        raise ValueError('window')
    action = event['action']
    if action == 'check':
        return 'check'
    scheduled = datetime.fromisoformat(event['due'].replace('Z', '+00:00'))
    if scheduled.tzinfo is None:
        return 'invalid'
    due = scheduled.astimezone(KST)
    if not 0 <= (now-due).total_seconds() < 300:
        return 'late'
    inside = now.weekday()<5 and (now.hour-start) % 24 < hours
    if action=='work' and extra>0 and now.weekday()>=5 and now<end:
        return 'start'
    if action=='weekend-close' and (due-timedelta(seconds=1)).weekday()>=5 and not inside:
        return 'stop'
    if action=='guard' and extra>0 and now<end:
        return 'skip'
    if action == 'start' and due.hour == start and due.minute == 0 and inside and now < end:
        return 'start'
    if action == 'stop' and due.hour == (start+hours) % 24 and due.minute == 0 and due.weekday()<5 and not inside:
        return 'stop'
    if action == 'guard' and due.minute == 10 and (not inside or now >= end):
        return 'stop'
    return 'skip'


def execute(event, now, cfg, ec2, billing, extra=0):
    """상태와 대상 ID를 먼저 대조한다. 응답은 요청 접수이며 기동 완료를 뜻하지 않는다."""
    start, hours = int(cfg['OPEN_KST']), int(cfg['HOURS'])
    end = datetime.fromisoformat(cfg['END_AT'])
    action = decide(event, now, start, hours, end, extra)
    result = {'action': action, 'accepted': 0}
    if action not in ('start','stop','check'):
        return result
    ids = cfg['HOSTS'].split(',')
    if len(set(ids)) != 3 or len(ids) != 3:
        raise ValueError('targets')
    if action != 'stop':
        reason = budget(billing.get_account_plan_state(), now, end, hours, extra)
        result['budget'] = reason
        if reason != 'ok' and action == 'start':
            return result
    data = ec2.describe_instances(InstanceIds=ids)
    states = {i['InstanceId']:i['State']['Name'] for r in data['Reservations'] for i in r['Instances']}
    if set(states) != set(ids):
        raise RuntimeError('missing target')
    result['running'] = list(states.values()).count('running')
    if action == 'check':
        # DryRun으로 권한만 검사한다. 실제 서버의 전원 상태는 바뀌지 않는다.
        for method in (ec2.start_instances, ec2.stop_instances):
            try:
                method(InstanceIds=ids, DryRun=True)
            except Exception as error:
                if getattr(error,'response',{}).get('Error',{}).get('Code') != 'DryRunOperation':
                    raise
        result['dryRun'] = True
        return result
    expected = 'stopped' if action == 'start' else 'running'
    change = ec2.start_instances if action == 'start' else ec2.stop_instances
    failures = 0
    for host in ids:
        if states[host] != expected:
            continue
        try:
            # 기본 정상 종료를 사용한다. 강제 중지, 삭제, 공인 IP 고정은 하지 않는다.
            change(InstanceIds=[host])
            result['accepted'] += 1
        except Exception:
            failures += 1
    if failures:
        raise RuntimeError('power request uncertain')
    return result


def handler(event, context):
    """사용량 조회가 막혀도 정상 중지는 가능해야 한다. 브라우저 호출 경로는 없다."""
    import boto3
    from botocore.config import Config
    cfg = Config(connect_timeout=3, read_timeout=6, retries={'total_max_attempts': 1})
    try:
        now = datetime.now(KST)
        extra = 0
        if now.weekday()>=5 and event.get('action') in ('work','guard'):
            scheduler=boto3.client('scheduler',region_name='ap-southeast-2',config=cfg)
            try:
                record=scheduler.get_schedule(GroupName='ryucho7-power19',Name='weekend-close')
                extra=weekend_left(now,record)
            except scheduler.exceptions.ResourceNotFoundException:
                pass
        result = execute(event, now, os.environ,
                         boto3.client('ec2', region_name='ap-southeast-2', config=cfg),
                         boto3.client('freetier', region_name='us-east-1', config=cfg), extra)
    except Exception as error:
        code = getattr(error,'response',{}).get('Error',{}).get('Code',type(error).__name__)
        print(json.dumps({'failure':code}))
        raise RuntimeError('schedule check failed: '+code) from None
    print(json.dumps(result))
    return result
