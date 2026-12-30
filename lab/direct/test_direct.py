"""실제 AWS 자격이나 주문 요청 없이 비상 배포와 장애 후 복구를 재현한다."""
from contextlib import redirect_stdout
import io
import base64
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import Mock, patch
from types import SimpleNamespace
from urllib.request import urlopen

import index
from hosting import template
import service
import site_release as web


class LocalSite(web.Site):
    """같은 전환 코드와 HTTP 검사기를 사용하고 Lambda 버전·수정 번호만 로컬로 모의한다."""
    def __init__(self, directory):
        self.root = directory
        self.version, self.revision = '2', 1
        self.calls = []
        self.fail = ''
        self.api = Mock()
        self.fn = 'local'
        self.api.invoke.side_effect = self.invoke
        for version in ['2','3','4']:
            for path in web.PROBES:
                file = directory/version/web.asset(path)
                file.parent.mkdir(parents=True,exist_ok=True)
                file.write_text(version+path,encoding='utf8')

    def current(self):
        return dict(FunctionVersion=self.version,RevisionId=str(self.revision))

    def change(self, prior, version):
        if prior != self.current():
            raise ValueError('수정 번호 충돌')
        self.calls.append(version)
        self.version = version
        self.revision += 1
        if self.fail=='lost':
            raise TimeoutError('전환 응답 유실')
        return self.current()

    def read(self, version, event):
        with patch.object(index,'SITE',self.root/version):
            return index.handler(event,SimpleNamespace(function_version=version))

    def invoke(self, FunctionName, Qualifier, Payload):
        answer = self.read(Qualifier,json.loads(Payload))
        return dict(ExecutedVersion=Qualifier,Payload=io.BytesIO(json.dumps(answer).encode()))

    def serve(self):
        host = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self,*args):
                pass

            def do_GET(self):
                reply = host.read(host.version,web.event(self.path))
                data = base64.b64decode(reply['body'])
                if host.version=='3' and self.path=='/direct.html' and host.fail in ('bad','race'):
                    data = b'wrong'
                    if host.fail=='race':
                        host.version = '4'
                        host.revision += 1
                self.send_response(reply['statusCode'])
                for name,value in reply['headers'].items():
                    self.send_header(name,value)
                self.end_headers()
                self.wfile.write(data)

        server = ThreadingHTTPServer(('127.0.0.1',0),Handler)
        self.url = 'http://127.0.0.1:'+str(server.server_port)
        threading.Thread(target=server.serve_forever,args=(0.02,),daemon=True).start()
        return server


class TransitionTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.enterContext(redirect_stdout(io.StringIO()))
        self.enterContext(patch.object(web,'record'))
        self.host = LocalSite(Path(temp.name))
        http = self.host.serve()
        self.addCleanup(http.server_close)
        self.addCleanup(http.shutdown)
        self.expected = {web.asset(p):('3'+p).encode() for p in web.PROBES}

    def switch(self, fail=''):
        self.host.fail = fail
        with patch.object(web.time,'sleep'):
            web.switch(self.host,self.host.current(),'3',self.expected)

    def test_publish(self):
        self.switch()
        self.assertEqual(self.host.calls,['3'])

    def test_bad_candidate_preserves_previous(self):
        self.expected['index.html']=b'bad'
        with self.assertRaisesRegex(ValueError,'후보'):
            self.switch()
        self.assertEqual(self.host.calls,[])

    def test_http_corruption_really_restores_previous_bytes(self):
        with self.assertRaisesRegex(ValueError,'ROLLED_BACK'):
            self.switch('bad')
        self.assertEqual(self.host.calls,['3','2'])
        with urlopen(self.host.url+'/direct.html') as response:
            self.assertEqual(response.read(),b'2/direct.html')

    def test_lost_response_no_second_command(self):
        with self.assertRaises(TimeoutError):
            self.switch('lost')
        self.assertEqual(self.host.calls,['3'])

    def test_concurrent_deploy_blocks_stale_rollback(self):
        with self.assertRaisesRegex(ValueError,'수정 번호'):
            self.switch('race')
        self.assertEqual(self.host.version,'4')
        self.assertEqual(self.host.calls,['3'])

    def test_no_private_path_or_write(self):
        for path in ('/../index.py','/index.py','/.env','/%2e%2e/index.py','/a\\b','/unknown'):
            self.assertEqual(self.host.read('2',web.event(path))['statusCode'],404)
        request=web.event('/')
        request['requestContext']['http']['method']='POST'
        self.assertEqual(self.host.read('2',request)['statusCode'],405)

    def test_aws_resources_are_get_only(self):
        resources=template()['Resources']
        self.assertEqual({v['Properties']['RouteKey'] for v in resources.values()
                          if v['Type'].endswith('::Route')},{'GET /','GET /{proxy+}'})
        self.assertNotIn('Policies',resources['Role']['Properties'])


class ServiceTests(unittest.TestCase):
    old, new = 'a'*40,'b'*40

    def setUp(self):
        self.enterContext(redirect_stdout(io.StringIO()))
        self.enterContext(patch.object(service,'record'))

    def test_unknown_upload_never_invokes_deploy(self):
        # S3 응답 소실 후 동일 좌표로 명령을 보내지 않는다.
        target=object.__new__(service.Service)
        target.flow,target.bucket,target.s3,target.ssm='orders','lab',Mock(),Mock()
        target.state=Mock(return_value='33 1 '+self.old)
        target.s3.put_object.side_effect=TimeoutError
        with patch.object(service,'remote',return_value=self.new),patch.object(service,'git',return_value='src/main'):
            with self.assertRaises(TimeoutError):
                target.publish(self.new,b'jar')
        target.s3.put_object.assert_called_once()
        target.ssm.send_command.assert_not_called()

    def test_offline_instance_never_starts(self):
        target=object.__new__(service.Service)
        target.host,target.ssm='ec2',Mock()
        target.ssm.describe_instance_information.return_value={'InstanceInformationList':[]}
        with self.assertRaisesRegex(ValueError,'오프라인'):
            target.state()
        target.ssm.send_command.assert_not_called()

    def test_server_change_after_upload_cancels_delivery(self):
        target=object.__new__(service.Service)
        target.flow,target.bucket,target.s3,target.ssm='orders','lab',Mock(),Mock()
        target.state=Mock(side_effect=['33 1 '+self.old,'34 1 '+self.new])
        with patch.object(service,'remote',return_value=self.new),patch.object(service,'git',return_value='src/main'):
            with self.assertRaisesRegex(ValueError,'서버 버전'):
                target.publish(self.new,b'jar')
        target.ssm.send_command.assert_not_called()

    def test_attempt_does_not_consume_next_ci_sequence(self):
        with patch.object(service,'git',return_value='src/main/App.java'):
            self.assertEqual(service.plan('orders',self.new,'33 1 '+self.old),'orders/33-2-'+self.new)
        for state in ['33 1 '+self.new,'','33 999999 '+self.old]:
            with self.assertRaises(ValueError):
                service.plan('orders',self.new,state)

    def test_tests_only_no_restart(self):
        with patch.object(service,'git',return_value=''),self.assertRaisesRegex(ValueError,'실행 코드'):
            service.plan('settlement',self.new,'12 1 '+self.old)

    def test_receipt_binds_exact_bytes(self):
        digest='a'*64
        for result in ['VERIFIED','ROLLED_BACK','MANUAL_CHECK','REJECTED']:
            body=f'{result} {digest}\n'.encode()
            self.assertEqual(service.outcome(body,digest),result)
            self.assertEqual(service.outcome(body,'b'*64),'UNKNOWN')
        self.assertEqual(service.outcome(b'',digest),'UNKNOWN')

    def test_no_duplicate_ssm_when_response_is_lost(self):
        target=object.__new__(service.Service)
        target.flow,target.bucket,target.host,target.doc='orders','lab','ec2','fixed'
        target.s3,target.ssm,target.state=Mock(),Mock(),Mock(return_value='33 1 '+self.old)
        target.ssm.send_command.side_effect=TimeoutError
        with patch.object(service,'remote',return_value=self.new),patch.object(service,'git',return_value='src/main'):
            with self.assertRaises(TimeoutError):
                target.publish(self.new,b'jar')
        self.assertEqual(target.ssm.send_command.call_count,1)
        self.assertEqual(target.s3.put_object.call_args.kwargs['IfNoneMatch'],'*')
        self.assertEqual(target.ssm.send_command.call_args.kwargs['Parameters']['Attempt'],['2'])

    def test_stale_push_never_sends(self):
        target=object.__new__(service.Service)
        target.flow,target.bucket,target.s3,target.ssm='settlement','lab',Mock(),Mock()
        target.state=Mock(return_value='12 1 '+self.old)
        with patch.object(service,'remote',side_effect=[self.new,self.old]),patch.object(service,'git',return_value='ui'):
            with self.assertRaisesRegex(ValueError,'원격'):
                target.publish(self.new,b'jar')
        target.ssm.send_command.assert_not_called()
