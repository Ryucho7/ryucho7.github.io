"""개별 API가 동작 중일 때 실행하는 통합 검사. 합성 거래만 만들며 AWS 호출은 대역으로 막는다."""
import concurrent.futures as futures
import secrets, tempfile, unittest, uuid, random
from pathlib import Path
from unittest.mock import patch
import journey, nova

class Integration(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.db=Path(self.temp.name)/'flow.db'
        journey.db_init(self.db)
        self.key=secrets.token_hex(32)
    def step(self,action):
        return journey.run(self.db,self.key,action,self.seat,2)
    def reserve(self):
        seats=journey.http('ticket','/api/seats?show=dawn',self.key)
        self.seat=random.choice([s['label'] for s in seats if s['state']=='FREE'])
        self.step('reserve')
        self.step('confirm')
        self.step('order')
        self.step('wallet')
    def test_charge_timeout_and_refund(self):
        """가상 결제가 이미 반영된 직후 연결이 끊기면 상태 조회만으로 복구한다."""
        self.reserve()
        real=journey.http
        def drop(service,path,key,payload=None):
            response=real(service,path,key,payload)
            if service=='pay' and path=='/api/run':raise TimeoutError()
            return response
        with patch('journey.http',drop):
            with self.assertRaises(TimeoutError):self.step('charge')
        with self.assertRaises(journey.Pending):self.step('charge')
        self.assertEqual(self.step('reconcile')['result']['charge']['balance'],13000)
        for step in ('close','send','help','return'):self.step(step)
        with futures.ThreadPoolExecutor(max_workers=8) as pool:
            states=list(pool.map(self.step,['credit']*8))
        self.assertTrue(all(s['result']['credit']['balance']==16500 for s in states))
        self.assertEqual(self.step('adjust')['result']['adjust']['delta'],-3395)
        self.assertEqual(self.step('adjust')['result']['adjust']['version'],2)
        records=real('pay','/api/state',self.key)
        self.assertEqual(len(records['rows']),3)
        self.assertTrue(records['ok'])
        self.assertEqual(real('order',journey.CAFE,self.key)['amount'],7000)
        self.assertFalse(journey.run(self.db,secrets.token_hex(32),'status')['result'])
    def test_seat_conflict(self):
        """다른 사람의 좌석은 결제 단계로 넘어갈 수 없다."""
        self.reserve()
        other=secrets.token_hex(32)
        r=journey.run(self.db,other,'reserve',self.seat,2)
        self.assertEqual(r['result'],{})
        with self.assertRaises(journey.Pending):journey.run(self.db,other,'charge')
        self.assertEqual(journey.http('pay','/api/state',other)['rows'],[])
    def test_no_uploaded_text_or_repeat(self):
        """모델 호출 대역으로 자료 출처, KST 일일 제한과 요약 재사용을 검사한다."""
        class Stub:
            count=0
            def converse(self,**args):
                self.count+=1
                return {'stopReason':'end_turn','output':{'message':{'content':[{'text':'모의 응답'}]}}}
        api=Stub()
        record={'answer':nova.MANUAL,'source':nova.TOPIC}
        with self.assertRaises(ValueError):nova.summarize(self.db.parent,dict(record,answer='개인 문서'),lambda:api)
        for _ in range(2):self.assertEqual(nova.summarize(self.db.parent,record,lambda:api),'모의 응답')
        self.assertEqual(api.count,1)
if __name__=='__main__':unittest.main()
