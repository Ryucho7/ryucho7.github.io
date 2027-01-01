# Kafka가 같은 결제 내역을 세 번 보냈다. 매출도 세 배가 될까?

승인 번호가 같은 메시지 세 개가 도착했다. 금액은 차례로 3,000원, 3,000원, 5,000원이다. 모두 더하면 11,000원이다. 첫 번째만 남기면 합계는 맞아 보여도 마지막 2,000원 차이가 사라진다.

## 중복과 모순을 따로 기록한다

OrderFlow의 집계 테스트는 한 파티션의 서로 다른 위치에 같은 주문을 넣는다. Kafka에서 읽은 위치는 세 개여도 이번에 집계할 최초 승인은 하나다. 아래 숫자는 테스트 입력과 기대값이다.

|위치|입력|장부 누계|별도 기록|
|---|---:|---:|---|
|1|3,000원|3,000원|최초 승인|
|2|3,000원|3,000원|같은 내용|
|3|5,000원|3,000원|CONFLICT|

최초 기록은 비교할 기준이다. 승인 시각이 달라도 일별 마감이 달라질 수 있다. 단순히 마지막 금액으로 덮거나 유일 키 충돌을 전부 무시하면 검토할 단서가 사라진다.

## 읽은 위치를 쓸 곳도 있다

본문이 깨져 주문 번호를 꺼낼 수 없다면 주문 키로 중복을 판단할 수 없다. 이때는 토픽과 파티션, 오프셋으로 격리 기록을 구별한다. 테스트에서 위치 4의 깨진 JSON을 두 번 넣고 위치 5에 지원하지 않는 버전을 넣는다. 확인할 결과는 격리 두 건이다.

```text
같은 승인 재수신     → 원장 그대로
같은 주문, 다른 금액 → 원장 보존 + 충돌 기록
본문 해석 불가       → 수신 위치로 격리
```

## 한 주문에 여러 사건이 생기면

여기서는 주문별 최초 승인만 다룬다. 같은 번호로 두 번의 부분 환불도 들어오는 시스템이라면 주문 번호만으로 두 번째 환불을 지워 버릴 수 있다. 환불 건별 식별자와 원승인 참조를 나눠야 한다. 아래 실습에서는 세 번째 입력을 확인한 뒤 격리 수까지 읽어 보자. 소비자 단위 테스트와 실제 브로커 재기동 시험의 범위도 다르다.

## 첫 INSERT가 0행이면 어떤 질문을 해야 할까

주문이 이미 있다는 사실을 확인한 다음, 처음 저장된 매장·주문·금액·승인 시각과 이번 입력이 모두 맞는지 물어본다. 아래 조건에서 두 번째 비교를 지우면 다른 금액이 와도 중복으로 사라진다.

[ApprovalConsumer.java 원문 54~60행](https://github.com/Ryucho7/orderflow/blob/49d48051e3c4caad05e73690a660109115e0bafa/ledger/src/main/java/io/github/ryucho7/ledger/ApprovalConsumer.java#L54-L60)

```java
int added = db.sql("insert into receipts(tenant_id,order_id,amount,paid_at) values (?,?,?,?) on conflict do nothing")
        .params(event.tenant(), event.orderId(), event.amount(), paid).update();
if (added == 0 && !db.sql("""
        select exists(select 1 from receipts where tenant_id=? and order_id=? and amount=? and paid_at=?)
        """).params(event.tenant(), event.orderId(), event.amount(), paid).query(Boolean.class).single()) {
    reject(message, "CONFLICT");
}
```

확인용 SELECT는 집계 합계를 다시 더하지 않는다. 같은 내용이면 아무것도 쓰지 않고 다르면 원장을 보존한 채 별도 사유를 남긴다. 처리 위치 3이 격리된 이유를 읽어야 단순 무시와 구분할 수 있다.

## 직접 재현하기

JDK 21과 Docker를 준비하고 [OrderFlow 49d4805](https://github.com/Ryucho7/orderflow/tree/49d48051e3c4caad05e73690a660109115e0bafa) 루트에서 [duplicateAndConflictRespectOriginalAndSeoulMidnight](https://github.com/Ryucho7/orderflow/blob/49d48051e3c4caad05e73690a660109115e0bafa/ledger/src/test/java/io/github/ryucho7/ledger/ApprovalConsumerTest.java#L44)를 실행한다.

```powershell
.\gradlew.bat :ledger:test --tests "*ApprovalConsumerTest.duplicateAndConflictRespectOriginalAndSeoulMidnight"
```

같은 클래스의 `malformedRecordsAreQuarantinedByPosition`도 함께 실행했다. 두 테스트 모두 통과했다.

|주입한 레코드|실제 DB에서 검사한 결과|
|---|---|
|위치 1·2의 3,000원과 위치 3의 5,000원|서울 12월 30일 한 건 3,000원, 위치 3은 CONFLICT|
|위치 4의 깨진 JSON을 두 번 전송|INVALID_JSON 한 행|
|위치 5의 버전 2 본문|INVALID_EVENT 한 행|

테스트에서는 Spring의 리스너 자동 시작을 끄고 `ConsumerRecord`를 직접 넘겼다. PostgreSQL은 실제로 썼지만 파티션 재할당이나 브로커의 오프셋 커밋 시점은 이 결과로 확인할 수 없다.

[전체 실험 기록에서 11편 결과 확인](https://github.com/Ryucho7/ryucho7.github.io/blob/main/tools/experiments/%EC%8B%A4%ED%97%98%EA%B2%B0%EA%B3%BC.json#L36)
