"""시간과 대상만 합성해서 운영 서버를 재시작하지 않고 보호 조건을 검증한다."""
import unittest
from watch import check, PORTS


class GuardTest(unittest.TestCase):
    def setUp(self):
        self.state={}
        self.at=1800000000

    def observe(self,value='silent',hold=False):
        self.at+=60
        mapping=value if isinstance(value,dict) else {'sales':value}
        return check(self.state,mapping,self.at,hold)

    def test_three_silences_two_replies(self):
        self.assertEqual([self.observe() for _ in range(3)],[None,None,'sales'])
        self.observe('reply')
        self.assertEqual(self.state['slots']['sales']['mode'],'verifying')
        self.observe('reply')
        self.assertEqual(self.state['slots']['sales']['mode'],'normal')
        self.assertEqual([e[2] for e in self.state['events']],['silent','attempt','recovered'])

    def test_never_start_manually_stopped(self):
        self.assertFalse(any(self.observe('manual') for _ in range(8)))

    def test_shared_failure(self):
        for _ in range(6):
            self.assertIsNone(self.observe({'support':'silent','sales':'silent'}))

    def test_cooldown_and_attempt_window(self):
        order=[i for i in range(1,36) if self.observe()]
        self.assertEqual(order,[3,13,33])

    def test_uncertain_trade_protects_apps(self):
        for _ in range(5):
            self.assertIsNone(self.observe(hold=True))
        self.assertEqual(self.state['slots']['sales']['mode'],'hold')

    def test_transient_and_unobserved_gap(self):
        self.observe()
        self.observe()
        self.at+=180
        self.assertIsNone(self.observe())
        self.observe('reply')
        self.assertIsNone(self.observe())
        self.assertIsNone(self.observe())

    def test_status_500_is_not_a_hang(self):
        for _ in range(8):
            self.assertIsNone(self.observe('http-error'))

    def test_scope(self):
        self.assertEqual(set(PORTS.values()),set(range(19400,19407)))
        self.assertFalse({'kafka','orders-db','redis','mongo'}&set(PORTS))


if __name__=='__main__':
    unittest.main()
