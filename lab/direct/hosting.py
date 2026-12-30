"""HTTPS 비상 주소 최초 설치용 템플릿. 기존 Pages와 주문 API는 변경하지 않는다."""
from common import outputs, require

STACK = 'ryucho7-direct-site-30'
TAG = {'Key':'Project','Value':STACK}
ALIAS = 'live'


def template():
    """첫 배포 전에는 503을 반환한다. 함수에 AWS 서비스 접근 정책을 부여하지 않는다."""
    resources = {}

    def add(name, kind, **props):
        resources[name] = {'Type':'AWS::'+kind,'Properties':props}
        return {'Ref':name}

    add('Role','IAM::Role',AssumeRolePolicyDocument={'Version':'2012-10-17','Statement':[
        dict(Effect='Allow',Principal={'Service':'lambda.amazonaws.com'},Action='sts:AssumeRole')]})
    fn = add('Site','Lambda::Function',Runtime='python3.12',Handler='index.handler',MemorySize=128,
             Timeout=5,Role={'Fn::GetAtt':['Role','Arn']},
             Code={'ZipFile':"def handler(event,context):\n    return {'statusCode':503,'body':'Not published'}\n"})
    add('Initial','Lambda::Version',FunctionName=fn)
    alias = add('Live','Lambda::Alias',Name=ALIAS,FunctionName=fn,
                FunctionVersion={'Fn::GetAtt':['Initial','Version']})
    api = add('Public','ApiGatewayV2::Api',Name=STACK,ProtocolType='HTTP')
    integration = add('Static','ApiGatewayV2::Integration',ApiId=api,IntegrationType='AWS_PROXY',
                      IntegrationUri=alias,PayloadFormatVersion='2.0',TimeoutInMillis=6000)
    add('Invoke','Lambda::Permission',Action='lambda:InvokeFunction',FunctionName=alias,
        Principal='apigateway.amazonaws.com',
        SourceArn={'Fn::Sub':'arn:aws:execute-api:${AWS::Region}:${AWS::AccountId}:${Public}/*/GET/*'})
    for name, path in [('Home','/'),('Asset','/{proxy+}')]:
        add(name,'ApiGatewayV2::Route',ApiId=api,RouteKey='GET '+path,
            Target={'Fn::Join':['',['integrations/',integration]]})
    add('Stage','ApiGatewayV2::Stage',ApiId=api,StageName='$default',AutoDeploy=True,
        DefaultRouteSettings=dict(ThrottlingBurstLimit=45,ThrottlingRateLimit=15))
    resources['Stage']['DependsOn']=['Home','Asset','Invoke']
    return {'Resources':resources,'Outputs':{'Function':{'Value':fn},
            'Endpoint':{'Value':{'Fn::GetAtt':['Public','ApiEndpoint']}}}}


def setup(lab):
    """명시적 최초 생성만 허용하고 기존 스택에는 업데이트를 요청하지 않는다."""
    import json
    response = lab.cfn.create_stack(StackName=STACK, TemplateBody=json.dumps(template()),
                    Capabilities=['CAPABILITY_IAM'], Tags=[TAG,{'Key':'Parent','Value':lab.parent['StackId']}])
    lab.cfn.get_waiter('stack_create_complete').wait(StackName=response['StackId'])


def settings(lab):
    stack = lab.stack(STACK)
    require(TAG in stack['Tags'] and {'Key':'Parent','Value':lab.parent['StackId']} in stack['Tags'],
            '비상 사이트 소유 확인 필요')
    return outputs(stack)
