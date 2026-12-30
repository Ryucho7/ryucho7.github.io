// 주문 번호 충돌, 매장 분리, 대기열 순서, 자리 재사용 및 중복 상태 전이를 검증한다.
const {apply,fresh,status,code}=require('../shops.js'),assert=require('node:assert/strict');
const db=fresh(),t=Date.now();
const first={type:'order',shop:0,id:code(),items:[1,1,0,0,0,0],channel:'kiosk'};
assert.equal(apply(db,first,t).created,true);
assert.equal(apply(db,first,t+1).created,false);
assert.throws(()=>apply(db,{...first,items:[0,1,0,0,0,0]}));
assert.throws(()=>apply(db,{...first,id:code(),items:[10,1,0,0,0,0]}));
assert.equal(db.orders[0].sum,7700);
assert.deepEqual([0,3100,8400,11300].map(x=>status(db.orders[0],t+x)),[0,1,2,3]);
apply(db,{...first,shop:1},t);
assert.equal(db.orders[1].sum,24000);
assert.equal(db.orders[1].number,201);
const act=(type,id,fields={})=>apply(db,{type,id,shop:1,...fields});
const a=code(),b=code(),o=code();
act('mode',code(),{auto:false});
for(const id of [a,b])act('wait',id,{people:2});
assert.throws(()=>act('call',b));act('call',a);act('seat',a,{seat:1});
act('call',b);assert.throws(()=>act('seat',b,{seat:1}));
const table={items:[1,0,0,0,1,0],channel:'table',seat:1,visit:a};
act('order',o,table);assert.throws(()=>act('leave',a));
for(let step=0;step<3;step++){
  act('advance',o,{step});assert.throws(()=>act('advance',o,{step}));
}
act('leave',a);act('seat',b,{seat:1});
assert.throws(()=>act('order',code(),table));
assert.equal(act('order',o,table).created,false);
assert.equal(db.orders.length,3);
console.log('두 매장 메뉴, 중복 방지, 자동 시간, 수동 POS, 대기열, 재착석 검증 통과');
