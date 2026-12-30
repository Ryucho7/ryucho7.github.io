"""지원 문서 중 합성 매뉴얼 한 문단만 사용해 Bedrock 요약을 시험한다."""
from contextlib import closing
from pathlib import Path
import os, sqlite3
from datetime import datetime, timezone, timedelta

MODEL='amazon.nova-micro-v1:0'
TOPIC='가게 운영 가이드 3쪽 · 출력'
MANUAL='주문서나 영수증이 출력되지 않으면 프린터 전원과 용지 방향을 확인하세요. 테스트 인쇄 후 주문 내역에서 재출력을 선택하세요. 결제 버튼은 다시 누르지 마세요.'
def client():
    """로컬 AWS 프로필을 사용한다. 무료 플랜과 잔액을 확인하지 못하면 호출하지 않는다."""
    import boto3
    from botocore.config import Config
    profile=os.environ.get('AWS_PROFILE')
    if not profile:raise ValueError('개인 프로필을 지정하세요.')
    session=boto3.Session(profile_name=profile)
    cfg=Config(retries={'total_max_attempts':1},connect_timeout=4,read_timeout=15)
    plan=session.client('freetier',region_name='us-east-1',config=cfg).get_account_plan_state()
    if not (plan['accountPlanType']=='FREE' and plan['accountPlanStatus']=='ACTIVE'
            and float(plan['accountPlanRemainingCredits']['amount'])>=5
            and plan['accountPlanExpirationDate']>datetime.now(timezone.utc)):
        raise ValueError('무료 플랜의 상태와 잔액을 확인하세요.')
    return session.client('bedrock-runtime',region_name='ap-southeast-2',config=cfg)

def summarize(home,record,factory=client):
    """KST 하루 한 번의 시도만 허용한다. 시간 초과도 횟수에 포함하며 자동 재시도하지 않는다."""
    if record.get('source')!=TOPIC or record.get('answer')!=MANUAL:
        raise ValueError('허용되지 않은 문서입니다.')
    today=datetime.now(timezone(timedelta(hours=9))).date().isoformat()
    with closing(sqlite3.connect(Path(home)/'nova.sqlite')) as db, db:
        db.execute('create table if not exists quota(day text primary key, summary text)')
        cached=db.execute('select summary from quota where day=?',(today,)).fetchone()
        if cached:
            if cached[0]:return cached[0]
            raise RuntimeError('이미 오늘 호출을 시도했습니다.')
        api=factory()
        db.execute('insert into quota values (?,null)',(today,))
        db.commit()
        # 실제 사용자 질문, 문서, 키, 주문 번호를 전송하지 않는다.
        answer=api.converse(modelId=MODEL,messages=[{'role':'user','content':[{
            'text':'다음 가상 매뉴얼만 근거로 한국어 두 문장으로 요약하세요. 재결제 금지 안내를 포함하세요. '+MANUAL}]}],
            inferenceConfig={'maxTokens':140,'temperature':0.0})
        text=answer['output']['message']['content'][0]['text'].strip()
        if not text or answer['stopReason']!='end_turn':raise RuntimeError('불완전한 응답입니다.')
        db.execute('update quota set summary=? where day=?',(text,today))
        return text
