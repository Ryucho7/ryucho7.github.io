"""블로그 18~32편의 격리 실험. 외부 매장·결제·운영 주소는 입력받지 않는다."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager, closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from statistics import median
from tempfile import TemporaryDirectory
from threading import Thread, Barrier
from time import perf_counter_ns, sleep
import hashlib
import http.client
import json
import os
import secrets
import sqlite3
import subprocess
import sys
import zipfile


def case18(root):
    """응답을 잃은 뒤 같은 예약을 다시 해제한다. 예약과 수량은 함께 커밋한다."""
    file = root / "stock.db"
    with closing(sqlite3.connect(file)) as db:
        db.executescript("""
          CREATE TABLE reservation(id TEXT PRIMARY KEY, state TEXT, qty INTEGER);
          INSERT INTO reservation VALUES ('R7','HELD',1);
          CREATE TABLE stock(available INTEGER);
          INSERT INTO stock VALUES (0);
        """)
    def release():
        with closing(sqlite3.connect(file)) as db, db:
            row = db.execute("""UPDATE reservation SET state='RELEASED'
                WHERE id='R7' AND state='HELD' RETURNING qty""").fetchone()
            if row:
                db.execute("UPDATE stock SET available=available+?", row)
            return int(bool(row)), db.execute("SELECT available FROM stock").fetchone()[0]
    # 첫 호출의 커밋 결과는 계측에만 쓰고 두 번째 호출로 넘기지 않는다.
    result = [release(), release()]
    assert result == [(1, 1), (0, 1)]
    return result


def case19(root):
    """새 로컬 PostgreSQL의 서로 다른 연결 두 개에서 같은 잔액을 읽고 동시에 진행한다."""
    from pg8000.native import Connection
    def docker(*args):
        return subprocess.check_output(["docker", *args], text=True, timeout=90).strip()
    host = docker("context", "inspect", "--format", "{{.Endpoints.docker.Host}}")
    if os.getenv("DOCKER_HOST") or not host.startswith(("npipe://", "unix://")):
        raise RuntimeError("로컬 Docker에서만 실행하세요")
    os.environ["POSTGRES_PASSWORD"] = secrets.token_hex(24)
    cid = docker("run", "-d", "--pull=never", "-e", "POSTGRES_PASSWORD",
                 "-p", "127.0.0.1::5432", "postgres:17-alpine")
    try:
        port = int(docker("port", cid, "5432/tcp").split(":")[-1])
        def connect():
            return Connection("postgres", host="127.0.0.1", port=port, timeout=10,
                              password=os.environ["POSTGRES_PASSWORD"])
        for _ in range(80):
            ready = subprocess.run(["docker","exec",cid,"pg_isready","-h","127.0.0.1","-U","postgres"],
                                   stdout=subprocess.DEVNULL, timeout=5)
            if ready.returncode == 0:
                break
            sleep(.15)
        else:
            raise RuntimeError("실험 DB 기동 실패")
        with closing(connect()) as db:
            db.run("CREATE TABLE wallet(id int primary key, balance int)")
            db.run("CREATE TABLE ledger(tx int primary key, amount int)")
        results = []
        for guarded in (False, True):
            with closing(connect()) as db:
                db.run("TRUNCATE wallet, ledger")
                db.run("INSERT INTO wallet VALUES (1,10000)")
            gate = Barrier(2, timeout=10)
            def pay(tx):
                with closing(connect()) as conn:
                    conn.run("BEGIN ISOLATION LEVEL READ COMMITTED")
                    old = conn.run("SELECT balance FROM wallet WHERE id=1")[0][0]
                    gate.wait()
                    if guarded:
                        changed = conn.run("""UPDATE wallet SET balance=balance-8000
                            WHERE id=1 AND balance>=8000 RETURNING balance""")
                    else:
                        changed = conn.run("UPDATE wallet SET balance=:v WHERE id=1 RETURNING balance", v=old-8000)
                    if changed:
                        conn.run("INSERT INTO ledger VALUES (:tx,8000)", tx=tx)
                    conn.run("COMMIT")
            with ThreadPoolExecutor(2) as pool:
                list(pool.map(pay, (1, 2)))
            with closing(connect()) as db:
                n, total, left = db.run("SELECT count(*),sum(amount),(SELECT balance FROM wallet) FROM ledger")[0]
                results.append([n, total, left, total+left-10000])
        assert results == [[2,16000,2000,8000],[1,8000,2000,0]]
        return results
    finally:
        docker("rm", "-f", "-v", cid)


@contextmanager
def local_server(route):
    """루프백 임의 포트만 열고 응답 유실은 서버가 본문을 쓰기 전에 연결을 닫아 만든다."""
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass
        def do_GET(self):
            self.reply()
        def do_POST(self):
            self.reply()
        def reply(self):
            result = route(self.path)
            if result is None:
                self.close_connection = True
                return
            body = json.dumps(result).encode()
            self.send_response(200)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        def call(path, method="GET"):
            with closing(http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=4)) as client:
                client.request(method, path)
                reply = client.getresponse()
                return reply.status, json.loads(reply.read())
        try:
            yield call
        finally:
            server.shutdown()
            thread.join()


def case20(root):
    """상태 확인과 주문 조회가 모두 HTTP 200이어도 접수 증거가 다른 상황을 만든다."""
    def route(path):
        if path == "/health":
            return {"ok": True}
        i = int(path.split("/")[-1])
        return {"order": i, "ack_after_s": 8 if i < 8 else None}
    with local_server(route) as call:
        health = sum(call("/health") == (200, {"ok": True}) for _ in range(100))
        responses = [call(f"/orders/{i}") for i in range(10)]
        timely = {r["order"] for status,r in responses if status == 200
                  and r["ack_after_s"] is not None and r["ack_after_s"] <= 30}
    result = [health, sum(s == 200 for s,_ in responses), len(timely)]
    assert result == [100,10,8]
    return result


def case21(root):
    """같은 프로세스의 단조 시계로 두 병렬 구간을 기록하고 겹친 길이를 뺀다."""
    def pair():
        gate = Barrier(2, timeout=5)
        def span(delay):
            gate.wait()
            start = perf_counter_ns()
            sleep(delay)
            return start, perf_counter_ns()
        with ThreadPoolExecutor(2) as pool:
            (a,b),(c,d) = pool.map(span, (.080,.040))
        total = b-a+d-c
        overlap = max(0,min(b,d)-max(a,c))
        union = total-overlap
        assert 0 < overlap and union == max(b,d)-min(a,c)
        return [round(n/1e6,3) for n in (total, overlap, union)]
    return [pair() for _ in range(5)]


def case22(root):
    """대상 커밋과 체크포인트 사이에서 연결을 닫고 같은 파일을 다시 연다."""
    totals = []
    for guard in (False,True):
        file = root / f"copy-{guard}.db"
        with closing(sqlite3.connect(file)) as db:
            db.executescript("CREATE TABLE seen(id INTEGER PRIMARY KEY); CREATE TABLE sales(net INTEGER); INSERT INTO sales VALUES(10000);")
        def apply(events):
            with closing(sqlite3.connect(file)) as db:
                for seq, amount in events:
                    with db:
                        added = db.execute("INSERT OR IGNORE INTO seen VALUES(?)",(seq,)).rowcount
                        if not guard or added:
                            db.execute("UPDATE sales SET net=net+?",(amount,))
                return db.execute("SELECT net FROM sales").fetchone()[0]
        assert apply([(41,3000),(42,5000)]) == 18000
        totals.append(apply([(42,5000),(43,-3000)]))
    assert totals == [20000,15000]
    return totals


def case24(root):
    """하나의 DB 안에 가상 매장별 대조 값을 둔다. 물리 DB 복제나 라우팅 변경은 하지 않는다."""
    with closing(sqlite3.connect(":memory:")) as db:
        db.execute("CREATE TABLE stores(id INTEGER PRIMARY KEY, src INT, dst INT, gen INT DEFAULT 7)")
        db.executemany("INSERT INTO stores(id,src,dst) VALUES(?,100,?)",
                       ((n,99 if n==10 else 100) for n in range(1,1971)))
        def switch(n):
            return db.execute("UPDATE stores SET gen=8 WHERE id=? AND gen=7 AND src=dst",(n,)).rowcount
        stop = next(n for n in range(1,1971) if switch(n)==0)
        done = db.execute("SELECT count(*) FROM stores WHERE gen=8").fetchone()[0]
        assert (done,stop,switch(1)) == (9,10,0)
        db.execute("UPDATE stores SET dst=src WHERE id=10")
        resumed = switch(10)
        assert resumed == 1 and switch(10)==0
        return dict(done=done, stop=stop, waiting=1970-stop, resumed=resumed)


def case25(root):
    """동일 셀을 두 번 내보내고 임시 XML 크기와 예외 로그 바이트를 별도로 계측한다."""
    import xlsxwriter
    rows = 20000
    report = []
    for grouped in (False,True):
        path = root / str(grouped)
        path.mkdir()
        file, log = path / "table.xlsx", path / "error.txt"
        options = {"constant_memory": True, "tmpdir": str(path)}
        with xlsxwriter.Workbook(str(file), options) as book, log.open("wb") as out:
            sheet = book.add_worksheet()
            for i in range(rows):
                sheet.write_row(i,0,[i,"COFFEE",3500,i%5+1])
                if not grouped or i==0:
                    out.write(b"ITEM_FORMAT_ERROR: invalid optional field, column=5\n")
            if grouped:
                out.write(f"count={rows}\n".encode())
            out.flush()
            temp = sum(p.stat().st_size for p in path.iterdir() if p!=log)
        with zipfile.ZipFile(file) as z:
            data = z.read("xl/worksheets/sheet1.xml")
            assert data.count(b"<row ")==rows
            if grouped:
                assert data==baseline
            else:
                baseline=data
        report.append([temp, file.stat().st_size, log.stat().st_size])
        assert not [p for p in path.iterdir() if p not in (file,log)]
    assert report[1][2] < report[0][2]
    return report


def case26(root):
    """같은 주문 열과 정렬 순서를 반환하는 두 SQL의 조회와 JSON 변환을 분리해 잰다."""
    with closing(sqlite3.connect(":memory:")) as db:
        db.execute("CREATE TABLE sale(id INTEGER PRIMARY KEY,store INT,day INT,won INT)")
        db.executemany("INSERT INTO sale VALUES(?,?,?,?)",
                       ((n,n%10,n%31,3500*(1+n%5)) for n in range(100000)))
        db.execute("CREATE INDEX sale_idx ON sale(store,day,id)")
        def once(index):
            src = "INDEXED BY sale_idx" if index else "NOT INDEXED"
            t0 = perf_counter_ns()
            rows = db.execute(f"""SELECT id,day,won FROM sale {src}
                WHERE store=3 AND day BETWEEN 0 AND 30 ORDER BY day,id""").fetchall()
            t1 = perf_counter_ns()
            payload=json.dumps([dict(id=i,day=d,won=w) for i,d,w in rows], separators=(",",":")).encode()
            t2 = perf_counter_ns()
            assert len(rows)==10000
            return hashlib.sha256(payload).digest(), [(t1-t0)/1e6,(t2-t1)/1e6,(t2-t0)/1e6]
        baseline = once(False)[0]
        assert once(True)[0]==baseline
        runs = [[],[]]
        for turn in range(10):
            for method in (turn%2,1-turn%2):
                digest, values = once(method)
                assert digest==baseline
                runs[method].append(values)
        return [[round(median(samples),3) for samples in zip(*series)] for series in runs]


def case27(root):
    """판매 키 중복과 구성 충돌을 서로 다르게 처리하고 재고 변화를 확인한다."""
    with closing(sqlite3.connect(":memory:")) as db:
        db.executescript("""
          CREATE TABLE seen(id TEXT PRIMARY KEY, revision INT);
          CREATE TABLE recipe(revision INTEGER PRIMARY KEY,bread INT);
          INSERT INTO recipe VALUES (7,0),(8,1);
          CREATE TABLE stock(left_qty INT);
          INSERT INTO stock VALUES (10);
        """)
        def sell(key,revision):
            with db:
                old = db.execute("SELECT revision FROM seen WHERE id=?",(key,)).fetchone()
                if old:
                    return "replay" if old[0]==revision else "conflict"
                n, = db.execute("SELECT bread FROM recipe WHERE revision=?",(revision,)).fetchone()
                db.execute("INSERT INTO seen VALUES (?,?)",(key,revision))
                db.execute("UPDATE stock SET left_qty=left_qty-?",(n,))
                return "applied"
        states = [sell(*row) for row in [("O8",8),("O7",7),("O7",7),("O7",8)]]
        left, = db.execute("SELECT left_qty FROM stock").fetchone()
        assert states==["applied","applied","replay","conflict"] and left==9
        return [states,left]


def case28(root):
    """임시 폴더에 실제 SVG 후보를 쓰고 확인값과 편집 버전이 모두 맞아야 공개한다."""
    with closing(sqlite3.connect(":memory:")) as db:
        db.execute("CREATE TABLE product(store INT,id INT,rev INT,photo TEXT)")
        db.execute("INSERT INTO product VALUES(1,1,7,'old.svg')")
        def svg(width):
            return f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="1"/>'.encode()
        (root/"old.svg").write_bytes(svg(1))
        def swap(name,expected):
            file=root/name
            if not file.exists() or hashlib.sha256(file.read_bytes()).digest()!=expected:
                return "invalid"
            with db:
                changed=db.execute("""UPDATE product SET photo=?,rev=rev+1
                    WHERE store=1 AND id=1 AND rev=7""",(name,)).rowcount
            return "published" if changed else "stale"
        history=[]
        for name,actual,expected in [("cut.svg",b"<svg",svg(2)),("ok.svg",svg(3),svg(3)),("late.svg",svg(4),svg(4))]:
            (root/name).write_bytes(actual)
            status=swap(name,hashlib.sha256(expected).digest())
            rev,photo=db.execute("SELECT rev,photo FROM product").fetchone()
            assert (root/photo).is_file()
            history.append((status,rev,photo))
        assert history==[("invalid",7,"old.svg"),("published",8,"ok.svg"),("stale",8,"ok.svg")]
        return history


def case29(root):
    """보류 화면이 열려 있는 동안 늦은 ACK가 먼저 저장되는 순서를 두 연결로 만든다."""
    file=root/"queue.db"
    with closing(sqlite3.connect(file)) as operator, closing(sqlite3.connect(file)) as worker:
        operator.executescript("""CREATE TABLE queue(id INTEGER PRIMARY KEY,attempt INT,state TEXT);
            INSERT INTO queue VALUES(7,5,'REVIEW');""")
        attempt,state=operator.execute("SELECT attempt,state FROM queue WHERE id=7").fetchone()
        with worker:
            worker.execute("UPDATE queue SET state='ACKED' WHERE id=7 AND attempt=5")
        with operator:
            changed=operator.execute("""UPDATE queue SET state='PENDING'
                WHERE id=7 AND attempt=? AND state=?""",(attempt,state)).rowcount
        final=operator.execute("SELECT state FROM queue").fetchone()[0]
        assert (changed,final)==(0,"ACKED")
        return [state,changed,final]


def case30(root):
    """로컬 HTTP 하나로 13개 후보 응답을 구분한다. 두 번째에만 JSON 타입 오류를 넣는다."""
    def route(path):
        i=int(path.split("/")[-1])
        return {"amount":"3500" if i==2 else 3500}
    with local_server(route) as call:
        codes = [call(f"/version/{i}")[0] for i in range(1,14)]
        for i in range(1,14):
            status,obj=call(f"/version/{i}")
            if status!=200 or type(obj.get("amount")) is not int or obj["amount"]!=3500:
                break
        assert codes==[200]*13 and i==2
        return dict(status_ok=len(codes), stop=i, held=13-i)


def case31(root):
    """같은 조건에서 접수 전과 접수 후 연결을 닫고 같은 키로 다시 요청한다."""
    results=[]
    for after in (False,True):
        receipts=set()
        def route(path):
            if path=="/first":
                if after:
                    receipts.add("O7")
                return None
            receipts.add("O7")
            return {"ack":True}
        with local_server(route) as call:
            try:
                call("/first","POST")
            except http.client.RemoteDisconnected:
                first=len(receipts)
            else:
                raise AssertionError("응답 유실을 재현하지 못했습니다")
            reply=call("/retry","POST")
            assert reply==(200,{"ack":True})
            results.append([first,len(receipts)])
    assert results==[[0,1],[1,1]]
    return results


def case32(root):
    """합성 Docker 설정에서 중지된 버전을 빠뜨릴 때의 오판을 재현한다."""
    marker=secrets.token_hex(32)
    path="SPRING_CONFIG_ADDITIONAL_LOCATION=file:/run/flow.properties"
    current={"Running":True,"Env":[path]}
    old={"Running":False,"Env":["DB_PASSWORD="+marker]}
    def matches(rows):
        return sum(marker in json.dumps(row) for row in rows)
    rows=[current,old]
    result=[matches(r for r in rows if r["Running"]),matches(rows)]
    old["Env"]=[path]
    result.append(matches(rows))
    assert result==[0,1,0]
    return result


if __name__=="__main__":
    if not __debug__:
        raise RuntimeError("검증을 위해 최적화 옵션 없이 실행하세요")
    cases={int(name[4:]):fn for name,fn in globals().items() if name.startswith("case") and callable(fn)}
    # 각 실험이 생성한 임시 파일만 종료 시 정리한다.
    for number in (list(map(int,sys.argv[1:])) or sorted(cases)):
        with TemporaryDirectory(prefix="blog-lab-") as directory:
            print(json.dumps({str(number):cases[number](Path(directory))},ensure_ascii=False),flush=True)
