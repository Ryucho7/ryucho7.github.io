// 기존 운영실과 동일한 브라우저의 가상 금융 원장만 조정한다. 원본 서비스에는 조회만 한다.
'use strict';
window.createFinanceDesk=function({cloud,frame,origin,open,visible,source,scene}){
  const endpoint='https://d38zjpgny4.execute-api.ap-southeast-2.amazonaws.com/finance/v1';
  const status=document.getElementById('financeStatus');
  const format=n=>n.toLocaleString('ko-KR')+'원';
  let snapshot=null,stamp='',busy=false,warning='',next=0,rev=0;
  let tickets=[],reading=false,again=0,booking='',lastVisit=null;
  function show(){
    const b=snapshot?.balance,s=snapshot?.settlement;
    const text=warning||(b?'지갑 '+format(b.wallet)+' · 가맹점 지급 예정 '+format(s.net)+' · 누적 순지급 '+format(s.paid)+' · 수수료 '+format(s.totalFee)+' · 대사 차이 '+format(s.difference):'금융 장부 확인 중');
    if(status.textContent!==text)status.textContent=text;
    if(open())frame.contentWindow.postMessage({type:'finance-state',model:snapshot,busy,warning,booking,rev},origin);
  }
  // 키는 기존 TicketFlow에만 보낸다. 금융 계산에는 예매 번호 대신 이 장부의 일련번호만 쓴다.
  async function readTickets(){
    if(reading||Date.now()<again||!open())return;
    reading=true;again=Date.now()+15000;
    try{
      const visit=sessionStorage.getItem('ticketflow.visit.v1');
      if(visit!==lastVisit){tickets=[];lastVisit=visit}
      if(!visit||!/^[a-f0-9]{64}$/.test(visit)){booking='같은 탭에서 모의 예매를 열면 연결됩니다.';return}
      const res=await fetch('https://qufdg3s0ej.execute-api.ap-southeast-2.amazonaws.com/api/mine',{
        headers:{'X-Visit':visit},credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)});
      if(!res.ok)throw Error();
      const rows=await res.json();
      if(!Array.isArray(rows)||rows.length>100)throw Error();
      const result=[];
      for(const r of rows){
        if(!['PAID','CANCELLED'].includes(r.state)||typeof r.id!=='string'||!Number.isSafeInteger(r.amount)||r.amount<=0)continue;
        if(r.state==='PAID'&&!(Date.parse(r.expires)>Date.now()))continue;
        // 해시는 같은 브라우저 안의 대응표에서만 사용하며 예매 원문과 방문 키는 저장하지 않는다.
        const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(r.id)));
        const code=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
        const key=await cloud.ticketOrdinal(code);
        result.push([key,Number(r.state==='PAID'),r.amount]);
      }
      tickets=result;booking='TicketFlow 확인 · 결제 및 취소 '+result.length+'건';
    }catch{tickets=[];booking='예매 조회 보류 · 기존 결제는 유지합니다.'}
    finally{reading=false;show();refresh()}
  }
  function current(){
    const shops=source(),city=cloud?.festival?.(),plant=cloud?.production?.(),lots=cloud?.journal?.(),events=cloud?.finance?.();
    if(!shops.fresh||!city||!plant||!lots||!events||cloud.expired||!navigator.locks)return null;
    return {events,orders:shops.orders,city:city.summary?.won||0,power:Object.values(plant).reduce((n,r)=>n+r.won,0),
      lots:lots.map(r=>r.slice(3,5)),tickets};
  }
  async function refresh(action=null,version=rev,force=false){
    if(!visible()||document.hidden||location.origin!==origin)return;
    if(busy){if(action||force)show();return}
    const data=current();
    if(!data){
      if(!warning||force){warning='실시간 장부 연결 대기 · 저장 권한과 연결을 확인하세요.';show()}
      stamp='';return;
    }
    const base=JSON.stringify(data);
    if(action&&(stamp!==base||version!==rev)){
      warning='장부 변경 · 현재 잔액을 확인한 뒤 다시 선택하세요.';show();stamp='';return;
    }
    if(!action&&base===stamp){if(force)show();return}
    if(!action&&!force&&Date.now()<next)return;
    busy=true;warning='';show();
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({...data,action}),signal:AbortSignal.timeout(16000)});
      if(!response.ok)throw Error();
      const model=await response.json();
      // 요청 중 원본이 바뀌면 이전 버전의 전표를 쓰지 않는다. 실패한 명령은 자동 재송신하지 않는다.
      const same=()=>JSON.stringify(current())===base&&(!action||open());
      if(!same()||(model.events.length!==data.events.length&&!(await cloud.appendFinance(data.events,model.events,same)))){
        warning='동시 변경 · 중복 실행 없이 새 장부를 조회합니다.';stamp='';return;
      }
      stamp=JSON.stringify({...data,events:model.events});
      snapshot=model;rev++;next=0;
    }catch{
      warning='결과 확인 보류 · 다시 조회해 전표부터 확인하세요.';stamp='';next=Date.now()+5000;
    }finally{busy=false;show()}
  }
  function message(d){
    if(d?.type==='finance-view'&&Number.isInteger(d.tab)&&d.tab>=0&&d.tab<5)scene(d.tab,d.summary);
    if(d?.type==='finance-action'&&Array.isArray(d.action))refresh(d.action,d.rev);
    if(d?.type==='finance-ready'){show();refresh(null,rev,true)}
    if(d?.type==='finance-retry'){again=0;readTickets();stamp='';refresh(null,rev,true)}
  }
  // 닫힌 창에서는 계산하지 않는다. 본사와 창구를 보는 동안만 변경을 감지한다.
  setInterval(()=>{if(visible()&&!document.hidden){refresh();if(open())readTickets()}},850);
  return {message,refresh:()=>refresh()};
};
