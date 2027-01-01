// 실행 방법: Node 24에서 node tools/blog-cases.cjs
// 실제 매장·파일·서버에 접근하지 않고 가상 사례 8편의 판단 조건을 검증한다.
'use strict';
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const db=new DatabaseSync(':memory:');
try{
  // 이관: 첫 불일치 뒤에는 다음 매장으로 범위를 확대하지 않는다.
  const waves=Array.from({length:1970},(_,i)=>({source:100,target:i===9?99:100}));
  const stop=waves.findIndex(m=>m.source!==m.target);
  assert.equal(stop,9);
  assert.equal(waves.length-stop-1,1960);

  // 내보내기: 1GiB의 여유 공간에 동시 작업 수와 로그 상한을 적용한다.
  const free=(jobs,log)=>1024-jobs*(600+20+log);
  assert.equal(free(1,480),-76);
  assert.equal(free(1,4),400);
  assert(free(2,4)<0);

  // 지연: 구간이 겹치지 않는 예시에서 한 번에 변수 하나만 바꾼다.
  const elapsed=(sql,convert)=>800+sql+convert+800;
  assert.equal(elapsed(300,2100),4000);
  assert.equal(elapsed(150,2100),3850);
  assert.equal(elapsed(300,1050),2950);

  // 세트: 오프라인 판매를 재수신해도 판매 당시 구성으로만 재고를 계산한다.
  db.exec(`CREATE TABLE sale(id TEXT PRIMARY KEY, version INTEGER NOT NULL);
           CREATE TABLE menu(version INTEGER PRIMARY KEY, bread INTEGER NOT NULL);
           INSERT INTO menu VALUES (7,0),(8,1);`);
  const record=db.prepare('INSERT INTO sale VALUES (?,?) ON CONFLICT(id) DO NOTHING');
  function receive(id,version){
    if(record.run(id,version).changes===0){
      const prior=db.prepare('SELECT version FROM sale WHERE id=?').get(id);
      if(prior.version!==version)throw Error('구성 충돌');
    }
  }
  receive('O8',8); receive('O7',7); receive('O7',7);
  assert.throws(()=>receive('O7',8),/구성 충돌/);
  assert.equal(db.prepare('SELECT sum(bread) AS qty FROM sale JOIN menu USING(version)').get().qty,1);

  // 이미지: 확인하지 않은 파일과 늦게 온 후보가 공개 참조를 덮지 못하도록 한다.
  db.exec(`CREATE TABLE product(store_id INTEGER, id INTEGER, version INTEGER, image_key TEXT,
                PRIMARY KEY(store_id,id));
           INSERT INTO product VALUES (1,1,7,'old');`);
  const swap=db.prepare(`UPDATE product SET image_key=?,version=version+1
    WHERE store_id=? AND id=? AND version=?`);
  function publish(key,verified,version){
    if(!verified)return false;
    return swap.run(key,1,1,version).changes===1;
  }
  assert.equal(publish('missing',false,7),false);
  assert.equal(publish('ready',true,7),true);
  assert.equal(publish('stale',true,7),false);
  assert.equal(db.prepare('SELECT image_key FROM product').get().image_key,'ready');

  // 복구: 첫 예시는 승인 유효·작업 없음이 이미 확인된 미전송 주문이다.
  const decide=status=>({UNSENT:'등록',MATCHED:'대조'})[status]??'보류';
  assert.deepEqual(['UNSENT','MATCHED','UNKNOWN'].map(decide),['등록','대조','보류']);

  // 배포: 200이어도 숫자가 문자열로 바뀌는 서버에서 진행을 멈춘다.
  const servers=Array.from({length:13},(_,i)=>({status:200,amount:i===1?'3500':3500}));
  const failed=servers.findIndex(s=>s.status!==200||s.amount!==3500);
  assert.equal(failed,1);
  assert.equal(servers.length-failed-1,11);

  // 조사: 서버 로그가 같아도 첫 시도에 매장 수신함이 달라질 수 있다.
  const firstAttempt=received=>({server:'PENDING',receipts:Number(received)});
  assert.equal(firstAttempt(false).server,firstAttempt(true).server);
  assert.notEqual(firstAttempt(false).receipts,firstAttempt(true).receipts);
  console.log('가상 사례 8편 검증 통과');
}finally{
  db.close();
}
