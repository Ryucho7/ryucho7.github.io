# June · 백엔드 개발자

[포트폴리오](https://ryucho7.github.io/) · [기술 블로그](https://ryucho7.github.io/blog/) · [3D 카페](https://ryucho7.github.io/cafe-3d/) · [학습 자료](#learning)

2017년부터 Java와 Spring으로 매장 주문·결제 서비스와 프랜차이즈 관리 시스템을 개발하고 운영해 왔습니다. 여기서는 운영 중 겪은 문제를 가상 주문으로 재현합니다.

## 대표 개인 프로젝트

- [OrderFlow](https://github.com/Ryucho7/orderflow) · POS 접수 응답이 사라진 주문을 다시 보냈을 때의 [전송과 접수 기록](https://ryucho7.github.io/orderflow/#order)
- [TicketFlow](https://github.com/Ryucho7/ticketflow) · 서로 다른 사용자가 같은 좌석을 고르는 [예매 실험](https://ryucho7.github.io/ticketflow/)
- [PayFlow](https://github.com/Ryucho7/payflow) · 부분 환불 전후의 [가상 지갑과 원장](https://ryucho7.github.io/payflow/)

## 운영 사례

[결제 승인과 주문 누락](https://ryucho7.github.io/blog/approval/) · [단말별 설정 이관](https://ryucho7.github.io/blog/settings/) · [저장과 전체 처리 시간 비교](https://ryucho7.github.io/blog/pages/)

<a id="learning"></a>

## 전체 학습 자료

[기술 면접 300문항](https://ryucho7.github.io/interview.html#q6)에서 짧은 답변과 핵심 용어, 상황별 풀이, 코드 두 곳과 꼬리 문답 두 쌍을 볼 수 있습니다. 1분 말하기 연습에서는 답변을 확인해도 꼬리 답변이 접혀 있어 먼저 말해 볼 수 있습니다. [Q190](https://ryucho7.github.io/interview.html#q190)·[Q205](https://ryucho7.github.io/interview.html#q205)·[Q206](https://ryucho7.github.io/interview.html#q206)은 보충 예제와 같은 원리를 쓰는 실제 프로젝트의 코드를 구분했습니다.

[백엔드 전체 학습 목차](https://ryucho7.github.io/study.html)에서 1~105번 중 구현한 102단계를 순서대로 읽을 수 있습니다. [1~30단계만 보기](https://ryucho7.github.io/study.html?range=1-30)도 지원합니다. 1~14는 OrderFlow, [15~18](https://ryucho7.github.io/study.html#s15)은 TicketFlow의 같은 번호, 19~30은 통합 운영과 면접, 31~105는 공동 매장과 June Pay, June City입니다. 96·97·99는 프로젝트 구현에서 제외해 보충 예제만 제공합니다. 별도 과정 번호는 합산하지 않았습니다.

[1단계부터 이어 읽기](https://ryucho7.github.io/order-study/01.html)를 열고 하단의 다음 단계로 이동하세요. [15단계 예매 모니터링](https://ryucho7.github.io/lessons/15.html)부터 [30단계 긴급 복구](https://ryucho7.github.io/lessons/30.html)까지도 독립된 학습 노트가 있습니다. [1단계 서버 시작](https://ryucho7.github.io/order-study/01.html#flow)부터 [105단계 이력 재생](https://ryucho7.github.io/lessons/105.html#flow)까지 각 장의 **구현 이유와 실행 순서**에서 핵심 용어와 실행 순서별 코드를 확인할 수 있습니다. [환불과 수수료 계산](https://ryucho7.github.io/order-study/14-3.html#flow) 등 세부 실습 15편도 같은 방식으로 읽습니다.

초반 29편은 `tools/order-study.cjs`가 기존 HTML 예제를 읽어 `lessons/1~14단계_구현_이유와_실행_순서.json`과 연결합니다. part는 본문 코드 블록 순서이며 fromLine과 toLine은 해당 예제의 첫 줄을 1로 센 발췌 범위입니다. `node tools/check-early-interviews.cjs <site>`로 본문과 구간별 코드, 접기와 인쇄, 면접 연결을 검사합니다.

[31~105단계 코드와 설명](https://ryucho7.github.io/study.html?range=31-105)에서 [31단계 공동 주문과 장부](https://ryucho7.github.io/lessons/31.html)부터 [105단계 3D 주문 이력 재생](https://ryucho7.github.io/lessons/105.html)까지 순서대로 읽습니다. 72편은 공개 커밋의 코드 두 곳과 해설, 결과 예측 문제를 담았습니다. 나머지 3편은 브라우저에서만 계산하는 예제이며 진도에서 제외됩니다. 원본 코드 링크는 해당 커밋과 줄 번호를 가리킵니다.

`lessons/15~30단계_코드와_해설.json`과 `lessons/31~105단계_코드와_해설.json`의 발췌문, `lessons/15~105단계_상황별_실습.json`의 예제, 해설과 목차의 제목·링크를 `tools/build-lessons.cjs`가 정적 HTML로 만듭니다. `lessons/15~105단계_구현_이유와_실행_순서.json`의 part는 해당 발췌문 번호(1 또는 2)입니다. fromLine과 toLine은 양 끝을 포함하는 원본 줄 번호입니다. 발췌문을 변경할 때는 해당 저장소의 커밋, 줄 번호와 연결된 해설도 대조합니다. `node tools/check-lessons.cjs <site>`로 1~14단계의 이동 경로와 15~105단계 91편의 코드 표시, 예제, 문제, 모바일 화면과 진도 연동을 검사합니다.

게시본으로 `node tools/check-study.cjs <site>`와 `node tools/check-interview.cjs <site>`를 실행해 목차, 링크와 진도 복원을 확인합니다. Chrome과 playwright-core가 필요합니다.

[OrderFlow 단계별 학습 목차](https://ryucho7.github.io/order-study/index.html)에서 1~14단계와 세부 실습 29편을 읽을 수 있습니다. [프로젝트별 실습과 19~30단계](https://ryucho7.github.io/classic.html#lessons)도 함께 참고하세요.

학습 원본은 [OrderFlow 14-5 커밋](https://github.com/Ryucho7/orderflow/tree/a213c9dd62cb39b2047d7dcdf15fff358899122d/docs/주문으로_배우는_백엔드)의 HTML, CSS, JS입니다. `tools/order-study.cjs`가 게시할 파일만 골라 장별 주소와 소스 링크를 변환합니다.

[통합 실습](https://ryucho7.github.io/studio.html) · [June City](https://ryucho7.github.io/june-city/) · [가맹점 운영실](https://ryucho7.github.io/flow-city/) · [성능 개선 보고서](https://ryucho7.github.io/reliability.html)

[3D 스마트 대형마트](https://ryucho7.github.io/?retail=live) · [장보기 예제](https://ryucho7.github.io/retail/) · [학습 60단계](https://ryucho7.github.io/retail/guide.html) · [면접 문답 120개](https://ryucho7.github.io/retail/guide.html?view=qa)

[마트 구현과 실행](https://github.com/Ryucho7/orderflow/tree/main/retail)에서 상품을 담아 행사 가격을 비교하고 결제와 부분 반품을 실습합니다. 금융센터 잔액, 스마트시티 주차 혜택, 공장 검사, 산업단지 입고와 본사 매대 수량을 같은 브라우저 장부에서 확인할 수 있습니다.

[3D 스마트 금융센터](https://ryucho7.github.io/?finance=live) · [금융 실습](https://ryucho7.github.io/finance/) · [학습 60단계](https://ryucho7.github.io/finance/guide.html) · [면접 문답 120개](https://ryucho7.github.io/finance/guide.html?view=qa)

[금융센터 구현과 실행](https://github.com/Ryucho7/orderflow/tree/main/finance)에서 가상 입출금과 송금, 지갑 결제, 정산 대사, 위험 심사를 체험합니다. 카페와 식당의 주문, 주차·충전 요금, 모의 예매 및 입고·공장 비용을 별도 금융 장부로 읽습니다. 금융 실습의 환불은 원본 매장과 예매를 변경하지 않습니다.

[3D 스마트시티](https://ryucho7.github.io/?city=live) · [도시 실습](https://ryucho7.github.io/smart-city/) · [학습 60단계](https://ryucho7.github.io/smart-city/guide.html) · [면접 문답 120개](https://ryucho7.github.io/smart-city/guide.html?view=qa)

[스마트시티 구현과 실행](https://github.com/Ryucho7/orderflow/tree/main/smart-city)에서 매장 주문을 주차 할인에 반영하고 충전, 공연장 입장과 귀가를 체험합니다. 같은 브라우저의 본사에서 현황을 보고, 공연 전후의 발주 수요와 버스 증차 효과를 비교할 수 있습니다.

[3D 스마트팩토리](https://ryucho7.github.io/?factory=live) · [생산 실습](https://ryucho7.github.io/smart-factory/) · [학습 60단계](https://ryucho7.github.io/smart-factory/guide.html) · [면접 문답 120개](https://ryucho7.github.io/smart-factory/guide.html?view=qa)

[스마트팩토리 구현과 실행](https://github.com/Ryucho7/orderflow/tree/main/smart-factory)에서는 생산 지시, 설비 고장과 정비, 불량 격리, 에너지 비용을 확인합니다. 검사에 합격한 생산분은 산업단지에서 검수한 뒤 배송하며, 같은 브라우저에서 입고를 확인하면 본사의 재고가 갱신됩니다.

[3D 산업단지 입장](https://ryucho7.github.io/?industry=live) · [예제 실습](https://ryucho7.github.io/industry/) · [학습 60단계](https://ryucho7.github.io/industry/guide.html) · [면접 문답 120개](https://ryucho7.github.io/industry/guide.html?view=qa)

[수요 예측부터 입고와 LOT 추적까지](https://github.com/Ryucho7/orderflow/tree/main/industry) 체험할 수 있습니다. 직접 확인한 원두와 파스타면 입고는 같은 브라우저의 해당 장부에서만 본사 재고에 더해집니다.

[3D 배달센터 입장](https://ryucho7.github.io/?delivery=live) · [예제 실습](https://ryucho7.github.io/delivery-lab/) · [학습 60단계](https://ryucho7.github.io/delivery-lab/guide.html) · [면접 문답 120개](https://ryucho7.github.io/delivery-lab/guide.html?view=qa)

[IdentityFlow](https://github.com/Ryucho7/identityflow) · [RecommendFlow](https://github.com/Ryucho7/recommendflow) · [FraudFlow](https://github.com/Ryucho7/fraudflow) · [KitchenFlow](https://github.com/Ryucho7/kitchenflow) · [DispatchFlow](https://github.com/Ryucho7/dispatchflow)

배달센터는 추천한 메뉴를 확인하고 직접 주문할 수 있도록 기존 장바구니를 엽니다. 모의 심사·조리·배차 계산은 원장을 바꾸지 않습니다. [연동과 로컬 실습](https://github.com/Ryucho7/orderflow/tree/main/delivery-lab)

[IT 데이터센터 입장](https://ryucho7.github.io/?dc=live) · [장애 재현](https://ryucho7.github.io/data-center/) · [학습 60단계](https://ryucho7.github.io/data-center/guide.html) · [면접 문답 120개](https://ryucho7.github.io/data-center/guide.html?view=qa)

[GatewayFlow](https://github.com/Ryucho7/gatewayflow) · [EventFlow](https://github.com/Ryucho7/eventflow) · [NotifyFlow](https://github.com/Ryucho7/notifyflow) · [DataFlow](https://github.com/Ryucho7/dataflow) · [ObserveFlow](https://github.com/Ryucho7/observeflow)

데이터센터는 최근 100건까지 매장 주문을 숫자로만 읽고 AWS에서 모의 장애를 재현합니다. 로컬 인프라와 자료 생성 방법은 [통합 실행 안내](https://github.com/Ryucho7/orderflow/tree/main/platform)를 참고하세요.

[3D 상점가](https://ryucho7.github.io/cafe-3d/)에서 손님으로 주문을 보내고 사장님으로 마감하는 과정을 따라갈 수 있습니다. 왼쪽 위의 **2D 홈페이지**를 누르면 [기존 포트폴리오](https://ryucho7.github.io/classic.html)로 이동합니다. [개발자 모드](https://ryucho7.github.io/?dev=1)에서는 주문별 처리 기록을 볼 수 있습니다.

- [OrderFlow](https://github.com/Ryucho7/orderflow)는 응답이 끊긴 주문의 중복 접수를 다룹니다.
- [SettlementFlow](https://github.com/Ryucho7/settlementflow)는 주문과 결제 기록이 맞지 않는 거래를 찾습니다.
- [TicketFlow](https://github.com/Ryucho7/ticketflow)는 좌석 선점과 모의 승인 후 복구를 다룹니다.
- [SupportFlow](https://github.com/Ryucho7/supportflow)는 문서에서 가게 문의의 근거를 찾습니다.
- [DeliveryFlow](https://github.com/Ryucho7/deliveryflow)는 가상 기사 배정과 위치 이력을 다룹니다.
- [PayFlow](https://github.com/Ryucho7/payflow)는 가상 지갑의 복식 원장과 부분 환불을 검증합니다.

## 3D 상점가 본사와 Flow City

[본사 매출·재고 현황판](https://ryucho7.github.io/cafe-3d/?hq=live)에서 **주문 창 ↗**을 누르고 두 창을 나란히 열어 보세요. 카페와 식당에서 주문하면 본사에 접수액과 재료 사용량이 반영됩니다. 전달 완료 매출은 별도로 표시합니다. [화면과 집계 코드](cafe-3d/street.js) · [실행과 검증 방법](cafe-3d/실행과_검증.md)

다섯 프로젝트는 각자 독립된 GitHub 저장소에서 개발합니다. [OrderFlow](https://github.com/Ryucho7/orderflow/tree/main/franchise)가 검증된 커밋을 서브모듈로 연결하고 [HQ](https://github.com/Ryucho7/orderflow/tree/main/franchise/HQ)가 운영실을 제공합니다. 각 이름을 누르면 소스가 열립니다.

| 프로젝트 | 실습 |
| --- | --- |
| [SyncFlow](https://github.com/Ryucho7/syncflow) | [연결이 끊긴 매장의 판매와 가격 동기화](https://ryucho7.github.io/flow-city/#sync) |
| [StockFlow](https://github.com/Ryucho7/stockflow) | [재고 예약과 자동 발주](https://ryucho7.github.io/flow-city/#stock) |
| [TrafficFlow](https://github.com/Ryucho7/trafficflow) | [선착순 쿠폰 발급과 중복 방지](https://ryucho7.github.io/flow-city/#traffic) |
| [SearchFlow](https://github.com/Ryucho7/searchflow) | [초성 검색과 추천](https://ryucho7.github.io/flow-city/#search) |
| [DeployFlow](https://github.com/Ryucho7/deployflow) | [장애 주입과 배포 복구](https://ryucho7.github.io/flow-city/#deploy) |

[60단계 학습 가이드](https://ryucho7.github.io/flow-city/guide.html) · [면접 문답 120개](https://ryucho7.github.io/flow-city/interview.html)

## 재즈 공연에 가는 날

[시드니 API 실습](https://ryucho7.github.io/studio.html?live=1) · [브라우저 모의 체험](https://ryucho7.github.io/studio.html) · [기존 소스와 비교](https://ryucho7.github.io/studio.html#study) · [기술 면접 24문제](https://ryucho7.github.io/studio.html#interview)

두 잔을 주문하고 한 잔을 환불해 보세요. 7,000원 결제 후 첫 마감액은 6,790원입니다. 3,500 P를 반환하면 남은 한 잔의 마감액은 3,395원입니다. 공연은 별도의 모의 거래입니다.

[로컬 설치와 복구 실험](lab/통합_서버_실행법.md)에서 응답 유실과 중복 환불을 재현할 수 있습니다. 공개 API는 고정된 합성 거래만 허용합니다. 클라우드와 로컬은 데이터와 세션을 공유하지 않습니다. 실제 결제·배달 및 공개 AI 모델 호출은 없습니다.

## 19단계 · AWS 비용 최적화와 자동 운영

카페·예매·통합 체험의 EC2는 한국시간 월~금 09:00에 시작하고 19:00에 중지합니다. 기동 지연이나 예산 보호 때문에 실제 API가 열리는 시각은 달라질 수 있습니다. [모의 체험](https://ryucho7.github.io/studio.html)은 서버를 끈 동안에도 가능합니다.

[비용 계산과 기존 코드 비교](https://ryucho7.github.io/power.html) · [예약 함수와 주말 작업 도구](lab/power/)

## 20단계 · 프로젝트 통합 모니터링

[대시보드 체험](https://ryucho7.github.io/monitor.html) · [기존 소스 비교와 실습](https://ryucho7.github.io/monitor.html#study) · [수집 코드와 테스트](lab/monitor/)

공개 화면에는 가상 지표만 표시합니다. 통합 체험에서 가장 느린 구간을 고르고 5xx와 CPU를 대조해 보세요. 개인용 조회 도구는 CloudWatch 지표와 실행 중인 서버의 메모리 및 디스크 요약을 Git 밖의 별도 파일에 저장합니다.

## 21단계 · 장애 대응과 메모리 개선

[장애 상황 6가지 체험](https://ryucho7.github.io/recovery.html) · [이전 코드 비교](https://ryucho7.github.io/recovery.html#source) · [메모리 실험](https://ryucho7.github.io/recovery.html#memory)

통합 서버에서 매분 로컬 HTTP 응답을 확인합니다. 공통 장애나 최근 미확정 거래가 있으면 재시작을 보류합니다. 로컬 Docker 모의 서버에서만 장애를 주입했고, 개인 모니터링 화면은 통합 서버의 최근 복구 이력을 읽습니다.

## 22단계 · k6 부하 테스트와 좌석 조회 개선

[사용자 수별 성능 비교](https://ryucho7.github.io/performance.html) · [기존 소스와 비교](https://ryucho7.github.io/performance.html#source) · [로컬 재현](https://ryucho7.github.io/performance.html#run)

TicketFlow를 로컬 Docker 내부망에서 10~1,000 VU로 측정했습니다. 한 좌석에 40명이 선점을 시도하는 실습도 별도로 다룹니다. 페이지는 측정 결과만 표시합니다.

## 23단계 · Redis 캐싱과 장애 대응

[중단 전후 측정표](https://ryucho7.github.io/cache.html) · [소스 비교와 캐시 수명 실습](https://ryucho7.github.io/cache.html#source) · [실행 명령](https://ryucho7.github.io/cache.html#run)

공연별 잔여석 요약에 캐시를 적용하고 로컬 Redis를 중지·복구했습니다. 공개 페이지에서는 실험 결과와 시간에 따른 좌석 상태 예시를 확인할 수 있습니다.

## 24~28단계 · 통합 성능 개선 보고서

[24 · 쿼리 튜닝](https://ryucho7.github.io/query.html) · [25 · Kafka 재처리](https://ryucho7.github.io/events.html) · [26 · Saga 보상](https://ryucho7.github.io/saga.html) · [27 · 배포와 복귀](https://ryucho7.github.io/rollout.html) · [28 · 통합 보고서](https://ryucho7.github.io/reliability.html)

티켓 만료 조회, 감사 메시지 재처리, 모의 결제 대조, 새 앱 장애를 단계별로 재현합니다. 학습 화면은 합성 실험 기록을 보여주며 서버에 부하를 보내지 않습니다.

## [운영에서 배운 백엔드 · 기술 블로그](https://ryucho7.github.io/blog/)

결제와 주문, 매출 대사, 데이터 이관, 복원 성능, 배포, Redis 장애 사례 8편을 제공합니다. [5시간을 기다린 배포가 28초 만에 끝났다](https://ryucho7.github.io/blog/actions/)에서는 GitHub Actions 실행 기록과 복구 실험을 다룹니다. 문서와 표는 JavaScript 없이 읽을 수 있습니다. [정적 문서 생성 도구](tools/blog.cjs)는 지정한 OrderFlow 커밋의 글만 읽습니다. Node.js 24와 marked 17.0.5를 준비하고 이 저장소에서 `node tools/blog.cjs ../JUNE_PROJECT`를 실행해 다시 생성합니다.

## 29단계 · 통합 기술 면접

[기술 면접 연습실](https://ryucho7.github.io/interview.html)에서 여섯 서비스와 3D 상점가, 운영 실습에 관한 300문제와 꼬리질문을 공부할 수 있습니다. 구현 단계는 원본 커밋의 코드에, 96·97·99단계는 보충 예제에 연결됩니다. 모의 면접을 선택하면 답을 가리고 1분 동안 연습할 수 있습니다. 진도와 다시 보기 표시는 브라우저에 저장됩니다.

난이도는 입문(개념과 예시), 기초(코드 읽기), 중급(구현과 경계 조건), 고급(동시성과 복구), 심화(설계 판단과 검증)로 나눴습니다. 기존 질문 번호를 유지하고 [Q81](https://ryucho7.github.io/interview.html#q81)부터 [Q160](https://ryucho7.github.io/interview.html#q160)까지 추가했습니다. 주제·난이도·연습 상태를 함께 고르면 무작위 질문과 인쇄에도 같은 범위가 적용됩니다.

[Q161~Q180](https://ryucho7.github.io/interview.html#q161)에서는 공동 주문 이벤트, 기동 예산, 분할 환불, 수요 예측, 업체 API 호환성, 구독과 결재를 다룹니다. 각 문항에서 해당 실습 단계로 돌아갈 수 있습니다.

[1~30단계 관련 98문항](https://ryucho7.github.io/interview.html?set=1-30#q256)에는 [추가 문답 Q256~270](https://ryucho7.github.io/interview.html?set=256-270#q256)이 포함됩니다. OrderFlow 세부 실습, TicketFlow 15~18단계, 통합 학습서에서 문항을 고르면 답변과 코드가 열립니다. 문항별 연결은 면접 자료의 earlyPages에 있으며 별도 저장소의 TicketFlow 가이드는 해당 네 절의 링크도 같이 검증합니다.

[실무 면접 Q271~300](https://ryucho7.github.io/interview.html?set=271-300#q271)은 입문 4문항, 기초 6문항, 중급 9문항, 고급 7문항, 심화 4문항입니다. 각 문답과 해당 단계의 학습서에서 서로 이동할 수 있습니다.

[전체 학습 자료 ZIP](https://ryucho7.github.io/study-materials.zip)을 풀고 `여기서_시작.html`을 열면 단계별 본문과 면접을 오프라인으로 읽을 수 있습니다. 외부 체험과 GitHub 원본은 인터넷 연결이 필요합니다.

[31~105단계 대표 75문항](https://ryucho7.github.io/interview.html?set=31-105#q181)은 단계마다 한 문항씩 추가했습니다. 입문 Q181~191, 기초 Q192~207, 중급 Q208~227, 고급 Q228~245, 심화 Q246~255 순서입니다. 면접 연습실의 문항 범위와 난이도를 함께 선택하거나 각 학습서에서 관련 질문을 바로 열 수 있습니다.

처음에는 [주문 중복 방지](https://ryucho7.github.io/interview.html#q6), [좌석 선점과 결제 보상](https://ryucho7.github.io/interview.html#q28), [성능 개선 수치 해석](https://ryucho7.github.io/interview.html#q48) 순으로 연습해 보세요.

[Q55~Q60 · GitHub Actions 장애와 30단계 대응](https://ryucho7.github.io/interview.html#q55)에서는 러너 배정 지연, 대기 중인 배포 취소, 비상 홈페이지의 범위, 자동 배포와의 충돌, 응답 유실, 조건부 롤백을 연습할 수 있습니다. 주제에서 **GitHub Actions · 30단계**를 선택하면 여섯 문제만 모아서 공부하거나 인쇄할 수 있습니다.

[Q61~Q73 · 기술 블로그 운영 사례](https://ryucho7.github.io/interview.html#q61)에서는 나머지 일곱 편에서 뽑은 판단 문제를 다룹니다. 전송 후보가 0건인데 매출 대사에 4건이 남는 이유와 배포 도중 처리 중이던 요청의 결과를 설명해 보세요. 주제에서 **기술 블로그 · 운영 사례**를 선택하면 13문제만 연습하거나 인쇄할 수 있습니다. 답변 아래의 링크로 원문에서 해당 근거를 확인할 수 있습니다.

## 30단계 · GitHub Actions 대기와 직접 배포

[장애 상황 네 가지](https://ryucho7.github.io/direct.html) · [실행과 복구 안내](lab/direct/직접배포와_복구_가이드.md)

빌드가 시작되지 않을 때 기존 홈페이지와 독립된 비상 주소를 준비할 수 있습니다. 주문·정산은 서버의 배포 잠금과 검증 문서를 재사용합니다. 실습에서는 로컬 HTTP 응답을 손상시켜 직전 버전 복구와 동시 변경 보호를 확인합니다.

## 실행과 배포

브라우저에서 `index.html`을 열면 경력과 대표 프로젝트를 볼 수 있습니다. `classic.html`에서는 기존 낮과 밤 전환, 마감 퀴즈, 개발 이야기를 확인합니다. 체험판은 전용 HTTPS API를 사용합니다. 실제 결제는 없습니다.

Pages 배포 시 `cafe-3d/publish.cjs`가 기본 화면과 기존 `/cafe-3d/`를 분리해 게시합니다. `/?dev=1` 등 기존 체험 주소는 쿼리를 유지해 3D로 연결합니다. `/#build` 등 기존 북마크는 2D의 해당 위치로 연결됩니다. Chrome과 Playwright가 설치된 환경에서 `node cafe-3d/tests/home.cjs`로 배포 전 검증하고, 배포 후에는 `--live`를 붙여 공개 주소를 확인합니다.

`main`에 푸시하면 GitHub Actions가 배포 목록에 있는 정적 파일만 게시합니다. 새 리소스를 추가할 때는 [파일 목록](tools/pages.sh)도 갱신하세요.

카페 그림은 이 사이트의 인라인 SVG입니다. 글꼴은 [Pretendard](Pretendard-OFL.txt)와 [Instrument Sans](OFL.txt)를 각 라이선스에 따라 포함했습니다.
