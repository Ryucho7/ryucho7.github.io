# 결제는 성공했는데 Kafka가 멈췄다면?

손님에게 커피를 건넸다. 주문 서버에는 승인이 있는데 집계 화면에 매출이 없다. 집계 화면을 고치려고 결제를 다시 실행할 이유는 없다. 먼저 승인에서 집계까지 어떤 기록이 남았는지 찾는다.

## 두 번 쓰는 사이에 생긴 빈틈

DB에 승인을 저장한 뒤 이벤트를 바로 보내면 두 작업 사이에서 프로세스가 종료될 수 있다. 발행 순서를 앞으로 당기면 이번에는 DB가 롤백한 승인을 소비자가 먼저 읽을 수 있다. 어느 쪽이든 한쪽의 성공 사실만으로 다른 쪽을 복원하기 어렵다.

OrderFlow는 승인과 함께 발행할 내용을 DB에 남긴다. 모의 POS에 보낼 `delivery_outbox`와 매출 집계에 보낼 `approval_events`는 목적지가 다르다. POS 접수 응답을 받았다고 집계 발행까지 완료로 바꾸면 안 된다.

## 12초와 20초 사이

발행기는 미발행 행 하나를 선점하고 다음 시도 가능 시각을 20초 뒤로 옮긴다. DB 잠금을 풀고 Kafka 전송 결과를 최대 12초 기다린다. 성공을 확인한 경우에만 같은 시도 번호로 발행 시각을 적는다.

```sql
-- 이전 시도의 뒤늦은 완료가 새 시도를 덮지 않도록 한다
UPDATE approval_events SET published_at = now()
WHERE order_id = :id AND attempts = :attempt;
```

12초는 발행기가 결과를 기다리는 한도다. 그 시간이 지났을 때 브로커가 메시지를 받았을 수도 있다. 또 브로커의 확인 직후 DB를 갱신하기 전에 멈추면 다음 작업자가 같은 내용을 보낸다.

## 복구 판정에는 두 숫자가 필요하다

발행 대기 수가 줄어도 소비자가 멈춰 있으면 집계는 따라오지 못한다. 같은 승인에 대해 미발행 행이 해소됐는지, 집계 DB에서 매장과 승인일별 금액이 한 번만 늘었는지 확인한다. 밀린 작업의 수와 가장 오래 기다린 작업의 나이를 같이 보면 한 건만 계속 실패하는 경우도 발견할 수 있다.

## 응답 없는 연결에서 실제 브로커로 전환했다

첫 단계에서는 TCP 연결만 받아 두고 Kafka 프로토콜 응답을 보내지 않는 로컬 소켓을 준비했다. 3,000원짜리 발행 대상 한 행을 PostgreSQL에 넣고 OrderFlow의 실제 `ApprovalPublisher.publish()`를 호출했다. 로그에 남은 예외 종류는 `ExecutionException`이었다. 전송 대기 한도가 12초라는 설정만으로 실제로 12초가 걸렸다고 추정할 수 없는 이유다.

[PublisherRecoveryTest.java 원문 28~34행](https://github.com/Ryucho7/ryucho7.github.io/blob/main/tools/experiments/PublisherRecoveryTest.java#L28-L34)

```java
var blocked=new ApprovalPublisher(db,json,"127.0.0.1:"+silent.getLocalPort());
try {
    blocked.publish();
    assertEquals(1,count(db,"attempts=1 and published_at is null and retry_at>now()"));
    blocked.publish();
    assertEquals(1,count(db,"attempts=1 and published_at is null"));
} finally { blocked.close(); }
```

복구 단계에서는 일회용 Kafka 3.9.1 컨테이너를 기동해 새 발행기를 연결했다. 테스트용 행의 재시도 가능 시각만 앞으로 당겼다. 실제 발행기는 브로커의 확인 뒤에 다음 SQL을 실행한다.

[ApprovalPublisher.java 원문 67~70행](https://github.com/Ryucho7/orderflow/blob/49d48051e3c4caad05e73690a660109115e0bafa/src/main/java/io/github/ryucho7/orderflow/adapter/scheduling/ApprovalPublisher.java#L67-L70)

```java
producer().send(new ProducerRecord<>("order.approved.v1", event.orderId().toString(),
        json.writeValueAsString(event))).get(12, TimeUnit.SECONDS);
db.sql("update approval_events set published_at=now() where order_id=? and attempts=?")
        .params(event.orderId(), pending.attempt()).update();
```

|발행기를 호출한 순간|attempts|published_at|
|---|---:|---|
|응답 없는 소켓에 첫 시도|1|비어 있음, 재시도 시각은 미래|
|대기 중 즉시 한 번 더 호출|1|비어 있음|
|재시도 가능 시각을 당기고 Kafka에 발행, 재호출|2|값 있음, 원래 3,000원 유지|

## 직접 재현하기

JDK 21과 로컬 Docker를 준비한다. [OrderFlow 49d4805](https://github.com/Ryucho7/orderflow/tree/49d48051e3c4caad05e73690a660109115e0bafa)의 새 사본 루트에 [추가 테스트](https://github.com/Ryucho7/ryucho7.github.io/blob/main/tools/experiments/PublisherRecoveryTest.java)와 [테스트 전용 의존성 설정](https://github.com/Ryucho7/ryucho7.github.io/blob/main/tools/experiments/publisher.gradle)을 저장한다.

```powershell
$dir = 'src/test/java/io/github/ryucho7/orderflow/adapter/scheduling'
New-Item -ItemType Directory -Force $dir
Copy-Item PublisherRecoveryTest.java $dir
.\gradlew.bat -I publisher.gradle :test --tests "*PublisherRecoveryTest"
```

별도로 기존 `outboxFailureRollsBackApproval`에서는 POS 대기 행을 미리 넣어 충돌시켰다. 승인 저장이 롤백되자 결제 상태는 UNPAID, 승인 이벤트는 0건이었다. 위의 발행기 시험은 이미 커밋한 한 행에서 시작한다. 소비자 최종 반영과 ACK 직후 강제 종료는 두 시험에서 직접 검사하지 않았다.

[전체 실험 기록에서 12편 결과 확인](https://github.com/Ryucho7/ryucho7.github.io/blob/main/tools/experiments/%EC%8B%A4%ED%97%98%EA%B2%B0%EA%B3%BC.json#L57)
