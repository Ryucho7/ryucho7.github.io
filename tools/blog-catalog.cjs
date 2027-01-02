// 순서는 기존 글 번호와 이전·다음 글 계약이다. 면접 번호는 공개 질문 은행에서 제목을 가져온다.
const labs={
  order:['OrderFlow · 주문 재전송','orderflow/#order'], sales:['OrderFlow · 정산 보류 조회','orderflow/#sales'],
  seat:['TicketFlow · 좌석 선점','ticketflow/'], sync:['SyncFlow · 오프라인 주문','flow-city/#sync'],
  plan:['PostgreSQL · 실행계획 비교','query.html'], events:['Kafka · 중복 재처리','events.html'],
  saga:['Saga · 승인 대조와 보상','saga.html'], load:['k6 · 구간별 원자료','performance.html'],
  wallet:['WalletFlow · 지갑 거래','finance/#wallet'], observe:['ObserveFlow · 지연 구간 진단','data-center/#observe'],
  move:['June City · 84단계 데이터 전환','june-city/#infra'], deploy:['배포 전환과 자동 롤백','rollout.html'],
  direct:['GitHub Actions · 복구 판단','direct.html'], cache:['Redis · 캐시 장애','cache.html'],
  monitor:['통합 모니터링 · 수집 상태','monitor.html'], product:['ProductFlow · 상품 개정 이력','retail/#product'],
  trace:['June City · 주문별 처리 내역','june-city/#ops-trace'], recovery:['장애 복구와 메모리','recovery.html']
};
// 주소 | 주제 | 분야 | 기술 | 실습 | 질문 | 관련 글 번호 | 소개
const rows=`approval|결제와 주문|결제·주문|Spring Boot,JWT,멱등성|order|61|9,29
settings|DB 이관|데이터베이스|SQL,마이그레이션,POS|move|63|24,7
pages|성능 측정|성능|SQL,벤치마크,페이지 조립|load|65|26,17
receipts|매출 대사|결제·주문|SQL,정산,멱등성|sales|67|16,29
deployment|Docker와 AWS|인프라|Docker,AWS,Nginx|deploy|68|30,8
redis|Redis 장애|장애 대응|Redis,PostgreSQL,멱등성|cache|70|20,9
migration|데이터 이전|데이터베이스|PostgreSQL,마이그레이션,COPY|move|72|24,22
actions|GitHub Actions|인프라|GitHub Actions,CI/CD,AWS|direct|56|5,30
ack|주문 재전송|결제·주문|POS,ACK,멱등성|order|78|13,29|커피 두 잔을 두 번 전송해도 주문표는 한 장이어야 한다. 첫 접수 기록으로 응답 유실을 구별한다.
seats|좌석 선점|데이터베이스|PostgreSQL,동시성,잠금|seat|22|19,17|옆자리까지 함께 고른 두 사람이 B3에서 겹쳤다. 충돌 뒤에 남은 B4를 확인한다.
duplicates|중복 소비|분산 시스템|Kafka,멱등성,정산|events|149|12,22|3,000원, 3,000원, 5,000원. 같은 주문의 세 번째 메시지는 왜 따로 보관할까?
outbox|이벤트 발행|분산 시스템|Kafka,Outbox,Spring Boot|events|76|11,13|승인은 끝났지만 집계에는 보이지 않는다. 발행기가 기다리는 12초와 다시 선점할 수 있는 20초를 따라간다.
lease|작업 선점|분산 시스템|PostgreSQL,Lease,ACK|order|13|9,12|작업자 B가 전송을 넘겨받은 뒤 A의 응답이 왔다. 시도 번호로 오래된 쓰기를 차단한다.
prices|가격 이력|데이터베이스|SQL,스냅샷,멱등성|sync|102|15,27|가격표를 바꾸고 장바구니 순서를 뒤집었다. 어제 영수증과 오늘 새 주문의 합계를 대조한다.
api-versions|API 호환성|결제·주문|API,Spring Boot,멱등성|order|103|14,30|한 줄로 주문한 커피 두 잔과 두 줄로 나눠 보낸 커피를 어떻게 같은 주문으로 알아볼까?
midnight|영업일과 정산|결제·주문|SQL,정산,KST|sales|19|4,14|승인과 매장 접수가 자정을 사이에 두고 5초 차이로 갈렸다. 날짜 경계에 거래를 한 건 더 넣어 본다.
index-plan|실행계획|성능|PostgreSQL,SQL,인덱스|plan|50|26,23|합성 예약 30만 건에서 만료된 100개를 찾았다. 사라진 정렬과 추가된 쓰기 비용을 함께 살핀다.
compensation|재고 보상|분산 시스템|Saga,재고,멱등성|saga|233|19,29|환불된 샌드위치를 다시 팔 수 있을까? 예약 해제 직전과 직후의 실패를 비교한다.
balance|동시 출금|결제·주문|SQL,동시성,원장|wallet|217|10,18|잔액은 2,000원인데 승인 합계는 16,000원이다. 두 탭이 남긴 원장으로 사라진 차감을 찾는다.
health|업무 지표|장애 대응|Prometheus,Grafana,관측성|monitor|52|21,6|상태 점검 100회가 모두 성공한 동안 손님 열 명 중 두 명은 접수 응답을 받지 못했다.
traces|분산 추적|분산 시스템|OpenTelemetry,Trace ID,관측성|observe|215|20,31|화면에서 잰 900ms 중 주문 앱이 쓴 시간은 100ms다. 겹치는 두 호출과 비어 있는 시간을 찾는다.
cdc|변경 데이터 캡처|분산 시스템|CDC,Kafka,마이그레이션|move|298|11,24|42번 매출을 반영한 직후 프로세스가 멈췄다. 재시작 위치에 따라 합계가 달라진다.
load|부하 테스트|성능|k6,p95,JDBC|load|48|17,26|조회 465,175건의 결과에서 빨라진 구간과 느려진 구간을 나눠 봤다.
waves|단계별 이관|데이터베이스|마이그레이션,SQL,롤백|move|160|7,22|가상 이관 계획의 열 번째 매장에서 포인트 1점이 달랐다. 다음 묶음과 되돌릴 범위를 정한다.
exports|디스크 관리|인프라|Excel,임시 파일,로그|recovery|286|31,20|완성본은 20MiB인데 여유 공간 1GiB가 부족하다. 임시 파일과 반복 로그가 겹치는 순간을 계산한다.
latency|매출 조회|성능|SQL,벤치마크,관측성|plan|283|3,23|4초짜리 화면에서 300ms짜리 SQL을 두 배 빠르게 만들면 사용자는 얼마나 덜 기다릴까?
bundles|상품 동기화|데이터베이스|POS,동기화,재고|sync|296|14,15|오프라인 단말의 커피 한 잔이 저녁에 세트로 바뀌었다. 메뉴 버전으로 빵 재고를 지킨다.
images|파일 업로드|장애 대응|API,동시성,파일 저장소|product|4|27,18|미리보기에서는 멀쩡한 사진이 다른 단말에서 깨진다. 파일 확인과 공개 주소 교체 순서를 비교한다.
hold|자동 복구|장애 대응|POS,ACK,재시도|order|77|9,1|응답이 없는 주문 세 건 중 한 건은 보류했다. 수신 기록에 따라 복구 범위를 나눈다.
libraries|순차 배포|인프라|Java,CI/CD,롤백|deploy|276|5,15|두 번째 서버가 HTTP 200을 반환했지만 숫자가 문자열로 바뀌었다. 어느 지점에서 멈춰야 할까?
evidence|장애 조사|장애 대응|로그,Trace ID,POS|trace|282|21,29|첫 시도 기록과 두 번째 접수 응답 사이에서 무엇을 확인할 수 있는지 가상 문의로 살펴본다.
docker-secrets|AWS 보안|인프라|AWS,Docker,KMS,Secrets Manager,IAM|monitor|69|5,8|EC2 4대의 설정 파일 19개를 옮긴 뒤 중지된 이전 버전까지 컨테이너 41개를 다시 검사했다.`;
// 쉼표는 태그·연관 글에만 사용한다. 긴 제목과 내용은 별도의 한글 Markdown 원문에 둔다.
module.exports=rows.split('\n').map((row,i)=>{
  const [slug,topic,category,tags,lab,q,related,summary]=row.split('|');
  return {slug,i,topic,category,tags:tags.split(','),lab:labs[lab],q:Number(q),related:related.split(',').map(n=>Number(n)-1),summary};
});
