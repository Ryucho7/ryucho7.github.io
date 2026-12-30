"""20단계 회귀 검사. 실제 계정 없이 수집 경계와 비용·공개 범위를 확인한다."""
from datetime import datetime, timedelta
from unittest import TestCase, main
from unittest.mock import Mock
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import monitor as m


def targets():
    return {key:dict(host='host-'+key if host else None,api='api-'+key,
                     functions=[name for _,name in fns])
            for key,(_,_,host,fns) in m.APPS.items()}


class MonitorTests(TestCase):
    def test_watch_record_only_accepts_known_labels(self):
        plain='2048000 512000\n1000 200 800'
        self.assertEqual(m.summary(plain),m.memory(plain))
        self.assertEqual(m.summary(plain+'\nWATCH incomplete'),m.memory(plain))
        item=m.summary(plain+'\nWATCH [12,7,[[5,"pay","recovered"],[4,"other","unknown"]]]')
        self.assertEqual(item['watch']['events'],[[5,'pay','recovered']])

    def test_os_formula(self):
        self.assertEqual(m.memory('2048000 512000\n1000 200 800')['mem'],75)
        self.assertEqual(m.memory('2048000 512000\n1000 200 800')['disk'],20)
        for raw in ['0 0 0 0 0','100 101 1 1 0','abc']:
            with self.assertRaises(ValueError):
                m.memory(raw)

    def test_closed_hosts_do_not_run_commands(self):
        client=Mock()
        self.assertEqual(m.os_samples(client,{}),{})
        client.send_command.assert_not_called()

    def test_metrics_fit_one_dashboard(self):
        widgets=m.board(targets())['widgets']
        self.assertEqual(len(widgets),8)
        self.assertEqual(sum(len(w['properties']['metrics']) for w in widgets),32)
        self.assertEqual(sum(i[1]=='cpu' for i in m.metrics(targets())),3)

    def test_no_overwrite_or_fourth_board(self):
        cw=Mock()
        for names in [('a','b','c'),(m.BOARD,)]:
            cw.get_paginator.return_value.paginate.return_value=[
                {'DashboardEntries':[{'DashboardName':n} for n in names]}]
            cw.get_dashboard.return_value={'DashboardBody':'{}'}
            with self.assertRaises(RuntimeError):
                m.install(cw,targets())
        cw.put_dashboard.assert_not_called()

    def test_out_of_order_latency_and_missing_interval(self):
        start=datetime(2026,12,30,0,0,tzinfo=m.UTC)
        cw=Mock()
        cw.get_metric_statistics.return_value={'Datapoints':[
            dict(Timestamp=start+timedelta(minutes=10),Sum=1000,SampleCount=1),
            dict(Timestamp=start,Sum=10000,SampleCount=100)]}
        pts=m.points(cw,'latency','example',start,start+timedelta(days=1))
        self.assertEqual(pts,[[0,10000,100],[2,1000,1]])
        self.assertEqual(cw.get_metric_statistics.call_args.kwargs['Period'],300)
        cw.get_metric_data.assert_not_called()

    def test_missing_metric_is_not_zero(self):
        cw=Mock()
        cw.get_metric_statistics.return_value={'Datapoints':[]}
        self.assertEqual(m.points(cw,'server','x',None,None),[])

    def test_cannot_write_personal_data_in_git(self):
        with self.assertRaises(ValueError):
            m.render({},m.ROOT/'lab')

    def test_public_and_private_are_separate(self):
        with TemporaryDirectory() as tmp:
            data={'real':True,'note':'</script>'}
            report=m.render(data,Path(tmp)).read_text(encoding='utf8')
            self.assertNotIn('/*PRIVATE_SNAPSHOT*/',report)
            self.assertNotIn(json.dumps(data,separators=(',',':')),report)
            public=(m.ROOT/m.FILE).read_text(encoding='utf8')
            self.assertEqual(public.count('const snapshot=/*PRIVATE_SNAPSHOT*/null'),1)
            self.assertNotIn('fetch(',public)


if __name__=='__main__':
    main()
