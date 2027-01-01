# 매출 데이터를 실시간으로 옮기면서 한 건도 빠뜨리지 않으려면?

오전 매출을 복사하는 동안 오후 첫 주문이 들어왔다. 복사가 끝난 시각부터 변경 기록을 읽으면 그 주문은 어디에 들어갈까? 이미 읽은 테이블에 추가됐다면 사본에도, 이후 변경 목록에도 없을 수 있다.

## 복사 시각 대신 변경 위치를 기록한다

변경 데이터 캡처(CDC)는 원본의 변경 기록을 읽는다. 일관된 스냅샷과 그 스냅샷에 대응하는 변경 위치를 함께 확보해야 한다. 예시에서는 위치 40까지 반영된 사본을 만들고 41부터 재생한다. 실제 위치 표현과 스냅샷 경계는 사용하는 DB와 커넥터의 계약을 확인한다.

|위치|발생한 사건|기대 누계|
|---|---|---:|
|40|기초 사본|10,000원|
|41|주문 A 승인|13,000원|
|42|주문 B 승인|18,000원|
|43|주문 A 전액 환불|15,000원|

## 42번을 반영한 직후 전원을 끈다면

대상에 5,000원을 더한 뒤 읽은 위치를 적기 전에 멈추면 42가 다시 들어온다. 덧셈만 반복하면 최종 금액은 20,000원이다. 반대로 위치부터 저장하면 재시작 뒤 42를 건너뛰어 10,000원이 된다.

대상 DB가 허용하면 사건 식별자 기록과 금액 변경을 같은 트랜잭션에 둔다. 성공한 뒤에만 읽은 위치를 전진시킨다. 같은 사건이 와도 금액은 한 번만 바뀐다. A의 승인과 환불은 주문 번호가 같아도 서로 다른 사건이다.

## 따라잡았다는 증거

읽기 지연이 0이어도 과거 누락은 남을 수 있다. 동일한 경계에서 원본과 사본의 승인 수, 환불 수, 순액을 비교하고 차이가 난 매장의 사건 목록을 좁힌다. 변경 로그 보관 기간을 넘겨 빈 구간이 생겼다면 마지막 위치만 갱신하지 말고 새 기준 사본을 확보해야 한다.

## 42번을 두 번 읽게 만든 파일 DB 실험

파일을 열어 41번과 42번을 각각 커밋한 뒤 닫았다. 다시 열 때 읽기 위치가 41에 머문 상황을 입력으로 만들어 42번과 43번을 전달했다. 아래 코드의 `guard`가 꺼진 경로는 같은 사건이어도 더하고, 켜진 경로는 새 사건을 기록한 경우에만 더한다.

[reproduce.py 원문 179~186행](https://github.com/Ryucho7/ryucho7.github.io/blob/main/tools/experiments/reproduce.py#L179-L186)

```python
def apply(events):
    with closing(sqlite3.connect(file)) as db:
        for seq, amount in events:
            with db:
                added = db.execute("INSERT OR IGNORE INTO seen VALUES(?)",(seq,)).rowcount
                if not guard or added:
                    db.execute("UPDATE sales SET net=net+?",(amount,))
        return db.execute("SELECT net FROM sales").fetchone()[0]
```

|대상 상태|무조건 가산|기록한 사건은 제외|
|---|---:|---:|
|첫 연결 종료|18,000원|18,000원|
|재연결 후 42·43번 처리|20,000원|15,000원|

하나의 변경 흐름을 가정해 번호만 키로 썼다. 여러 파티션의 위치 42를 같은 사건으로 처리하면 정상 거래를 버릴 수 있다. 소스와 파티션 또는 전역 사건 ID를 키에 포함해야 한다.

## 금액이 다를 때 조회 전환도 막히는가

June City의 `test_migrate`도 별도로 실행했다. 사본을 만든 직후 원본에 변경을 넣고 바로 V2로 바꾸자 거절됐다. 동기화한 후 같은 전환은 성공했고 다른 사용자는 계속 V1이었다. 다음 코드가 변경 잔량과 키별 금액을 함께 대조한다.

[citylab.py 원문 110~117행](https://github.com/Ryucho7/orderflow/blob/49d48051e3c4caad05e73690a660109115e0bafa/street/SharedFlow/citylab.py#L110-L117)

```python
elif step=='sync':
    require(d['dst'],'스냅숏이 필요합니다.')
    for k,v in d['log'][d['cursor']:]:
        d['dst'][k]=dict(won=v,unit='KRW')
    d['cursor']=len(d['log'])
elif step in ('switch','rollback'):
    require(d['src'] and d['lag']==0 and d['src']=={k:r['won'] for k,r in d['dst'].items()},'변경분을 반영하고 금액을 대조하세요.')
    d['active']='v2' if step=='switch' else 'v1'
```

## 직접 재현하기

Python 3 표준 라이브러리만 사용한다. [재현 스크립트](https://github.com/Ryucho7/ryucho7.github.io/blob/main/tools/experiments/reproduce.py)를 내려받아 저장한 폴더에서 실행한다.

```powershell
python reproduce.py 22
```

[June City 테스트](https://github.com/Ryucho7/orderflow/blob/49d48051e3c4caad05e73690a660109115e0bafa/street/SharedFlow/test_city.py#L83-L91)는 OrderFlow의 `street/SharedFlow`에서 실행한다. 메모리 테이블 대역을 사용한다.

```powershell
python -m pip install boto3 PyJWT
python -m unittest test_city.CityTest.test_migrate -v
```

첫 실험은 파일 재연결, 두 번째는 전환 조건을 검증한다. 실제 로그 커넥터를 죽이거나 DB 장애 복구 시간을 측정한 시험은 아니다.

[전체 실험 기록에서 22편 결과 확인](https://github.com/Ryucho7/ryucho7.github.io/blob/main/tools/experiments/%EC%8B%A4%ED%97%98%EA%B2%B0%EA%B3%BC.json#L346)
