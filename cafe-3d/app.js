// 방문자의 조작과 매장의 접수 결과를 분리한다. 기존 2D 페이지의 세션과 상태는 공유하지 않는다.
'use strict';
(() => {
  const $=id=>document.getElementById(id);
  const text=(id,s)=>{$(id).textContent=s};
  const won=n=>n.toLocaleString('ko-KR')+'원';
  const panel=$('panel');
  let cafe,atCounter=false,period=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function unavailable(){
    cafe=null;
    $('world').hidden=$('motion').hidden=$('outside').hidden=$('counter').hidden=true;
    document.querySelector('.hint').hidden=document.querySelector('.time').hidden=true;
    $('fallback').hidden=false;
  }
  try{cafe=createCafe($('world'))}catch(error){console.error(error);unavailable()}
  $('world').addEventListener('webglcontextlost',unavailable);
  const hideHint=()=>document.querySelector('.hint').style.opacity=0;
  $('world').addEventListener('pointerdown',hideHint);
  function light(value){
    period=value;document.body.dataset.time=value;
    document.querySelectorAll('[data-time]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.time===value));
    cafe?.time(value);
  }
  document.querySelectorAll('[data-time]').forEach(b=>b.onclick=()=>light(+b.dataset.time));
  function motion(value){
    paused=value;cafe?.pause(value);
    $('motion').setAttribute('aria-label',value?'움직임 재생':'움직임 멈추기');
    $('motion').title=$('motion').ariaLabel;
    $('motion').querySelector('use').setAttribute('href',value?'#play':'#pause');
  }
  motion(paused);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',e=>motion(e.matches));
  $('motion').onclick=()=>motion(!paused);
  function view(counter){
    atCounter=counter;hideHint();
    $('outside').setAttribute('aria-pressed',!counter);
    $('counter').setAttribute('aria-pressed',counter);
    cafe?.view(counter);
  }
  $('outside').onclick=()=>view(false);
  $('counter').onclick=()=>view(true);

  // 공개 체험용 출처만 기존 API를 쓴다. 파일과 로컬 미리보기에서는 네트워크 요청 없이 같은 주문 번호를 대조한다.
  const street=mountStreet(cafe,view,()=>period);
  const online=location.origin==='https://ryucho7.github.io'&&!window.StreetCloud;
  const endpoint='https://gdwnnq5393.execute-api.ap-southeast-2.amazonaws.com/demo/v1/order';
  const random=length=>Array.from(crypto.getRandomValues(new Uint8Array(length)),b=>b.toString(16).padStart(2,'0')).join('');
  const visitor=online?random(32):null;
  const ledger=new Map();
  let order;
  function start(){
    order={id:online?crypto.randomUUID():random(16),cups:2,attempts:0,first:null,
      state:'ready',confirmed:false,log:[],problem:''};
    $('lose').checked=true;
    cafe?.serve(0);render();
  }
  function summary(){
    // 30분이 지나면 최초 요청 시각을 기준으로 보수적으로 합계에서 뺀다.
    for(const [id,row] of ledger)if(Date.now()-row.at>=1800000)ledger.delete(id);
    const count=[...ledger.values()].reduce((s,row)=>s+row.cups,0);
    text('salesCount',ledger.size+'건 · '+count+'잔');
    text('total',won(count*3500));
    text('salesNote','최근 30분 동안 접수가 확인된 체험 주문만 합산해요. '+(online?'공개 체험 장부를 사용해요.':'이 페이지의 카운터 주문만 포함해요.'));
  }
  function render(){
    const {state,cups,attempts,confirmed,problem}=order;
    const waiting=state==='pending',finished=state==='done',stopped=state==='blocked';
    $('minus').disabled=attempts>0||cups===1;
    $('plus').disabled=attempts>0||cups===10;
    $('lose').disabled=attempts>0;
    text('cups',cups+'잔');text('price',won(cups*3500));
    text('attempt','전송 '+attempts+'회');
    text('stored',confirmed?'매장 접수 1건':attempts?'매장 접수 미확정':'매장 접수 0건');
    const [headline,body,action]={
      ready:['고양이가 기다리고 있어요',$('lose').checked?'주문은 도착하지만 첫 알림은 오지 않아요. 다시 보내면 몇 잔이 나올까요?':'주문을 보내고 카운터에 놓인 커피를 확인하세요.',won(cups*3500)+' 주문 보내기'],
      pending:['주문을 보내고 있어요','접수 결과를 기다리고 있어요.','응답 대기 중'],
      lost:['손님에게 알림이 오지 않았어요','매장은 주문을 받았어요. 같은 번호로 다시 보내도 주문이 늘어나는지 확인해 보세요.','같은 번호로 다시 보내기'],
      unknown:['응답을 확인하지 못했어요',problem,'같은 번호로 다시 보내기'],
      blocked:['이 번호로 더 보낼 수 없어요',problem,'새 주문 시작'],
      done:[attempts>1?'여러 번 보내도 접수는 한 건이에요':'주문 한 건이 접수됐어요','고양이가 아메리카노 '+cups+'잔을 준비했어요. 금액은 '+won(cups*3500)+'이에요.','카운터에서 보기']
    }[state];
    text('message',headline);text('explain',body);text('send',action);
    $('send').disabled=waiting;$('next').hidden=!finished;
    $('orderName').dataset.cafe=finished?'주문 내역':stopped?'주문 확인':attempts?'접수 확인':'주문하기';
    if(!street.shop())text('orderName',$('orderName').dataset.cafe);
    text('source',online?'체험용 서버에 30분간 보관해요. 실제 결제는 없어요.':'로컬 모의 체험이에요. 실제 결제와 매장 전송은 없어요.');
    text('mode',online?'공개 체험 API · POST /demo/v1/order':'로컬 모의 체험 · 외부 전송 없음');
    if(window.StreetCloud){
      text('source','모의 주문이에요. 실제 결제는 없어요.');
      text('mode',window.StreetCloud.relay?'Spring Boot · 인터넷 QR 연동':'온라인 체험 · AWS 임시 장부');
    }
    text('detail','주문 #'+order.id.slice(0,6).toUpperCase()+' · '+cups+'잔 · 전송 '+attempts+'회');
    const entries=order.log.length?order.log:['주문을 보내면 이곳에 접수 기록이 표시돼요.'];
    $('events').replaceChildren(...entries.map(s=>{const li=document.createElement('li');li.textContent=s;return li}));
    summary();
  }
  $('minus').onclick=()=>{if(!order.attempts&&order.cups>1)order.cups--;render()};
  $('plus').onclick=()=>{if(!order.attempts&&order.cups<10)order.cups++;render()};
  $('lose').onchange=render;
  async function submit({id,cups}){
    if(!online){
      await new Promise(resolve=>setTimeout(resolve,430));
      return street.counter(id,cups);
    }
    const response=await fetch(endpoint,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
      headers:{'X-Visit':visitor,'Content-Type':'application/json'},body:JSON.stringify({id,cups}),
      signal:AbortSignal.timeout(9500)});
    if(!response.ok)throw Object.assign(new Error('주문 응답 오류'),{status:response.status});
    const data=await response.json();
    if(typeof data.created!=='boolean'||!Number.isSafeInteger(data.orders)||data.orders<1||
      !Number.isSafeInteger(data.amount)||data.amount<cups*3500)throw new Error('주문 응답 확인 필요');
    return data.created;
  }
  $('send').onclick=async()=>{
    if(order.state==='pending')return;
    if(order.state==='done'){atCounter=true;panel.close();return}
    if(order.state==='blocked'){start();return}
    // 만료 직전에는 이미 받은 번호가 새 주문으로 재생성되지 않도록 중단한다. 자동 재전송은 하지 않는다.
    const now=Date.now();
    if(order.first!==null&&(now-order.first>=29*60000||now<order.first)){
      order.state='blocked';order.problem='다시 보낼 수 있는 시간이 지났어요. 이전 결과는 바꾸지 않아요.';
      render();return;
    }
    order.first??=now;
    order.state='pending';order.attempts++;
    order.log.push(order.attempts+'차 전송 · '+order.cups+'잔');render();
    try{
      const created=await submit(order);
      order.log.push(created?'새 주문 1건 저장':'같은 주문 번호 확인 · 추가 저장 없음');
      if(!order.confirmed){
        ledger.set(order.id,{at:order.first,cups:order.cups});
        order.confirmed=true;
        if(online)cafe?.serve(order.cups);
      }
      // 실제 접수가 확인된 뒤에만 손님 안내를 가리는 연출을 한다. 통신 실패와 섞지 않는다.
      const simulated=order.attempts===1&&$('lose').checked;
      order.state=simulated?'lost':'done';
      order.log.push(simulated?'첫 알림 유실 연습 · 접수는 확인됨':'손님에게 접수 결과 표시');
    }catch(error){
      const conflict=error.status===409;
      order.state=conflict?'blocked':'unknown';
      order.problem=error.rejected?error.message:conflict?'수량이나 주문 번호의 상태가 맞지 않아요. 이 번호의 전송을 중단했어요.':
        error.status===429?'요청이 많거나 체험 한도에 도달했어요. 잠시 후 다시 확인해 주세요.':
        '접수 결과는 아직 알 수 없어요. 같은 주문 번호로만 다시 보낼 수 있어요.';
      order.log.push('응답 확인 실패 · '+(error.status||'결과 미확정'));
    }
    render();
    if(panel.open&&!$('ticket').hidden)$('send').focus({preventScroll:true});
  };
  $('next').onclick=()=>{start();$('plus').focus()};
  $('accept').onclick=()=>text('answer','같은 주문에 승인이 중복됐을 수 있어요. 두 전표를 확인하기 전까지 합산을 보류해 보세요.');
  $('hold').onclick=()=>text('answer','맞아요. 이번 정산에는 0원을 반영하고 두 승인 번호를 확인해요. 연습 결과는 내 주문에 영향을 주지 않아요.');
  // 화면을 닫아도 진행 중인 주문의 번호와 확인 내역은 보존한다.
  function open(name,title){
    for(const id of ['ticket','ledger','debug'])$(id).hidden=id!==name;
    text('title',title);render();hideHint();
    if(name==='ticket')cafe?.view(true,true);
    if(name==='ledger'){cafe?.time(2);document.body.dataset.time=2}
    panel.showModal();panel.scrollTop=0;
  }
  $('world').addEventListener('coffee',()=>$('order').click());
  $('order').onclick=()=>street.shop()?street.open('kiosk'):open('ticket','커피 주문');
  $('moreMenu').onclick=()=>{panel.close();street.open('kiosk')};
  $('allSales').onclick=()=>{panel.close();street.open('sales')};
  $('sales').onclick=()=>street.shop()?street.open('sales'):open('ledger','마감 장부');
  const inspector=mountTrace(street);
  // 공개판과 전용 로컬 실행본에서 직원용 실험 장부와 3D 장면을 연결한다.
  window.mountOperations?.(street,cafe);
  function debug(key=''){
    open('debug','개발자 모드');
    inspector(key);
  }
  $('dev').onclick=()=>debug();
  $('suite').addEventListener('inspect',e=>debug(e.detail));
  $('close').onclick=()=>panel.close();
  panel.onclick=e=>{
    if(e.target!==panel)return;
    const r=panel.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close();
  };
  panel.onclose=()=>{if(!$('ledger').hidden)light(period);if(!$('ticket').hidden)view(atCounter)};
  start();
  if(new URLSearchParams(location.search).get('dev')==='1'&&!$('suite').open)debug();
})();
