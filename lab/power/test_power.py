"""한국시간 경계, 잔액 차단, 예약 지연 및 재전달을 실제 AWS 요청 없이 재현한다."""
import json
import unittest
from datetime import datetime, timedelta
import power
import deploy
import weekend

KST = power.KST
UTC = power.UTC
END = datetime(2027,6,30,10,15,31,tzinfo=KST)
HOSTS = ['cafe','ticket','outing']


class Fake:
    """재시작 요청 수락과 실제 부팅은 구분한다. 상태 변경은 테스트가 명시한다."""
    def __init__(self):
        self.state = dict.fromkeys(HOSTS,'stopped')
        self.called = []
        self.money = 200
        self.plan = 'FREE'

    def describe_instances(self, InstanceIds):
        return dict(Reservations=[dict(Instances=[
            dict(InstanceId=i,State=dict(Name=self.state[i])) for i in InstanceIds])])

    def start_instances(self, InstanceIds):
        self.called.append(('start',InstanceIds[0]))

    def stop_instances(self, InstanceIds):
        self.called.append(('stop',InstanceIds[0]))

    def get_account_plan_state(self):
        return dict(accountPlanType=self.plan, accountPlanStatus='ACTIVE',
                    accountPlanExpirationDate=END,accountPlanRemainingCredits=dict(amount=self.money,unit='USD'))


class PowerTest(unittest.TestCase):
    def setUp(self):
        self.api = Fake()
        self.cfg = dict(HOSTS=','.join(HOSTS),OPEN_KST='9',HOURS='10',END_AT=END.isoformat())

    def invoke(self, action, hour, minute=0, lag=30, day=None):
        now = (day or datetime(2027,1,1,tzinfo=KST)).replace(hour=hour,minute=minute,second=0)
        msg = dict(action=action,due=now.astimezone(UTC).isoformat())
        return power.execute(msg,now+timedelta(seconds=lag),self.cfg,self.api,self.api)

    def test_each_opening_and_duplicate(self):
        for h in range(24):
            self.invoke('start',h)
        self.assertCountEqual(self.api.called,[('start',host) for host in HOSTS])
        self.api.state = dict.fromkeys(HOSTS,'pending')
        self.assertEqual(self.invoke('start',9)['accepted'],0)

    def test_each_closing_even_when_billing_is_down(self):
        self.api.state = dict.fromkeys(HOSTS,'running')
        self.api.get_account_plan_state = None
        for h in range(24):
            self.invoke('stop',h)
        self.assertCountEqual(self.api.called,[('stop',host) for host in HOSTS])

    def test_hourly_guard_never_starts(self):
        self.api.state = dict.fromkeys(HOSTS,'running')
        for h in range(24):
            expect = 0 if 9<=h<19 else 3
            self.assertEqual(self.invoke('guard',h,10)['accepted'],expect)
        self.assertTrue(all(op=='stop' for op,_ in self.api.called))

    def test_invalid_schedule_and_delayed_messages(self):
        for delay in [-1,300,3600]:
            self.assertEqual(self.invoke('start',9,lag=delay)['action'],'late')
        self.assertEqual(self.invoke('start',9,1)['accepted'],0)
        self.assertEqual(self.invoke('unknown',9)['accepted'],0)
        self.assertFalse(self.api.called)

    def test_no_charge_without_valid_plan(self):
        self.api.money=80
        self.assertEqual(self.invoke('start',9)['budget'],'credit-block')
        self.api.plan='PAID'
        self.assertEqual(self.invoke('start',9)['budget'],'plan-block')
        self.api.plan='FREE'
        self.assertEqual(self.invoke('start',9,day=END)['budget'],'expired')
        self.assertEqual(self.invoke('start',9,day=END+timedelta(days=1))['accepted'],0)
        self.assertFalse(self.api.called)

    def test_saved_dates_cross_year(self):
        anchor=datetime(2026,12,31,23,59,tzinfo=KST)
        for op,first in deploy.windows(anchor):
            request=deploy.schedule(op,first,END,'sandbox','role')
            self.assertEqual(first.date().isoformat(),'2027-01-01')
            self.assertEqual(request['StartDate'].astimezone(KST),first)
            self.assertEqual(request['ScheduleExpressionTimezone'],'Asia/Seoul')
            if op=='start' and first.hour==9:
                self.assertEqual(request['StartDate'].hour,0)
            if op=='guard':
                self.assertEqual(request['StartDate'].isoformat(),'2026-12-31T15:10:00+00:00')

    def test_weekend_closed_unless_work_session(self):
        saturday=datetime(2027,1,2,9,0,tzinfo=KST)
        self.assertEqual(self.invoke('start',9,day=saturday)['action'],'skip')
        self.assertEqual(self.invoke('work',9,day=saturday)['action'],'skip')
        msg=dict(action='work',due=saturday.astimezone(UTC).isoformat())
        self.assertEqual(power.execute(msg,saturday,self.cfg,self.api,self.api,2)['accepted'],3)
        self.assertEqual(power.decide(dict(action='guard',due=saturday.replace(minute=10).isoformat()),
                         saturday.replace(minute=10),9,10,END,2),'skip')
        self.api.state=dict.fromkeys(HOSTS,'running')
        self.assertEqual(self.invoke('weekend-close',11,day=saturday)['accepted'],3)
        self.assertEqual(self.invoke('guard',11,10,day=saturday)['accepted'],3)

    def test_weekend_schedule(self):
        now=datetime(2027,1,3,22,0,tzinfo=KST)
        record=deploy.schedule('weekend-close',now+timedelta(hours=2),END,'sandbox','role',True)
        record['CreationDate']=now.astimezone(UTC)
        self.assertEqual(power.weekend_left(now,record),2)
        self.assertEqual(power.weekend_left(now+timedelta(hours=2),record),0)
        record['State']='DISABLED'
        self.assertEqual(power.weekend_left(now,record),0)

    def test_weekdays_and_disks(self):
        start=datetime(2026,12,30,9,tzinfo=KST)
        expected=power.DISK_DAY*183+power.FLEET_HOUR*1300+power.RESERVE
        self.assertAlmostEqual(float(power.estimate(start,END,10)),float(expected))
        self.assertLess(expected,200)
        self.assertEqual(self.invoke('start',9,day=END)['budget'],'expired')

    def test_weekend_boundaries(self):
        weekend_start = datetime(2027,1,2,14,0,tzinfo=KST)
        self.assertEqual(weekend.finish(weekend_start,2).hour,16)
        self.assertEqual(weekend.finish(weekend_start,8).hour,22)
        for invalid in [0,9]:
            with self.assertRaises(ValueError):
                weekend.finish(weekend_start,invalid)
        sunday = datetime(2027,1,3,22,0,tzinfo=KST)
        self.assertEqual(weekend.finish(sunday,2).weekday(),0)
        with self.assertRaises(ValueError):
            weekend.finish(sunday,3)
        with self.assertRaises(ValueError):
            weekend.finish(sunday+timedelta(days=1),1)

    def test_first_weekday_crosses_weekend(self):
        now=datetime(2027,1,1,19,30,tzinfo=KST)
        saved=dict(deploy.windows(now))
        self.assertEqual(saved['start'].astimezone(UTC).isoformat(),'2027-01-04T00:00:00+00:00')
        self.assertEqual(saved['stop'].astimezone(UTC).isoformat(),'2027-01-04T10:00:00+00:00')

    def test_no_unmanaged_server(self):
        self.cfg['HOSTS']='cafe,ticket,outing,unknown'
        with self.assertRaises(ValueError):
            self.invoke('start',9)
        self.assertFalse(self.api.called)


if __name__=='__main__':
    unittest.main()
