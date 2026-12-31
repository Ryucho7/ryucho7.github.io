// GitHub Pages 또는 -Internet 실행본에만 포함한다. URL에는 직원 키가 들어가지 않는다.
'use strict';
window.StreetCloud=(()=>{
  const endpoint='https://seaf4vsjb7.execute-api.ap-southeast-2.amazonaws.com/street/v1';
  const relay=location.hostname==='127.0.0.1',guest=document.body.hasAttribute('data-guest');
  const root=document.documentElement;
  const api=body=>fetch(endpoint,{method:'POST',credentials:'omit',redirect:'error',
    headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(8000)});
  if(guest){
    // QR의 조각 식별자는 GitHub의 정적 파일 요청이나 리퍼러에 포함되지 않는다.
    const match=/^#([a-f0-9]{32})\.([01])\.([a-f0-9]{48})$/.exec(location.hash);
    if(!match){
      document.body.removeAttribute('data-guest');
      document.querySelector('main').textContent='매장 화면에서 QR을 다시 찍어 주세요.';
      return;
    }
    const [,room,shop,token]=match;
    document.body.dataset.guest=shop;
    root.dataset.spring='';
    return {guest:data=>api({...data,room,shop:Number(shop),token,op:'guest'})};
  }
  const storage='street.room.v1';
  function identity(){
    let row;
    try{row=JSON.parse(localStorage.getItem(storage))}catch{}
    if(row?.until>Date.now()&&/^[a-f0-9]{64}$/.test(row.secret)&&/^[a-f0-9]{32}$/.test(row.room))return row;
    row={room:Town.code(),secret:Town.code()+Town.code(),until:Date.now()+7195000};
    try{localStorage.setItem(storage,JSON.stringify(row))}catch{}
    return row;
  }
  const owner=identity();
  let ready=false,expired=false;
  const call=(op,extra={})=>api({op,room:owner.room,secret:owner.secret,relay,...extra});
  async function read(data={}){
    // 열어 둔 탭이 계속 방을 만들거나 기존 주문 초안이 새 장부로 넘어가지 않게 한다.
    if(owner.until<=Date.now()||expired){expired=true;throw Error()}
    const res=await call(!ready?'open':relay?'sync':'state',data);
    if(res.status===410)expired=true;
    if(!res.ok)throw Error();
    const info=await res.json();
    if(info.links.length!==2||!info.links.every(s=>/^https:\/\/ryucho7\.github\.io\/cafe-3d\/guest\.html#[a-f0-9]{32}\.[01]\.[a-f0-9]{48}$/.test(s)))throw Error();
    ready=true;return info;
  }
  // Spring 연동에서는 외부에서 PC로 접속하지 않는다. 선택한 매장 메뉴의 판매 상태와 인터넷 주문 결과만 동기화한다.
  let active=[],denied=new Set(),working=false;
  const known=new Set();
  async function bridge(db,notify){
    if(working||document.hidden||!db.shops)return;
    working=true;
    try{
      const flags=db.shops.map(s=>[s.accepting,...s.menu.map(m=>m.available)].map(Number).join('')).join('');
      const replies=[];
      for(const o of active){
        const {shop,id}=o,found=db.orders.find(r=>r.shop===shop&&r.id===id&&r.channel==='qr');
        if(found&&found.items.join()===o.items.join()){
          const stage=Town.status(found,Date.now()+db.offset);
          if(stage!==o.stage)replies.push({shop,id,stage,sum:found.sum,number:found.number});
        }else if(denied.has(shop+id))replies.push({shop,id,denied:true});
      }
      const info=await read({flags,replies});
      active=info.active;
      notify(info.links);
      for(const o of active){
        if(o.number||known.has(o.shop+o.id))continue;
        if(![0,1].includes(o.shop)||!/^[a-f0-9]{32}$/.test(o.id)||!Array.isArray(o.items))continue;
        // 요청 키와 수량을 고정한다. 응답이 유실돼도 같은 화면에서는 재전송하지 않고 POS를 다시 조회한다.
        known.add(o.shop+o.id);
        const res=await fetch('/street/v1/event',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({type:'order',channel:'qr',id:o.id,shop:o.shop,items:o.items}),signal:AbortSignal.timeout(8000)});
        if([400,409].includes(res.status))denied.add(o.shop+o.id);
      }
    }catch{notify(null)}finally{working=false}
  }
  // 모의 입고 기록은 이 장부가 열린 브라우저 안에만 둔다. 장부 식별자를 실습창에 넘기지 않는다.
  const supplyKey='industry-v1.'+owner.room;
  // 생산 이력은 입고 차수별로 보관한다. 입고 장부의 기존 숫자 배열 형식은 유지한다.
  const workKey='factory-v1.'+owner.room;
  function production(){
    try{
      const rows=JSON.parse(localStorage.getItem(workKey)||'{}');
      if(!rows||Array.isArray(rows)||typeof rows!=='object')return null;
      if(!Object.values(rows).every(r=>Array.isArray(r?.job?.events)&&Array.isArray(r.job.loads)&&
        r.job.loads.length===2&&r.job.loads.every(Number.isSafeInteger)&&Number.isSafeInteger(r.won)))return null;
      return rows;
    }catch{return null}
  }
  async function advance(record,current){
    if(!navigator.locks||expired)return false;
    return navigator.locks.request(supplyKey,()=>{
      const receipts=journal(),table=production(),job=record?.job;
      if(!table||!receipts||!current()||expired||!job||!Array.isArray(job.events)||
        job.batch!==receipts.length+1||job.batch>40||!Array.isArray(job.loads)||job.loads.length!==2||
        !job.loads.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=34000)||![0,1].includes(job.line))return false;
      const previous=table[job.batch]?.job;
      if(job.events.length!==(previous?.events.length||0)+1||job.events.length>80)return false;
      if(previous&&(previous.line!==job.line||previous.hour!==job.hour||
        JSON.stringify(previous.loads)!==JSON.stringify(job.loads)||
        JSON.stringify(previous.events)!==JSON.stringify(job.events.slice(0,-1))))return false;
      if(!previous&&job.events[0]!=='start')return false;
      table[job.batch]=record;
      localStorage.setItem(workKey,JSON.stringify(table));return true;
    });
  }
  function journal(){
    try{
      const rows=JSON.parse(localStorage.getItem(supplyKey)||'[]');
      return Array.isArray(rows)&&rows.length<=40&&rows.every(validReceipt)?rows:null;
    }catch{return null}
  }
  function validReceipt(row){
    return Array.isArray(row)&&row.length===6&&row.every((n,i)=>Number.isSafeInteger(n)&&n>=0&&n<=[999999,999999,900000,34000,34000,1][i])
      &&row[2]>=700000&&row[3]+row[4]>0;
  }
  async function receive(row,previous,current){
    if(!validReceipt(row)||!navigator.locks||expired)return false;
    // 두 창이 같은 배치를 확인해도 원장 직전 버전이 일치하는 한 창만 기록한다.
    return navigator.locks.request(supplyKey,()=>{
      const data=journal();
      if(!data||data.length>=40||JSON.stringify(data)!==previous||expired||!current())return false;
      const active=production()?.[data.length+1];
      if(active&&(active.phase!=='ready'||row[5]!==0||active.job.loads.some((q,i)=>q!==row[i+3])))return false;
      localStorage.setItem(supplyKey,JSON.stringify([...data,row]));
      return true;
    });
  }
  // 스마트시티 기록은 체험 장부별로 격리하고 기존 입고 키와 분리한다.
  const cityKey='festival.v1.'+owner.room;
  function festival(){
    try{
      const data=JSON.parse(localStorage.getItem(cityKey)||'{"events":[],"summary":null}');
      if(!Array.isArray(data.events)||data.events.length>240)return null;
      return data;
    }catch{return null}
  }
  async function appendCity(next,current){
    if(!navigator.locks||expired)return false;
    return navigator.locks.request(cityKey,()=>{
      const old=festival();
      if(!old||!current()||expired||old.events.length>=240)return false;
      if(!Array.isArray(next?.events)||next.events.length!==old.events.length+1||
         JSON.stringify(old.events)!==JSON.stringify(next.events.slice(0,-1)))return false;
      const s=next.summary;
      if(!s||!['show','exit','calm'].includes(s.phase)||
         ![s.free,s.kwh,s.won,s.people,s.admitted,s.bus,s.peak].every(n=>Number.isSafeInteger(n)&&n>=0))return false;
      localStorage.setItem(cityKey,JSON.stringify(next));return true;
    });
  }
  // 결제 원장은 브라우저별 기존 방과 함께 만료한다. 기존 매장과 도시 저장 형식은 바꾸지 않는다.
  const financeKey='finance.v1.'+owner.room;
  function finance(){
    try{
      const data=JSON.parse(localStorage.getItem(financeKey)??'[]');
      return Array.isArray(data)&&data.length<=1600&&data.every(r=>Array.isArray(r)&&r.length===3&&
        typeof r[0]==='string'&&/^[a-z]{1,12}$/.test(r[0])&&r.slice(1).every(n=>Number.isSafeInteger(n)&&n>=0))?data:null;
    }catch{return null}
  }
  async function appendFinance(before,after,current){
    if(!navigator.locks||!Array.isArray(after)||after.length<=before.length||after.length>1600)return false;
    return navigator.locks.request(financeKey,()=>{
      if(expired||owner.until<=Date.now()||!current())return false;
      const prefix=JSON.stringify(before);
      if(JSON.stringify(finance())!==prefix||JSON.stringify(after.slice(0,before.length))!==prefix)return false;
      localStorage.setItem(financeKey,JSON.stringify(after));return true;
    });
  }
  // 마트의 주차 혜택과 이력은 같은 키로 기록해 부분 저장을 막는다.
  const cartKey='retail.v1.'+owner.room;
  function retail(){
    try{
      const data=JSON.parse(localStorage.getItem(cartKey)??'{"log":[],"parking":0}');
      return Array.isArray(data.log)&&data.log.length<=300&&[0,30,60].includes(data.parking)?data:null;
    }catch{return null}
  }
  async function appendRetail(before,after,current){
    if(!navigator.locks||!Array.isArray(after?.log)||after.log.length!==before.log.length+1||after.log.length>300)return false;
    return navigator.locks.request(financeKey,()=>{
      if(expired||owner.until<=Date.now()||!current()||JSON.stringify(before)!==JSON.stringify(retail()))return false;
      if(JSON.stringify(before.log)!==JSON.stringify(after.log.slice(0,-1))||![0,30,60].includes(after.parking))return false;
      const supply={version:after.log.length,rack:after.items.reduce((n,r)=>n+r.rack,0),
        jobs:after.items.filter(r=>r.pending).map(r=>({sku:r.id,no:r.pending.no,option:r.option,qty:r.pending.qty,ready:!!r.pending.ready}))};
      localStorage.setItem(cartKey,JSON.stringify({log:after.log,parking:after.parking,supply}));return true;
    });
  }
  async function ticketOrdinal(code){
    // 하나의 방을 공유한 탭이 동시에 열려도 같은 예매에는 같은 익명 순번을 쓴다.
    const key=financeKey+'.aliases';
    return navigator.locks.request(key,()=>{
      if(expired||owner.until<=Date.now())throw Error();
      const items=JSON.parse(localStorage.getItem(key)??'[]');
      if(!Array.isArray(items))throw Error();
      const index=items.indexOf(code);
      if(index>=0)return index+1;
      if(items.length>=500)throw Error();
      items.push(code);localStorage.setItem(key,JSON.stringify(items));return items.length;
    });
  }
  return {relay,read,bridge,ticketOrdinal,retail,appendRetail,finance,appendFinance,festival,appendCity,journal,receive,production,advance,get expired(){return expired},event:event=>call('event',{event}),
    trace:(shop,id)=>call('trace',{shop,id}),statement:()=>call('statement')};
})();
