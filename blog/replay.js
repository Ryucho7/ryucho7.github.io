// 브라우저 안에서만 두 조건을 비교한다. 숫자는 본문에 표시한 실험 기록 또는 모의 입력이다.
'use strict';
const won=n=>n.toLocaleString('ko-KR')+'원';
// 주제별로 같은 출발점에서 조건 하나를 바꿔 결과와 다음 판단을 함께 보여 준다.
const trials={
  approval:['주문 권한은 7초 뒤 만료된다.','6초에 승인','12초에 승인',late=>[
    '결제사 승인 확인',late?'브라우저 401 · 주문 승인 0건':'유효한 권한으로 승인 처리',
    late?'서버가 승인 근거를 대조해 전송 1건 등록':'전송 1건 등록']],
  settings:['2번 단말에는 프린터 설정이 없다.','1번 설정 상속','단말별로 조회',own=>[
    '1번의 프린터는 P1',own?'공통 통화만 상속':'프린터까지 기본값으로 사용',own?'출력기 미지정 · 설정 필요':'다른 단말의 P1로 잘못 연결']],
  pages:['같은 6,321행의 두 저장 방식을 비교한다.','저장만 비교','조립까지 포함',all=>[
    '10회 교차 측정에서 구한 중앙값','행 단위 4.886ms',all?'페이지 67.687ms · 조립 비용으로 역전':'페이지 2.612ms · 저장 구간 단축']],
  receipts:['5,254건 중 같은 ID에 원본 두 행이 걸렸다.','금액만 확인','원전표까지 대조',check=>[
    '5,253건의 수락 근거 확인',check?'한 거래를 특정할 수 없음':'같은 금액이라도 원본이 모호함',check?'1건 보류 · 전체 수량 일치':'나머지 1건을 보내면 중복 위험']],
  deployment:['두 번째 서버에서 기동이 멈췄다.','전체 재시작','서버별로 확인',partial=>[
    '첫 서버는 새 버전으로 정상','두 번째 서버는 직전 버전으로 복구',partial?'두 번째부터 재검증 · 후속 11대 대기':'정상인 첫 서버까지 중단 위험']],
  redis:['메모리 상한으로 쓰기가 거절되는 상황이다.','PING만 실행','같은 주문 두 번',order=>[
    'PING → PONG',order?'SET 거절 · DB에서 요청 키 대조':'신규 쓰기 가능 여부 미확인',order?'주문 ID 하나 · DB 1행':'주문 성공 여부를 판정할 수 없음']],
  migration:['대상 DB에서 커밋 직후 연결이 끊겼다.','즉시 복사 반복','완료 기록 조회',check=>[
    '원본 사본 준비',check?'대상 기록과 값을 대조':'이전 커밋 결과를 모름',check?'이미 일치하면 재적재 생략':'같은 자료를 다시 쓸 위험']],
  actions:['배포 작업 상태는 취소다.','실행 이력만 확인','공개 주소 대조',read=>[
    '취소된 실행 발견',read?'공개 글과 기대 버전 일치':'현재 공개 버전은 알 수 없음',read?'재배포 생략':'먼저 실제 게시 여부를 확인']],
  ack:['첫 POS 접수 직후 응답이 사라졌다.','새 주문 번호 발급','같은 번호 재전송',same=>{
    const receipts=new Set(['O17']); receipts.add(same?'O17':'O18');
    return ['서버 PENDING · 수신함 1건','두 번째 전송 '+(same?'O17':'O18'),'수신함 '+receipts.size+'건 · '+(same?'기존 접수 확인':'중복 주문 발생')];
  }],
  seats:['A가 B2와 B3를 선점했다. B는 B3와 B4를 원한다.','빈 좌석만 저장','함께 선점',atomic=>{
    const free=['B3','B4'].filter(s=>!['B2','B3'].includes(s));
    return ['B3 충돌',atomic?'B의 요청 전체 취소':free.join()+'만 저장',atomic?'B4는 여전히 빈 좌석':'원치 않은 한 자리만 남음'];
  }],
  duplicates:['같은 주문에 3,000원, 3,000원, 5,000원이 도착한다.','매번 합산','원승인과 대조',check=>{
    let total=0;
    return [3000,3000,5000].map((n,i)=>{
      const note=check&&i?(n===total?'중복 제외':'충돌 격리'):'합산';
      if(!check||!i)total+=n;
      return note+' · 누계 '+won(total);
    });
  }],
  outbox:['발행 전후로 작업자가 멈췄다.','전송 전에 중단','ACK 직후 중단',sent=>[
    '승인과 발행할 행 저장',sent?'브로커 수신 · 발행 완료 미기록':'브로커 수신 0건','재발행 성공 시 브로커 '+(Number(sent)+1)+'건 · 집계 대상 1건']],
  lease:['6초에 시도 1번의 응답이 도착한다.','A만 실행','5초에 B 선점',claim=>{
    const current=claim?2:1;
    return ['0초 · A가 1번 선점','현재 시도 '+current+'번',current===1?'1행 갱신 · ACKED':'0행 갱신 · B의 작업 유지'];
  }],
  prices:['차 가격을 1,000원 인상했다.','과거 주문 다시 조회','새로 주문',fresh=>[
    '커피 두 잔 7,000원','차 한 잔 '+won(fresh?4000:3000),'합계 '+won(7000+(fresh?4000:3000))]],
  'api-versions':['V2로 커피 두 잔을 저장한 뒤 같은 키로 V1을 호출한다.','수량 2로 재시도','수량 3으로 변경',more=>[
    '같은 매장·구매자·요청 키','커피 수량 비교 2 ↔ '+(more?3:2),more?'409 충돌 · 기존 주문 유지':'기존 주문 ID 반환']],
  midnight:['금요일 자정을 사이에 두고 승인과 접수가 갈렸다.','승인일로 집계','접수일로 집계',received=>[
    '금요일 23시 59분 58초 승인','토요일 0시 0분 3초 접수',received?'토요일 주방 작업표에 1건':'금요일 승인 매출에 1건']],
  'index-plan':['만료된 예약 100개를 시간순으로 찾는다.','상태별 인덱스','부분 인덱스',partial=>[
    '합성 예약 30만 건',partial?'만료 시각순으로 읽고 중단':'세 상태의 후보를 모아 정렬',partial?'중앙값 0.050ms · 추가 공간 필요':'중앙값 7.009ms']],
  compensation:['예약 R7을 해제했으나 응답을 잃었다.','수량을 다시 추가','예약 상태 대조',guard=>{
    let stock=1;
    if(!guard)stock++;
    return ['환불 1건 · 해제 완료',guard?'이미 해제된 R7 · 갱신 0건':'동일한 재고 복원 반복','가용 재고 '+stock+'개'];
  }],
  balance:['서로 다른 결제 두 건이 8,000원씩 요청한다.','처음 읽은 잔액 사용','차감 때 다시 검사',guard=>{
    let balance=10000,paid=0;
    const log=[1,2].map(i=>{
      const read=guard?balance:10000;
      if(read<8000)return i+'번 거절';
      paid+=8000;balance=read-8000;return i+'번 승인 · 잔액 '+won(balance);
    });
    return [...log,'기초 잔액과 원장 차이 '+won(balance+paid-10000)];
  }],
  health:['점검은 100번 성공했다. 주문 열 건 중 두 건이 늦었다.','서버 상태 기준','30초 내 접수 기준',biz=>[
    biz?'고유 주문 10건':'점검 100회',biz?'시간 내 확인 8건':'응답 100회','성공률 '+(biz?8/10:100/100)*100+'%']],
  traces:['DB 호출 중간에 캐시 호출이 40ms 겹친다.','구간 단순 합산','중첩 시간 제외',overlap=>[
    'DB 80ms + 캐시 40ms','중복 차감 '+(overlap?40:0)+'ms','계산한 소요 시간 '+(120-(overlap?40:0))+'ms']],
  cdc:['42번을 적용한 뒤 재시작해 같은 사건을 다시 읽었다.','금액만 더하기','사건 ID 검사',safe=>{
    let sum=10000;const seen=new Set();
    for(const [id,n] of [[41,3000],[42,5000],[42,5000],[43,-3000]]){
      if(!safe||!seen.has(id))sum+=n;
      seen.add(id);
    }
    return ['41·42 적용 후 18,000원',safe?'42 재수신 제외':'42 중복 가산','43 환불 반영 후 '+won(sum)];
  }],
  load:['좌석 조회의 느린 요청을 비교한다.','100명 p99','1,000명 p99',busy=>{
    const [a,b]=busy?[105.51,71.43]:[6.92,7.87];
    return ['기존 '+a+'ms','변경 '+b+'ms',Math.abs(b-a).toFixed(2)+'ms '+(a>b?'단축':'증가')];
  }],
  waves:['열 번째 매장에서 포인트 1점이 다르다.','전체 일괄 전환','열 곳에서 중단',stop=>[
    '가상 대상 1,970곳','대조 불일치 발견',stop?'후속 '+(1970-10).toLocaleString('ko-KR')+'곳 대기':'같은 변환 오류가 전체에 퍼질 위험']],
  exports:['같은 볼륨의 여유 공간은 1,024MiB다.','행마다 예외 기록','예외 유형별 집계',group=>{
    const log=group?4:480,peak=600+20+log;
    return ['임시 600MiB + 완성본 20MiB','로그 '+log+'MiB','합계 '+peak+'MiB · '+Math.abs(1024-peak)+'MiB '+(peak>1024?'부족':'여유')];
  }],
  latency:['4초 중 한 구간의 시간만 절반으로 줄인다.','SQL을 절반으로','변환을 절반으로',convert=>{
    const saved=(convert?2100:300)/2;
    return ['기존 4,000ms',saved+'ms 절약','예상 '+(4000-saved)+'ms · '+saved/40+'% 단축'];
  }],
  bundles:['오전의 단품과 오후의 세트가 저녁에 도착한다.','현재 메뉴로 처리','판매 버전으로 처리',keep=>{
    const versions=keep?[7,8]:[8,8];
    return versions.map(v=>'버전 '+v+' · '+(v===7?'커피':'커피와 빵')).concat('빵 '+versions.filter(v=>v===8).length+'개 차감');
  }],
  images:['버전 7의 상품 사진을 교체한다.','파일 확인 실패','다른 편집자가 먼저 저장',race=>[
    '현재 사진 7 유지',race?'후보 파일 확인 · 다른 사진 8 공개':'후보 확인 실패',race?'기대 버전 불일치 · 사진 8 유지':'갱신 생략 · 사진 7 유지']],
  hold:['세 주문 중 마지막 주문의 매장 접수 여부가 불확실하다.','일괄 재전송','한 건씩 대조',review=>[
    '미전송 확정 1건 등록',review?'접수 확인 1건은 상태 대조':'기접수 주문까지 재전송',review?'수신 불명 1건은 보류':'수신 불명 건도 중복 위험']],
  libraries:['두 번째 서버에서 숫자가 문자열로 바뀌었다.','HTTP 상태만 확인','필드 타입까지 비교',contract=>[
    '서버 1 정상','서버 2 응답 200',contract?'타입 불일치 · '+(13-2)+'대 보류':'후속 11대에도 호환성 오류 위험']],
  evidence:['두 번째 전송에서 접수가 확인됐다.','서버 로그만 조회','매장 이력도 대조',receipt=>[
    '첫 응답 기록 없음','두 번째 시도에서 ACK 수신',receipt?'가상 수신함에서 첫 시도 접수 확인':'첫 전송의 도달 여부 미확인']],
  'docker-secrets':['실행 중인 앱은 파일을 읽고, 중지된 이전 버전에만 합성 키가 남아 있다.','실행 중인 앱만 검사','중지된 버전도 검사',all=>[
    '검사 대상 '+(all?2:1)+'개',all?'중지된 버전에서 합성 키 1건 발견':'일치 0건 · 이전 버전 미검사',all?'이전 버전 교체 뒤 전체 2개에서 일치 0건':'전체 결과는 아직 알 수 없음']]
};
// 같은 로직을 정적 생성과 회귀 검사에 사용하고 브라우저에서는 요청이나 저장 없이 화면만 갱신한다.
if(typeof module!=='undefined')module.exports=trials;
else {
  const box=document.querySelector('[data-trial]');
  if(box){
    const test=trials[box.dataset.trial];
    const buttons=[...box.querySelectorAll('button')];
    buttons.forEach((button,i)=>button.addEventListener('click',()=>{
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      const steps=test[3](i===1);
      box.querySelectorAll('li').forEach((li,j)=>li.textContent=steps[j]);
    }));
    box.querySelector('[role=group]').hidden=false;
  }
}
