# POS가 주문을 받았는데 응답만 사라졌다. 다시 보내도 될까?

커피 두 잔을 주문했다. 주방에서 주문표 한 장이 나왔는데 손님 화면에는 아직 ‘전달 중’이라고 뜬다. 여기서 손님에게 주문을 처음부터 다시 하라고 안내하면 두 번째 주문표가 나올 수 있다.

## 화면 하나로는 구별할 수 없는 두 사건

첫 번째 실험에서는 요청이 POS에 도달하기 전에 끊긴다. 두 번째 실험에서는 POS가 주문을 저장하고 보낸 접수 응답(ACK)만 사라진다. 두 경우 모두 서버에는 `PAID / PENDING`이 남는다. 승인 사실은 확정됐고 접수 여부는 아직 모른다는 뜻이다.

|관찰 시점|서버가 확인한 접수|모의 POS에 남은 주문|
|---|---:|---:|
|첫 전송 직전|0|0|
|저장 직후 응답 유실|0|1|
|같은 번호로 재전송하고 응답 수신|1|1|

마지막 열은 실험에서 수신함까지 열어 봤기 때문에 쓸 수 있다. 운영 화면이 두 번째 줄에서 0건이라고 단정하면 복구 결정도 틀어진다.

## 주문 번호는 그대로, 전송 시도만 새로

OrderFlow의 모의 POS는 주문 ID를 기억한다. 첫 응답을 버린 뒤 같은 ID로 다시 보내면 기존 주문을 확인해 준다. 테스트에서는 전송 횟수와 저장된 주문 수를 따로 센다. 둘 다 한 번만 허용하면 첫 요청 자체가 유실된 경우를 복구할 수 없다.

```text
전송 1   O-17   저장 완료 → 응답 유실
전송 2   O-17   접수 이력 발견 → 응답 반환
서버     O-17   PENDING → ACKED
```

## 프린터 앞에서 한 번 더 묻는다

저장 직후 프린터가 종이를 뽑고 인쇄 완료 표시 전에 멈췄다면 어떨까. 주문 행의 유일성만으로 종이 장수까지 보장할 수 없다. 재출력은 원주문 번호를 남기는 별도 작업으로 두고, 수신 측이 접수 이력을 유지하지 못하면 매장 조회와 대조를 먼저 한다.

체험에서 첫 응답을 유실시킨 뒤 전송 수와 접수 수를 함께 보자. 모의 수신함은 같은 DB의 독립된 트랜잭션에서 접수 기록을 저장한다. 실제 장비를 도입할 때는 재시작 뒤에도 같은 번호를 알아보는지부터 다시 시험해야 한다.

## 응답을 버려도 접수 행이 남는 이유

모의 POS의 메서드는 별도 트랜잭션에서 실행된다. 첫 요청의 저장을 마친 다음 호출자에게 `false`를 돌려주는 부분이 핵심이다. 여기서 예외를 던져 저장까지 롤백해 버리면 ‘미접수’를 시험하게 된다.

[SimulatedPos.java 원문 38~42행](https://github.com/Ryucho7/orderflow/blob/49d48051e3c4caad05e73690a660109115e0bafa/src/main/java/io/github/ryucho7/orderflow/adapter/pos/SimulatedPos.java#L38-L42)

```java
// 재전송된 주문은 새 접수 기록을 추가하지 않고 이미 저장한 주문에 대한 응답을 다시 보낸다.
sql.sql("insert into pos_receipts values (?, ?) on conflict (order_id) do nothing")
        .params(claim.orderId(), Timestamp.from(clock.instant())).update();
// false를 반환하더라도 예외가 없으므로 앞선 INSERT는 커밋된다. 이 차이가 응답 유실의 핵심이다.
return !(first && claim.scenario() == Scenario.LOSE_ACK_ONCE);
```

두 번째 전송도 같은 INSERT를 실행한다. 주문 번호가 이미 있으면 추가된 행은 없지만 첫 시도가 아니므로 이번에는 성공을 알려 준다. 이 구조에서는 INSERT로 추가한 행 수와 응답으로 알려 줄 접수 여부가 다르다.

## 직접 재현하기

JDK 21과 Docker를 준비하고 [OrderFlow 49d4805](https://github.com/Ryucho7/orderflow/tree/49d48051e3c4caad05e73690a660109115e0bafa) 루트에서 [lostAcknowledgementDoesNotPrintTwice](https://github.com/Ryucho7/orderflow/blob/49d48051e3c4caad05e73690a660109115e0bafa/src/test/java/io/github/ryucho7/orderflow/OrderFlowTest.java#L552)를 실행한다.

```powershell
.\gradlew.bat :test --tests "*OrderFlowTest.lostAcknowledgementDoesNotPrintTwice"
```

PostgreSQL과 Redis를 일회용 컨테이너로 띄운 테스트가 통과했다. 간격을 줄이려고 실제로 5초를 기다리는 대신 테스트 시계를 옮겼다.

|실행 순서|관측한 반환값|확인한 근거|
|---|---|---|
|첫 워커 호출|true|PENDING, 1회, POS 수신 기록 있음|
|같은 시각의 즉시 호출|false|가져갈 작업 없음|
|5초 후 워커 호출|true|ACKED, 2회, 수신 테이블 1행|

여기서 첫 `true`는 워커가 처리할 작업을 찾았다는 뜻이다. 주문이 접수됐는지는 별도의 조회로 검증했다. 모의 수신함과 실제 프린터 사이에 남는 간격도 이 때문에 중요하다.

[전체 실험 기록에서 9편 결과 확인](https://github.com/Ryucho7/ryucho7.github.io/blob/main/tools/experiments/%EC%8B%A4%ED%97%98%EA%B2%B0%EA%B3%BC.json#L10)
