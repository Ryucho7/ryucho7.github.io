// 테스트용 임시 DB와 포트를 새로 만들어 QR 주문과 관리자 경계, 재기동 후 중복 방지를 확인한다.
const {fork}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const {once}=require('node:events'),assert=require('node:assert/strict'),{code}=require('../shops.js');
const base=process.env.CAFE_CHECKS||'D:/UnionPOS-Data/JUNE_PROJECT/checks/cafe3d';
fs.mkdirSync(base,{recursive:true});
const dir=fs.mkdtempSync(path.join(base,'street-'));
const port=42100+Math.floor(Math.random()*12000),origin='http://127.0.0.1:'+port;
let child;
async function launch(){
  child=fork(path.resolve(__dirname,'../street.cjs'),[],{silent:true,windowsHide:true,
    env:{...process.env,CAFE_PORT:String(port),CAFE_GUEST_IP:'',CAFE_DATA:dir}});
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('테스트 서버 시작 실패')})]);
}
async function stop(){
  if(child&&child.exitCode===null&&!child.killed){
    const exited=once(child,'exit');child.kill();await exited;
  }
}
const post=(url,data,source=origin)=>fetch(url,{method:'POST',headers:{Origin:source,'Content-Type':'application/json'},body:JSON.stringify(data)});
const get=async()=>await (await fetch(origin+'/street/v1/state')).json();
const event=origin+'/street/v1/event';
(async()=>{
  await launch();
  const state=await get(),id=code(),order={type:'order',items:[1,1,0,0,0,0],id,shop:1,channel:'pos'};
  const qr=state.links[0];
  assert.equal((await post(event,order,'https://invalid.example')).status,403);
  const results=await Promise.all(Array.from({length:5},async()=>await (await post(qr,order)).json()));
  assert.equal(results.every(r=>r.number===101&&r.sum===7700&&!r.db),true);
  assert.equal((await post(qr,{...order,items:[0,2,0,0,0,0]})).status,409);
  assert.equal((await post(state.links[1],{type:'status',id})).status,404);
  const check=(await get()).db;
  assert.equal(check.orders.length,1);assert.equal(check.orders[0].channel,'qr');
  assert.equal(check.orders[0].shop,0);
  await stop();await launch();
  const restart=await get();
  assert.equal(restart.db.orders.length,1);
  assert.equal((await post(qr,order)).status,403);
  assert.equal((await (await post(restart.links[0],order)).json()).number,101);
  assert.equal((await get()).db.orders.length,1);
  console.log('QR 동시 전송 5회, 매장·채널 고정, 다른 출처 거부, 재기동 후 중복 방지 통과');
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(stop);
