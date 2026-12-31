// 공개판과 같은 주문 객체로 메뉴 12개, 재조회, 전달 시점과 재고 부족을 검증한다.
'use strict';
const assert=require('node:assert/strict'),town=require('../shops.js'),{shopReport}=require('../street.js');
const db=town.fresh(),start=Date.now();
for(const shop of [0,1]){
  const order={type:'order',channel:'kiosk',shop,id:'a'.repeat(32),items:[1,1,1,1,1,1]};
  town.apply(db,order,start);
  assert.equal(town.apply(db,order,start).created,false);
}
const first=shopReport(town,db.orders,start);
assert.equal(first.amount,db.orders.reduce((sum,r)=>sum+r.sum,0));
assert.equal(first.delivered,0);
assert.deepEqual(first.shops.map(s=>Object.values(s.stock).map(r=>r.used)),[[36,540,10,45,1,1],[200,120,60,120,200,2,120,60,1]]);
assert.equal(first.shops[0].stock['딸기 케이크'].left,15);
assert.equal(first.shops[1].stock['딸기 케이크'].left,11);
assert.deepEqual(shopReport(town,[...db.orders,...db.orders],start),first);
const last=shopReport(town,db.orders,start+11300);
assert.equal(last.amount,last.delivered);assert.equal(last.completed,2);
assert.equal(last.shops[0].stock.우유.left,3060);
const [a]=db.orders;
assert.equal(shopReport(town,[{...a,sum:500}],start).amount,500);
assert.throws(()=>shopReport(town,[a,{...a,sum:500}],start));
assert.throws(()=>shopReport(town,[{...a,items:[1]}],start));
town.apply(db,{type:'wait',shop:1,id:'b'.repeat(32),people:2},start);
town.apply(db,{type:'cancel',shop:1,id:'b'.repeat(32)},start);
assert.deepEqual(shopReport(town,db.orders,start),first);
for(let i=0;i<2;i++)town.apply(db,{type:'order',shop:1,channel:'pos',id:town.code(),items:[0,0,0,0,0,10]},start+i+1);
const deficit=shopReport(town,db.orders,start+2);
assert.equal(deficit.shops[1].stock['딸기 케이크'].left,-9);
assert.equal(deficit.shops[0].stock['딸기 케이크'].left,15);
assert.equal(deficit.receipts[0].number,203);
console.log('12개 메뉴, 영수증 금액, 매장별 분리, 중복, 대기 취소, 전달 시점, 재고 부족 통과');
