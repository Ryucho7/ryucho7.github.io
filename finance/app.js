// 예제는 현재 페이지에서만 실행한다. 3D 금융 장부 저장은 소유한 상점가 창에 요청한다.
'use strict';
const $=id=>document.getElementById(id),originSite='https://ryucho7.github.io',api='https://d38zjpgny4.execute-api.ap-southeast-2.amazonaws.com/finance/v1';
const params=new URLSearchParams(location.search),embed=parent!==window&&params.has('embed'),street=embed&&params.has('street');
const projects=[["bank","은행","가상 은행","BankFlow"],["transfer","송금","송금 관제","TransferFlow"],["wallet","지갑","간편결제 지갑","WalletFlow"],["clearing","정산","가맹점 정산","ClearingFlow"],["risk","심사","이상거래 심사","RiskFlow"]];
const names={cash:'현금',bank:'입출금',wallet:'지갑',friend:'받는 계좌',merchant:'가맹점',supplier:'공급사',energy:'공장 전력비',fee:'수수료',saving:'저축',holding:'정산 대기',reserve:'송금 대기'};
const sources={mart:'대형마트',cafe:'카페',food:'식당',qr:'QR 결제',city:'주차·충전',ticket:'공연 예매'};
const output=$('output'),actions=$('actions'),records=$('records');
let tab=Math.max(0,projects.findIndex(p=>p[0]===location.hash.slice(1))),sample=!street,live=null,model=null;
let examples=[],busy=false,sent=false,failed='',timeout,seq=0,active=true,stamp=0;
const post=(type,extra={})=>{if(embed)parent.postMessage({type,...extra},originSite)};
const el=(p,k,t='',c='')=>{const e=document.createElement(k);e.className=c;e.textContent=t;p.append(e);return e};
const button=(p,text,fn)=>{const b=el(p,'button',text);b.onclick=fn;return b};
const fmt=n=>n.toLocaleString('ko-KR')+'원';
const row=(key,val,parent=output)=>{const r=el(parent,'div','','line');el(r,'span',key);el(r,'strong',val)};
const notice=t=>$('notice').textContent=t;
function stats(a,b,c,d){
  const cols=el(output,'div','','stats');
  for(const [label,value] of [[a,b],[c,d]]){
    const col=el(cols,'div');el(col,'small',label);el(col,'b',value);
  }
}
function record(title,desc){
  const a=el(records,'article'),box=el(a,'div');el(box,'strong',title);el(box,'small',desc);return a;
}
function action(text,op,k=0,parent=actions,amount=false){
  button(parent,text,()=>{
    const raw=$('won').value.trim();
    if(amount&&(!/^[1-9][0-9]{0,5}$/.test(raw)||Number(raw)>500000)){
      notice('1원부터 500,000원 사이의 정수를 입력하세요.');$('won').focus();return;
    }
    dispatch([op,k,amount?Number(raw):0]);
  });
}
function pay(text,op){action(text,op,0,actions,true)}
function choose(i){
  tab=i;const [id,,title,project]=projects[i];
  if(!embed)history.replaceState(null,'','#'+id);
  $('title').textContent=title;
  $('guide').href='guide.html#'+id;$('qa').href='guide.html?view=qa#'+id;
  $('git').href='https://github.com/Ryucho7/'+project.toLowerCase();
  [...$('floors').children].forEach((b,j)=>b.setAttribute('aria-pressed',j===i));
  render();scrollTo(0,0);
}
function gate(){
  for(const b of document.querySelectorAll('#actions button,#records button,#sample,#reset'))b.disabled=busy||sent||!!failed&&b.closest('#records,#actions')!==null;
  $('retry').hidden=!failed;
  $('source').textContent=(sample?'별도 예제':'내 장부')+' · 가상 자금'+(busy||sent?' · 확인 중':'');
  $('sample').hidden=!street;$('sample').textContent=sample?'내 장부 보기':'예제 사용';$('reset').hidden=!sample;
}
function render(){
  gate();
  const amount=!!model&&tab<3;
  document.querySelector('.amount').hidden=$('amountHint').hidden=!amount;
  actions.replaceChildren();records.replaceChildren();output.replaceChildren();$('help').textContent='';
  notice(failed||model?.message||'');
  if(!model){output.textContent='입출금과 결제 내역을 확인하고 있습니다.';return}
  const {balance:b,audit:a,wallet:w,settlement:s,tx,qr}=model;
  const hold=tx.filter(r=>r.state==='심사 보류').length;
  if(tab===0){
    stats('입출금 잔액',fmt(b.bank),'지갑 잔액',fmt(b.wallet));
    row('보유 현금',fmt(b.cash));
    row('저축 계좌',b.saving==null?'개설 전':fmt(b.saving));
    row('전표 '+a.entries+'건 · 원장 차이',fmt(a.difference));
    pay('현금 입금','deposit');pay('현금 출금','withdraw');
    if(b.saving==null)action('저축 계좌 개설','open');else pay('저축하기','save');
    button(actions,'지갑으로',()=>choose(2));
    $('help').textContent='입금하면 현금에서 입출금 계좌로 이동합니다. 계좌끼리 이동해도 장부 전체 금액은 유지됩니다.';
    el(records,'h2','최근 전표');
    if(!model.lines.length)el(records,'p','입금하거나 주문하면 두 계정 사이의 이동이 표시됩니다.','note');
    for(const [,src,dst,n] of [...model.lines].reverse())row(names[src]+' → '+names[dst],fmt(n),records);
  }else if(tab===1){
    stats('보낼 수 있는 금액',fmt(b.bank),'받는 계좌',fmt(b.friend));
    row('가상 시각','시작 후 '+model.minute+'분');row('심사 대기',hold+'건');
    pay('즉시 송금','send');pay('15분 뒤 송금','delay');action('15분 경과','advance');
    pay('응답 유실 실습','lost');pay('거절·반환 실습','fail');
    if(hold)button(actions,'보류 내역 보기',()=>choose(4));
    $('help').textContent='가상 수취인 한 명에게 보냅니다. 예약은 실습 시각을 15분 진행하면 실행됩니다. 응답이 없으면 재송금 전에 수취 전표를 확인하세요.';
    el(records,'h2','송금 내역');
    for(const r of [...tx].reverse()){
      const a=record(r.id+'번 · '+fmt(r.amount),r.state+(r.state==='예약 대기'?' · '+r.due+'분에 실행':''));
      if(r.state==='결과 미확인')action('수취 전표 조회','confirm',r.id,a);
      if(r.state==='심사 보류')button(a,'심사하기',()=>choose(4));
    }
  }else if(tab===2){
    stats('가상 지갑',fmt(b.wallet),'적립 포인트',w.points.toLocaleString('ko-KR')+' P');
    row('결제 합계',fmt(w.gross));row('충전 대기',w.waiting+'건');
    pay('지갑 충전','load');pay('결제 QR 발급','qr');
    if(qr)button(actions,'QR 결제 확인',()=>{
      // 붙여 넣은 스캔 결과가 발급 시점의 금액 및 발급 차수와 일치할 때만 계산한다.
      if($('scanCode').value.trim()!=='FLOW-DEMO/'+qr.id+'/'+qr.won){
        notice('스캔값 불일치 · 현재 QR의 발급 번호와 금액을 확인하세요.');$('scanCode').focus();return;
      }
      dispatch(['redeem',qr.id,0]);
    });
    $('help').textContent='충전은 입출금 계좌에서 가져옵니다. 포인트는 결제액의 1%를 적립합니다. QR을 발급하면 실습 스캔값이 자동 입력됩니다. 현재 장부에서만 유효하며 실습 환불은 전액만 가능합니다.';
    if(qr){
      const token='FLOW-DEMO/'+qr.id+'/'+qr.won,code=qrcode(0,'M');code.addData(token);code.make();
      const canvas=el(records,'canvas'),n=code.getModuleCount(),ctx=canvas.getContext('2d');
      canvas.width=canvas.height=(n+8)*6;ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#103d37';
      for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(code.isDark(y,x))ctx.fillRect((x+4)*6,(y+4)*6,6,6);
      canvas.setAttribute('aria-label','가상 결제 '+fmt(qr.won));row('발급 금액',fmt(qr.won),records);
      const scan=el(records,'label','실습 스캔값','amount'),field=el(scan,'input');
      field.id='scanCode';field.value=token;field.maxLength=48;field.autocomplete='off';field.spellcheck=false;
    }
    el(records,'h2','결제와 환불');
    if(!sample)el(records,'p',live?.booking||'같은 탭의 TicketFlow 예매를 확인합니다.','note').id='booking';
    if(!w.sales.length)el(records,'p','카페나 식당에서 주문하거나 위에서 QR을 발급하세요.','note');
    for(const r of [...w.sales].reverse()){
      const a=record(sources[r.shop]+(['cafe','food'].includes(r.shop)?' '+r.no+'번':'')+' · '+fmt(r.won),r.state+(r.state==='결제 완료'?' · '+r.points+' P':''));
      if(r.shop==='mart'){a.append(' · 반품은 마트 계산대에서');continue}
      if(r.state==='충전 필요')action('결제 재확인','retry',r.id,a);
      if(['결제 완료','충전 필요'].includes(r.state))action(r.state==='충전 필요'?'대기 취소':'가상 환불','refund',r.id,a);
    }
  }else if(tab===3){
    stats('지급 예정',fmt(s.net),'누적 순지급',fmt(s.paid));
    row('정산 대기 '+s.due+'건',fmt(s.gross));row('예정 수수료 2%',fmt(s.fee));
    row('대사 차이',fmt(s.difference));row('지급 회차 / 환불 조정',s.runs+'회 / '+s.adjustments+'건');
    action('정산 실행','settle');
    if(s.difference)action('대사표 다시 조회','match');else action('100원 차이 실습','drift');
    $('help').textContent='정산 대기액과 청구 자료가 일치할 때만 지급합니다. 수수료는 거래별 원 단위 반올림입니다. 정산 후 환불하면 지급액과 수수료를 함께 회수합니다.';
    el(records,'h2','가맹점 통합 장부');
    if(model.market){
      row('대형마트 구매액',fmt(model.market.gross),records);
      row('마트 사용 포인트',model.market.used.toLocaleString('ko-KR')+' P',records);
      row('마트 상품 매입',fmt(model.market.purchase),records);
      if(model.market.pending)el(records,'p','마트에서 승인 전표를 대조한 뒤 정산할 수 있습니다.','note');
    }
    row('가맹점 잔액',fmt(b.merchant),records);row('누적 수수료',fmt(s.totalFee),records);
    row('도시 주차·충전 누계',fmt(model.city),records);row('입고 '+model.lots+'회 · 공급사 지급',fmt(b.supplier),records);
    row('공장 전력비',fmt(b.energy),records);row('비용 보류',model.arrears+'건',records);
    el(records,'p','초기 가맹점 자금은 200만 원입니다. 입고 원두 1g당 3원, 면 1g당 2원과 공장 전력비를 실습 비용으로 반영합니다.','note');
  }else{
    stats('심사 보류',hold+'건','심사 완료',tx.filter(r=>r.reviewed).length+'건');
    row('판정 기준','합성 점수 60 이상');row('검사한 송금',tx.length+'건');
    button(actions,'12만 원 심사 실습',()=>dispatch(['send',0,120000]));
    button(actions,'송금 내역 보기',()=>choose(1));
    $('help').textContent='합성 데이터로 학습한 결정 트리입니다. 실습 버튼은 12만 원의 가상 송금을 만들며, 승인하면 실제로 실습 잔액이 이동합니다. 점수는 실제 금융 위험 확률이 아닙니다.';
    if(model.market?.review){
      const review=model.market.review;
      el(records,'h2','대형마트 별도 심사');
      record('영수증 #'+review.n+' · '+fmt(review.total)+' · '+review.score+'점',review.path.join(' / ')+' · 마트에서 승인 또는 반려하세요.');
    }
    el(records,'h2','판정 근거');
    for(const r of [...tx].reverse()){
      const a=record(r.id+'번 · '+fmt(r.amount)+' · '+r.score+'점',r.state+' · '+r.path.join(' / '));
      if(r.state==='심사 보류'){action('승인','approve',r.id,a);action('반려','reject',r.id,a)}
    }
  }
  gate();
  if(active)post('finance-view',{tab,summary:{wallet:b.wallet,hold}});
}
async function dispatch(action=null){
  if(busy||sent)return;
  if(!sample){
    if(!action)return post('finance-ready');
    sent=true;gate();post('finance-action',{action,rev:stamp});
    clearTimeout(timeout);
    timeout=setTimeout(()=>{if(sent){sent=false;failed='처리 확인 대기 · 장부부터 다시 조회하세요.';render()}},19000);
    return;
  }
  const id=++seq;busy=true;gate();
  try{
    const body=JSON.stringify({events:examples,orders:[[0,101,3500],[1,201,11500]],tickets:[],lots:[[100,200]],city:540,power:966,action});
    const r=await fetch(api,{method:'POST',headers:{'content-type':'application/json'},body,signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw Error();
    const data=await r.json();if(id!==seq)return;
    model=data;examples=data.events;failed='';
  }catch{failed='예제 조회 실패 · 연결 후 다시 조회하세요.'}
  finally{if(id===seq){busy=false;render()}}
}
function useLive(){
  if(!live)return;
  // 같은 버전의 예매 상태 조회로 입력 또는 키보드 포커스가 초기화되지 않도록 한다.
  if(model&&stamp===live.rev&&!sent&&!busy&&!live.busy&&failed===live.warning){
    const info=$('booking');if(info&&live.booking)info.textContent=live.booking;
    return;
  }
  model=live.model;stamp=live.rev;failed=live.warning;busy=live.busy;sent=false;clearTimeout(timeout);
  render();
}
projects.forEach((p,i)=>button($('floors'),p[1],()=>choose(i)));
$('sample').onclick=()=>{sample=!sample;failed='';model=null;busy=false;seq++;render();if(sample)dispatch();else{useLive();post('finance-ready')}};
$('reset').onclick=()=>{if(sample&&!busy){examples=[];model=null;dispatch()}};
$('retry').onclick=()=>{if(sample)dispatch();else post('finance-retry')};
if(embed){
  document.body.classList.add('embedded');
  window.onkeydown=e=>{if(e.key==='Escape')post('industry-close')};
  window.onmessage=e=>{
    if(e.origin!==originSite||e.source!==parent)return;
    const d=e.data;
    if(d?.type==='industry-stop'){active=false;return}
    if(d?.type==='industry-open'){active=true;post('industry-ready');post('finance-ready');render()}
    if(d?.type==='finance-state'){live=d;if(!sample)useLive()}
  };
  post('industry-ready');
}
choose(tab);dispatch();
