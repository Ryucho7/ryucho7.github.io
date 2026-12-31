// 62~69단계. 브라우저별 가상 지갑, 공개 익명 이벤트, 위임 장부를 분리한다.
'use strict';
(()=>{
const $=id=>document.getElementById(id),html=(id,s)=>$(id).innerHTML=s;
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const json=x=>'<pre>'+esc(JSON.stringify(x,null,2))+'</pre>';
const rng=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,'0')).join('');
const base=location.origin+'/june-pay/',params=new URLSearchParams(location.search),frag=new URLSearchParams(location.hash.slice(1));
const target=params.get('admin')||'',slot='junepay.v1.'+target;
const key=localStorage[slot] ||= rng(32),pendingKey=slot+'.pending';
const invite=frag.get('join'),[issuer,qrRef]=(frag.get('bill')||'').split('.');
if(location.hash)history.replaceState(null,'',location.pathname+location.search);
const API='https://qbaljcmwjk.execute-api.ap-southeast-2.amazonaws.com/square/v1';
const shops={cafe:'고양이 카페',food:'토끼 식당',show:'공연장'},methods={wallet:'June Pay',card:'모의 카드',bank:'가상 계좌'};
const kind={bankin:'계좌에서 입금',bankout:'계좌로 출금',renew:'가상 정기 결제',charge:'충전',send:'송금',receive:'입금',approve:'결제 승인',refund:'환불',release:'보류 해제',settle:'정산 지급',declined:'승인 거절',partial:'부분 취소',paid:'승인',void:'전액 취소',ready:'결제 대기',external:'다른 지갑 결제',policy:'정책 변경',propose:'결재 요청',decide:'결재',failure:'지급 실패',done:'완료',waiting:'검토 중',rejected:'반려',reject:'반려',invite:'초대',revoke:'권한 회수',open:'지갑 개설',join:'참여',prepare:'결제 준비',advance:'영업일 이동',resend:'웹훅 재전송',race:'실험 접수'};
const accounts={...methods,subscription:'구독 미지급금',promo:'포인트 사용',cash:'충전 예치금',transfer:'지갑 간 이체',due_cafe:'카페 미지급금',due_food:'식당 미지급금',due_show:'공연 미지급금',fee:'수수료 수익',outgoing:'지급 출금'};
const flags=['60초 내 4회','취소율 50% 이상','5만 원 이상','60초 내 3개 매장','5분 내 거절 3회'];
const roles={owner:'운영자',review:'승인자',read:'조회 전용'},cycles={1:'D+1',2:'D+2',week:'다음 월요일'};
const modes={unsafe:'잠금 없음',pessimistic:'비관적 잠금',optimistic:'낙관적 잠금',conditional:'조건부 SQL',redis:'Redis 잠금',idem:'멱등 키'};
const menu={home:'내 지갑',pg:'결제 API',book:'복식 장부',race:'동시성',settle:'정산',fds:'위험 탐지',admin:'관리자',net:'실시간 망'};
const money=n=>Number(n).toLocaleString('ko-KR')+'원',time=at=>new Date(at).toLocaleTimeString('en-GB',{timeZone:'Asia/Seoul',hour12:false});
const when=at=>new Date(at).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'})+' '+time(at);
const btn=(act,label,id='',attr='')=>`<button data-act="${act}" data-id="${esc(id)}" ${attr}>${label}</button>`;
const primary=(a,l,id)=>btn(a,l,id,'class="primary"');
const opts=(o,selected)=>Object.entries(o).map(([k,v])=>`<option value="${k}" ${selected===k?'selected':''}>${v}</option>`).join('');
const field=(name,title,value,limit=200000,min=1)=>`<label>${title}<input type="number" id="${name}" value="${value}" min="${min}" max="${limit}" inputmode="numeric" required></label>`;
const check=(id,s)=>`<label><input type="checkbox" id="${id}">${s}</label>`;
const item=(title,sub,tail='')=>`<div class="line item"><div><b>${title}</b><small>${sub}</small></div>${tail}</div>`;
const table=(heads,rows)=>`<div class="scroll"><table><thead><tr>${heads.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
const empty=s=>'<p>'+s+'</p>',num=id=>Number($(id).value),val=id=>$(id).value;
let tab=target?'admin':Object.hasOwn(menu,params.get('view'))?params.get('view'):'home';
let state,w,busy=false,reading=false,cafe,owner=false,lastApi,category='pay',page=0,search='',filter='',focus=0,lastRace;
let offset=0,stamp=0;
const flowLabels={charge:'충전 예치금 → 지갑',approve:'결제 수단 → 매장 미지급금 + 수수료',refund:'매장 미지급금 + 수수료 → 결제 수단',settle:'매장 미지급금 → 지급 출금',send:'보낸 지갑 → 받은 지갑',declined:'거절 · 장부 반영 없음',release:'보류 해제 · 지급 대기'};
const bills=()=>Object.values(w.bills).reverse(),pending=()=>{
 const stored=JSON.parse(localStorage[pendingKey]||'null');
 const full=JSON.parse(sessionStorage[pendingKey]||'null');
 return full&&full.token===stored?.token?full:stored
};
function note(s,bad=false){$('notice').textContent=s;$('notice').className=bad?'warn':'';if($('modal').open)$('error').textContent=bad?s:''}
function modal(title,s){$('title').textContent=title;html('inside',s);$('error').textContent='';$('modal').showModal()}
function close(){$('modal').close()}
function waitPanel(){
 const cmd=pending();$('pending').hidden=!cmd;
 if(cmd)html('pending',`<b>${kind[cmd.task]} 처리 결과 확인 필요</b><p>새 거래를 보내기 전에 원요청을 조회하세요.</p><div class="row">${btn('lookup','원요청 조회')}${btn('retry','동일한 키로 재확인')}</div>`)
}
async function call(data){
 const r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'pay',key,target,...data}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(12500)});
 const body=await r.json();
 if(!r.ok)throw Object.assign(Error(body.reason||'서버 응답을 확인하세요.'),{status:r.status});
 return body;
}
async function sync(force=false){
 if(!force&&(reading||busy||document.hidden))return;
 const n=++stamp;reading=true;
 try{
   const data=await call({task:'state',rev:force?undefined:w?.rev,day:w?.day});
   if(n!==stamp)return;
   offset=data.now-Date.now();const fresh=!!data.book;
   if(fresh)w=data.book;
   state=data;owner=state.role==='owner';
   if(fresh)render();else updateLive();
 }finally{if(n===stamp)reading=false}
}
function disconnected(e){
 if(e.status===403){close();w=null;state=null;html('pane','');$('home').hidden=true;html('tabs','');html('link','');$('link').hidden=true}
 $('online').textContent='연결 확인 필요';$('online').className='';
 note(e.status?e.message:'연결이 끊겼습니다. 마지막 조회 결과입니다. 잠시 뒤 다시 확인하세요.',true)
}
// 통신 단절 시 요청 본문·멱등 키를 그대로 보존한다. 새 요청은 확정 후에만 허용한다.
async function submit(task,args={},retry=false){
 if(busy)return;
 if(!retry&&pending()){close();waitPanel();return}
 const cmd=retry?pending():{task,...args,at:Date.now()+offset,token:rng(16),rev:w?.rev||0};
 if(!cmd)return;
 // 담당자 초대와 기존 영수증의 방문 키는 각 탭에만 둔다.
 if(cmd.visit||cmd.invite)sessionStorage[pendingKey]=JSON.stringify(cmd);
 const {visit:omitVisit,invite:omitInvite,...savedCommand}=cmd;
 busy=true;localStorage[pendingKey]=JSON.stringify(savedCommand);
 note('서버에서 '+kind[cmd.task]+' 결과를 확인하고 있습니다.');
 try{
   const r=await call(cmd);
   localStorage.removeItem(pendingKey);sessionStorage.removeItem(pendingKey);waitPanel();close();
   const {visit,invite,...display}=cmd;const {invite:secret,...safe}=r;
   lastApi={request:{op:'pay',...display},response:safe};
   if(r.kind==='race')lastRace=r.id;
   try{await sync(true)}catch(e){disconnected(e);return}
   const ack={unknown:'웹훅 응답 미확정 · 내역에서 재전송하세요.',received:'웹훅 수신 확인',duplicate:'중복 수신 확인 · 1회만 반영'};
   note([kind[r.kind],r.replay?'원요청 결과 조회':'처리 확인',ack[r.webhook],r.seq?'공동 망 #'+r.seq:''].filter(Boolean).join(' · '),r.kind==='declined'||r.kind==='failure');
   if(r.kind==='prepare')showBill(r.ref);
   if(r.kind==='invite')share('승인·조회 초대',base+'?admin='+state.target+'#join='+secret,'5분 안에 다른 담당자에게 전달하세요. 한 번만 사용 가능하며 이 장부의 조회 권한이 포함됩니다.');
   if(['approve','declined','refund'].includes(r.kind)&&owner)showBill(r.ref);
   if(r.kind==='join'||cmd.visit||cmd.issuer)$('link').hidden=true;
 }catch(e){
   if(e.status>=400&&e.status<500&&e.status!==408){
     localStorage.removeItem(pendingKey);sessionStorage.removeItem(pendingKey);
     try{await sync(true)}catch{}
     note(e.message,true)
   }else{close();note('처리 여부를 확인할 수 없습니다. 원요청을 조회하세요.',true)}
 }finally{busy=false;waitPanel()}
}
function share(title,url,text){
 const code=qrcode(0,'M');code.addData(url);code.make();
 modal(title,code.createSvgTag(4,4)+`<p>${text}</p><textarea readonly id="qrLink" aria-label="공유 주소">${esc(url)}</textarea>${primary('copy','링크 복사')}`)
}
function setup(){
 if(invite&&target&&!w){
   $('link').hidden=false;
   html('link','<h2>장부 초대</h2><p>초대를 수락하면 이 브라우저에 별도의 담당자 키를 만듭니다.</p>'+primary('accept','초대 수락'));return
 }
 if(!owner)return;
 const order=params.get('order'),ticket=params.get('ticket');
 if(qrRef&&issuer){
   $('link').hidden=false;html('link','다른 지갑에서 보낸 결제 요청입니다. '+primary('scan','금액 확인'))
 }else if(order||ticket){
   $('link').hidden=false;html('link',`<b>${order?'공동 주문 영수증':'공연 예매 영수증'}</b><p>완료 내역을 확인해 가상 장부에 연결합니다. 기존 주문과 예매 상태는 유지됩니다.</p>${primary('link','영수증 조회 및 결제 준비')}`)
 }
}
function finance(){
 const event=state.network.rows?.[0]||{seq:0};
 const index=event.score>=30?4:({charge:0,send:1,approve:2,refund:2,settle:3,release:4}[event.kind]||0);
 $('latest').textContent=event.seq?`#${event.seq}  ·  ${shops[event.shop]||'지갑'} ${kind[event.kind]} ${event.amount?money(event.amount):''}  ·  ${time(event.at)}`:'익명 거래가 발생하면 은행에 표시됩니다.';
 $('online').textContent='공동 망 · '+time(state.now);$('online').className='live';
 if(event.seq) $('latest').insertAdjacentHTML('beforeend','<small>'+(event.score>=30?'위험 '+event.score+'점 · ':'')+flowLabels[event.kind]+'</small>');
 if(!cafe&&tab==='home'){
  try{cafe=createCafe($('world'));cafe.headquarters(true,true,false,false,true)}
  catch(e){$('world').hidden=true;$('online').textContent='3D 미지원 · 내역으로 보기';return}
 }
 if(cafe&&tab==='home')cafe.finance(index,{wallet:w.cash,hold:bills().filter(b=>b.hold&&b.state!=='void').length,payment:event})
}
function updateLive(){
 if(tab==='home'){finance();html('feed',feed(4))}
 if(tab==='net'||tab==='fds')html('network',network());
 if(tab==='net')html('fullFeed',feed(12));
 if(tab==='race')html('raceLive',raceLive())
}
function render(){
 html('tabs',Object.entries(menu).map(([k,v])=>btn('tab',v,k,k===tab?'aria-current="page"':'')).join(''));
 $('home').hidden=tab!=='home';
 if(tab==='home'){
  $('holder').textContent=owner?'내 가상 지갑':'위임받은 가상 지갑';
  $('role').textContent=roles[state.role];
  $('cash').textContent=money(w.cash);
  $('benefit').textContent=`${w.points.toLocaleString()} P　·　${w.coupon?'1,000원 쿠폰 1장':'쿠폰 사용 완료'}`;
  html('controls',owner?btn('charge','충전')+btn('send','송금')+btn('new','결제하기'):btn('tab','결재함 열기','admin'));
  html('address',owner?`<span>${w.rev?'':'미개설 · '}${state.code}</span>${w.rev?btn('addr','주소 복사'):btn('open','받을 지갑 개설')}`:'장부 '+state.target.slice(0,4)+'••••');
  html('pane',`<div class="pair"><section><div class="line"><h2>내 거래</h2>${btn('tab','전표 보기','book')}</div>${w.journal.slice(-5).reverse().map(j=>item(kind[j.kind],when(j.at),'<strong>'+money(j.balance)+' 잔액</strong>')).join('')||empty('먼저 가상 잔액을 충전해 보세요. 송금이나 결제를 마치면 이곳에 기록됩니다.')}</section><section><div class="line"><h2>함께 보는 거래</h2>${btn('tab','전체 흐름','net')}</div><div id="feed"></div></section></div>`);
  window.dispatchEvent(new Event('resize'))
 }else html('pane',({pg,book,race,settle,fds,admin,net})[tab]());
 updateLive();if(tab==='admin')grid()
}
function go(view){tab=view;render();window.scrollTo(0,0)}
function feed(count){return (state.network.rows||[]).slice(0,count).map(e=>item('#'+e.seq+'　'+kind[e.kind],time(e.at)+' · '+(shops[e.shop]||'지갑'),`<strong class="${e.score>=30?'red':''}">${e.amount?money(e.amount):'검토 완료'}</strong>`)).join('')||empty('아직 공유된 거래가 없습니다.')}
function newBill(){
 modal('결제 준비',`<p>가상 영수증을 만든 뒤 직접 결제하거나 다른 기기에 QR을 공유하세요.</p><label>가맹점<select id="shop">${opts(shops)}</select></label>${field('amount','주문 금액 (원)',6500)}${primary('prepare','결제 준비하기')}`)
}
function confirmFields(ref,foreign=false){
 return `<label>결제 수단<select id="method">${opts(methods)}</select></label>${field('points','사용할 포인트 · 보유 '+w.points+' P',0,Math.max(0,w.points),0)}
 ${w.coupon?check('coupon','1,000원 할인 (5천 원 이상)'):''}${check('confirm','위험 거래 추가 확인 · 금액과 매장을 확인했습니다')}
 <details><summary>장애 실습</summary>${check('decline','승인 거절')}${check('lost','웹훅 수신 후 응답 유실')}</details>
 ${primary(foreign?'foreign':'approve','가상 결제 승인',ref)}${foreign?'':btn('qr','모바일 결제 QR',ref)}`
}
function showBill(ref){
 const b=w.bills[ref];if(!b)return;
 const city=b.source?.startsWith('city-');
 const can=owner&&b.state==='ready'&&b.expires>Date.now()+offset,refund=owner&&!city&&['paid','partial'].includes(b.state);
 modal(shops[b.shop]+' · '+money(b.gross),`<p>${kind[b.state]} ${b.hold?' · 정산 보류':''} ${b.reason||''}<br>거래 ${b.id}${b.auth?'<br>승인 '+b.auth+' · '+methods[b.method]+'<br>결제 '+money(b.price)+' · 환불 '+money(b.refund)+'<br>수수료 '+money(b.fee)+' · 지급일 '+b.due:''}${b.state==='ready'?'<br>유효 시간 '+time(b.expires)+'까지':''}</p>
 ${city?'<p><a href="/june-city/#orders">도시 주문판에서 확인 · 조리 전 취소</a></p>':''}
 ${can?confirmFields(ref):''}
 ${refund?field('amount','환불 금액 (원)',b.price-b.refund,b.price-b.refund)+primary('refund',b.price>=50000?'환불 결재 요청':'환불 실행',ref):''}
 <div class="row tools">${owner&&b.hold&&b.state!=='void'?btn('release','보류 해제 요청',ref):''}${owner&&b.event?btn('resend','웹훅 재전송',ref):''}${btn('status','상태 조회',ref)}</div><details><summary>결제 응답 JSON</summary>${json(b)}</details>`)
}
function pg(){
 return `<section><div class="line"><h2>결제 API 실습</h2>${owner?primary('new','새 결제 준비'):''}</div>
 <p>결제를 준비하면 5분간 유효합니다. 승인·상태 조회·부분 취소·웹훅 재전송을 거래별로 실행할 수 있습니다.</p>
 <div class="row"><a href="/together/">공동 매장 주문 ↗</a><a href="/ticketflow/">공연 예매 ↗</a></div>
 ${bills().map(b=>item(shops[b.shop]+' · '+money(b.gross),kind[b.state]+' · '+when(b.created)+(b.hold?' · 정산 보류':''),btn('bill','상세 보기',b.id))).join('')||empty('새 결제를 준비하거나 완료된 주문에서 June Pay를 열어 주세요.')}
 </section><section><h2>최근 요청과 응답</h2><p>POST ${API} · 방문 키와 위임용 비밀값은 제외합니다.</p>${lastApi?json(lastApi):empty('거래를 실행하면 요청 번호와 응답이 표시됩니다.')}</section>`
}
function replay(limit){
 const sums={};for(const j of w.journal.slice(0,limit))for(const [name,n] of j.lines)sums[name]=(sums[name]||0)+n;
 const sum=Object.values(sums).reduce((s,v)=>s+v,0),balance=-(sums.wallet||0);
 const gap=balance-(limit===w.journal.length?w.cash:w.journal[limit-1]?.balance||0);
 return `<b>${limit}번까지 · 잔액 ${money(balance)} · 차대 차이 ${money(sum)} · 저장 잔액 차이 ${money(gap)}</b>${table(['계정','차변 잔액','대변 잔액'],Object.entries(sums).map(([k,v])=>[accounts[k],money(Math.max(0,v)),money(Math.max(0,-v))]))}`
}
function book(){
 return `<section><h2>시점별 잔액 복원</h2><label>전표 순번<input type="range" id="upto" min="0" max="${w.journal.length}" value="${w.journal.length}"></label><div id="sums">${replay(w.journal.length)}</div></section>
 <section><h2>분개장</h2><p>취소 시 원전표는 보존하고 역분개를 추가합니다.</p>${table(['전표','영업일','거래','계정','차변','대변'],w.journal.slice().reverse().flatMap(j=>j.lines.map(([name,n])=>[j.no,j.day,kind[j.kind],accounts[name],n>0?money(n):'—',n<0?money(-n):'—'])))}</section>`
}
// 2026-12-31 한국시간 AWS 실측. 작은 표본이므로 순위나 처리 보장으로 해석하지 않는다.
const samples=[['unsafe',10,7000,27000,305,30.789563,9,0],['pessimistic',3,1000,0,359,26.914495,3,0],['optimistic',3,1000,0,377,25.532773,14,14],['conditional',3,1000,0,209,46.005423,10,0],['redis',3,1000,0,95,99.223468,51,0],['idem',1,7000,0,532,17.130076,0,9]];
const startLink='<a target="_blank" rel="noopener" href="/together/?ops=saga">분산 서버 참여 ↗</a>';
function raceTable(data){return table(['방식','승인','잔액','차이','TPS','P95 ms','P99 ms','대기·경합','재시도·중복'],data.map(([m,n,b,g,t,p,l,r])=>[modes[m],n,money(b),money(g),t,p.toFixed(2),p.toFixed(2),l,r]))}
function raceLive(){
 const r=state.pipe.race;
 return `<p>${state.live?'분산 서버 연결됨':'실시간 결과 대기 · 공동 매장에서 개발자 모드로 참여 후 분산 처리를 시작하세요.'} ${startLink}</p>
 ${lastRace&&lastRace!==r?.id?'<p>내 실험 #'+lastRace+' · 결과 확인 중</p>':''}
 ${r?'<b>최근 서버 결과 · '+when(r.id)+'</b>'+(r.error?'실험 오류':raceTable([[r.mode,r.wins,r.balance,r.gap,r.tps,r.p95,r.locks,r.retries]])):''}
 ${owner?'<div class="row tools">'+Object.entries(modes).map(([m,v])=>btn('race',v,m,state.live?'':'disabled')).join('')+'</div>':''}`
}
function race(){return `<section><h2>동시 결제 10건, 얼마가 남을까요?</h2><p>격리된 1만 원 계좌에 3천 원씩 동시에 청구합니다. 멱등 키 실험은 같은 거래를 10회 전송합니다. 공동 실험은 15초에 한 번 가능합니다.</p><div id="raceLive"></div></section>
 <section><h2>AWS 측정 기록 · 2026. 12. 31.</h2>${raceTable(samples)}<p>표본 10건의 P95와 P99는 모두 최댓값입니다. 대기·경합에는 1ms 이상 갱신 지연, 버전 충돌 또는 Redis 잠금 획득 실패가 포함됩니다. 실제 지갑은 이 실험에서 제외됩니다.</p></section>`}
function network(){
 const s=state.pipe;
 return `<div class="line"><h2>Kafka → Flink → PostgreSQL → Temporal</h2>${startLink}</div>
 <p>${state.live?'실시간 처리':'마지막 수신 기록'} · ${s.at?when(s.at):'연결 대기'} · Kafka 발행 ${s.seq||0} · Flink 처리 위치 ${s.position||0} · 공동 망 ${state.network.seq||0}</p>
 ${table(['순번','거래','승인 시 점수','Flink 재계산','정산 검증'],(state.network.rows||[]).map(e=>{
 const r=s.rows?.find(x=>x.seq===e.seq);return ['#'+e.seq,kind[e.kind],e.score,r?r.score+(r.score===e.score?' 일치':' 불일치'):'미확인',e.kind==='settle'?(r?.checked?time(r.checked)+' 검증':'대기'):'—']
 }))}<small>최근 12건만 표시합니다. 서버 정지 중에도 API는 거래를 기록하며, 다음 실행 때 분석을 이어갑니다.</small>`
}
function net(){return `<section id="network"></section><section><h2>공동 결제 망</h2><div id="fullFeed"></div></section>`}
function fds(){return `<section><div class="line"><h2>이상거래 탐지</h2>${owner?primary('new','결제 시험'):''}</div><p>30점부터 본인 확인, 50점부터 정산 보류입니다. 승인 시 즉시 판정하고 분산 서버가 같은 입력으로 재계산합니다.</p>
 ${table(['위험 요인','가중치'],flags.map((x,i)=>[x,[35,30,55,30,45][i]+'점']))}
 <small>취소율은 최근 승인 최대 10건 중 2건 이상일 때부터 계산합니다. 부분 취소도 한 건입니다.</small>
 <h3>내 경보와 거절</h3>${w.incidents.slice().reverse().map(x=>item(x.score+'점 · '+(x.flags.map(i=>flags[i]).join(', ')||'거절'),when(x.at),btn('bill','원거래',x.ref))).join('')||empty('경보 이력이 없습니다. 5만 원 이상 가상 결제로 보류를 시험할 수 있습니다.')}</section><section id="network"></section>`}
function queue(){
 return `<section><div class="line"><h2>결재함 · ${roles[state.role]}</h2>${owner?btn('invite','담당자 초대'):''}</div><p>운영자가 요청하고 초대를 수락한 별도 키의 승인자가 검토합니다. 지급 실패를 연습하면 같은 요청을 다시 처리할 수 있습니다.</p>
 ${w.requests.slice().reverse().map(r=>{
 const d=r.detail;
 return item(kind[r.what]+' · '+(shops[d.shop]||'원거래 '+d.ref?.slice(-6))+' · '+(d.new?d.new.bp/100+'% '+cycles[d.new.cycle]:money(d.total??d.amount)),when(r.at)+' · '+kind[r.state]+(r.failed?' · 실패 '+r.failed+'회':''),`<div class="row">${btn('detail','근거',r.id)}${state.role==='review'&&r.state==='waiting'?primary('yes',r.failed?'재처리':'승인',r.id)+btn('no','반려',r.id)+(r.what==='settle'?btn('fail','실패 실습',r.id):''):''}</div>`)
 }).join('')||empty('대기 중인 요청이 없습니다.')}
 ${owner?Object.entries(w.team).map(([id,v])=>item(roles[v],id.slice(0,4)+'••••',btn('revoke','권한 회수',id))).join(''):''}</section>`
}
function settle(){
 return `<section><div class="line"><h2>영업일 ${w.day}</h2><div class="row">${owner?btn('advance','다음 날','1')+btn('advance','7일 후','7'):''}</div></div>
 <p>가상 영업일만 앞으로 이동합니다. 승인일의 정책을 적용하고 지급 후 환불은 다음 정산에 상계합니다. 마이너스는 이월합니다.</p>
 ${w.settlements.map(s=>{const rule=w.policies[s.shop];return item(shops[s.shop]+'　'+money(s.total),cycles[rule.cycle]+' · '+rule.bp/100+'% · 대상 '+Object.keys(s.items).length+'건',owner?'<div class="row">'+btn('policy','정책 변경',s.shop)+btn('settle','지급 요청',s.shop,s.total<=0?'disabled':'class="primary"')+'</div>':'')}).join('')}
 <h3>정산 명세</h3>${table(['매장','예정일','승인액','환불','순수수료','지급 누계','잔여','상태'],report().slice(1).map(r=>r.slice(1)))}
 <div class="row tools">${btn('xlsx','Excel 저장')}${btn('pdf','PDF 저장')}</div>
 ${w.batches.slice().reverse().map(b=>item(shops[b.shop]+' 지급 '+money(b.amount),b.day+' · '+b.count+'건')).join('')}</section>${queue()}`
}
function report(){
 return [['승인 번호','매장','예정일','승인액','환불','순수수료','지급 누계','잔여','상태'],...bills().filter(b=>b.auth).map(b=>{
 const fee=b.fee-Math.floor(b.fee*b.refund/b.price);
 return [b.auth,shops[b.shop],b.due,b.price,b.refund,fee,b.paid,b.price-b.refund-fee-b.paid,b.hold&&b.state!=='void'?'보류':kind[b.state]]
 })]
}
const cats={pay:'결제',refund:'환불',merchant:'가맹점',wallet:'지갑',journal:'분개',batch:'정산',risk:'위험',incident:'장애',audit:'감사'};
function admin(){
 const list=bills().filter(b=>b.auth);
 return `<section><div class="line"><h2>가맹점 운영 현황</h2><b>${roles[state.role]} · ${w.day}</b></div>
 <div class="line item"><b>순결제 ${money(list.reduce((v,b)=>v+b.price-b.refund,0))}</b><b>환불 ${money(list.reduce((v,b)=>v+b.refund,0))}</b><b>보류 ${list.filter(b=>b.hold&&b.state!=='void').length}건</b><b>대기 ${w.requests.filter(r=>r.state==='waiting').length}건</b></div>
 <div class="row tools"><select id="cat" aria-label="내역 구분">${opts(cats,category)}</select><input type="search" id="find" value="${esc(search)}" placeholder="거래 번호, 매장, 일자 검색" aria-label="내역 검색"><select id="filter" aria-label="상태 필터"></select></div>
 <div id="grid"></div></section>${queue()}`
}
function grid(){
 const list=bills(),rows={
 pay:()=>list.map(b=>[kind[b.state],shops[b.shop],b.id,money(b.gross),when(b.created),btn('bill','상세',b.id)]),
 refund:()=>list.flatMap(b=>(b.refunds||[]).map(r=>['환불',shops[b.shop],r.id,money(r.amount),when(r.at),btn('bill','원거래',b.id)])),
 merchant:()=>w.settlements.map(s=>[cycles[w.policies[s.shop].cycle],shops[s.shop],s.shop,money(s.total),w.day,btn('tab','정산','settle')]),
 wallet:()=>w.journal.map(j=>[kind[j.kind],'잔액',j.ref,money(j.balance),when(j.at),'#'+j.no]).reverse(),
 journal:()=>w.journal.flatMap(j=>j.lines.map(([k,n])=>[n>0?'차변':'대변',accounts[k],j.ref,money(Math.abs(n)),when(j.at),'#'+j.no])).reverse(),
 batch:()=>w.batches.map(b=>['지급',shops[b.shop],b.id,money(b.amount),b.day,b.count+'건']),
 risk:()=>w.incidents.map(i=>[kind[i.state],shops[w.bills[i.ref].shop],i.ref,i.score+'점',when(i.at),btn('bill','상세',i.ref)]),
 incident:()=>w.audit.filter(a=>['failure','declined','resend'].includes(a.kind)).map(a=>[kind[a.kind],a.actor,a.ref,'기록',when(a.at),btn('audit','이력',w.audit.indexOf(a))]),
 audit:()=>w.audit.map((a,i)=>[kind[a.kind],a.actor,a.ref||'—','#'+(i+1),when(a.at),btn('audit','전후 비교',i)]).reverse()
 }[category]();
 const kinds=Object.fromEntries(rows.map(r=>[r[0],r[0]]));if(!Object.hasOwn(kinds,filter))filter='';
 html('filter',opts({'':'전체 상태',...kinds},filter));
 const matched=rows.filter(r=>(!filter||r[0]===filter)&&r.slice(0,5).join(' ').toLowerCase().includes(search.toLowerCase()));
 const pages=Math.ceil(matched.length/8)||1;page=Math.max(0,Math.min(page,pages-1));
 html('grid',table(['구분','대상','번호','값','시각·영업일','내역'],matched.slice(page*8,page*8+8))+`<div class="line" id="pager">${btn('prev','이전','',!page?'disabled':'')}<span>${matched.length}건 · ${page+1} / ${pages}</span>${btn('next','다음','',page+1===pages?'disabled':'')}</div>`)
}
document.addEventListener('input',e=>{
 if(e.target.id==='upto')html('sums',replay(num('upto')));
 if(e.target.id==='find'){search=val('find');page=0;grid()}
});
document.addEventListener('change',e=>{
 if(e.target.id==='cat'){category=val('cat');search=filter=$('find').value='';page=0;grid()}
 if(e.target.id==='filter'){filter=val('filter');page=0;grid()}
});
async function action(act,id){
 if(act==='close')return close();
 if(act==='copy'||act==='addr'){await navigator.clipboard.writeText(act==='copy'?val('qrLink'):state.code);if(act==='copy')close();return note('복사했습니다.')}
 if(act==='accept')return submit('join',{invite});
 if(act==='retry')return submit('',{},true);
 if(act==='lookup'){
   const cmd=pending(),r=await call({task:'receipt',lookup:cmd.token});
   if(!r.result)return note('확정 내역이 없습니다. 동일한 요청으로만 다시 확인하세요.',true);
   localStorage.removeItem(pendingKey);sessionStorage.removeItem(pendingKey);waitPanel();await sync(true);return note(kind[r.result.kind]+' 처리 내역을 확인했습니다.')
 }
 if(!w)return;
 if(act==='tab')return go(id);
 if(act==='new')return newBill();
 if(act==='charge'||act==='send')return modal(act==='send'?'가상 송금':'가상 충전',(act==='send'?'<label>받는 지갑 주소<input id="peer" autocomplete="off" maxlength="16" placeholder="주소 16자리"></label>':'<p>실제 출금 없이 이 지갑에 충전합니다.</p>')+field('amount','금액 (원)',act==='send'?3000:30000)+primary('amount',kind[act]+'하기',act));
 if(act==='amount')return submit(id,{amount:num('amount'),peer:$('peer')?.value.trim()});
 if(act==='open')return submit('open');
 if(act==='prepare')return submit(act,{shop:val('shop'),amount:num('amount')});
 if(act==='link'){
   const order=Number(params.get('order')),ticket=params.get('ticket'),visit=sessionStorage.getItem(order?'squareKey':'ticketflow.visit.v1');
   if(!visit)throw Error('주문 또는 예매한 탭에서 열어 주세요.');
   return submit('prepare',{order,ticket,visit})
 }
 if(act==='bill')return showBill(id);
 if(act==='status'){const r=await call({task:'status',ref:id});lastApi={task:act,...r};await sync(true);showBill(id);$('error').textContent='최신 상태 · '+kind[r.bill.state];return}
 if(act==='qr')return share('다른 기기로 결제',base+'#bill='+state.code+'.'+id,'스캔한 사람의 지갑으로 결제합니다. 결제한 지갑에서 환불할 수 있습니다.');
 if(act==='scan'){
  const {bill:b}=await call({task:'bill',issuer,ref:qrRef});
  return modal(shops[b.shop]+' · '+money(b.gross),'<p>받은 청구서 · '+time(b.expires)+'까지</p>'+confirmFields(qrRef,true))
 }
 if(act==='approve'||act==='foreign')return submit('approve',{ref:id,issuer:act==='foreign'?issuer:undefined,method:val('method'),points:num('points'),coupon:!!$('coupon')?.checked,decline:$('decline').checked,lost:$('lost').checked,confirm:$('confirm').checked});
 if(act==='refund')return submit(w.bills[id].price>=50000?'propose':'refund',{ref:id,what:'refund',amount:num('amount')});
 if(act==='resend')return submit(act,{ref:id});
 if(act==='policy')return modal('정책 변경 요청',field('bp','수수료 (100 = 1%)',w.policies[id].bp,1000,0)+`<label>지급 주기<select id="cycle">${opts(cycles,w.policies[id].cycle)}</select></label>`+primary('rule','변경 요청',id));
 if(act==='rule')return submit('propose',{what:'policy',shop:id,cycle:val('cycle'),bp:num('bp')});
 if(act==='release'||act==='settle')return submit('propose',{what:act,...(act==='release'?{ref:id}:{shop:id})});
 if(act==='advance')return submit(act,{days:Number(id)});
 if(act==='race')return submit(act,{mode:id});
 if(act==='invite')return modal('담당자 초대','<p>초대 링크를 가진 사람이 장부에 접근합니다. 새 링크를 만들면 이전 초대는 만료됩니다.</p><label>권한<select id="grant"><option value="review">조회와 결재</option><option value="read">조회만</option></select></label>'+primary('issue','초대 링크 만들기'));
 if(act==='issue')return submit('invite',{role:val('grant')});
 if(act==='revoke')return submit(act,{peer:id});
 if(act==='detail')return modal('결재 근거',json(w.requests.find(r=>r.id===id)));
 if(act==='audit')return modal('변경 이력',json(w.audit[id]));
 if(['yes','no','fail'].includes(act))return submit('decide',{ref:id,yes:act!=='no',fail:act==='fail'});
 if(act==='prev'||act==='next'){page+=act==='prev'?-1:1;return grid()}
 if(act==='xlsx'||act==='pdf')return payReport(act,report(),w.day);
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(!b||busy)return;
 action(b.dataset.act,b.dataset.id).catch(e=>note(e.message,true))
});
async function boot(){
 waitPanel();
 if(invite&&target){setup();note('담당자 초대를 확인하세요.');return}
 await sync(true);setup();note(target?'위임 장부입니다. 승인자와 조회자의 권한은 서로 다릅니다.':'가상 거래 전용 · 개인 잔액과 익명 공동 거래를 확인하세요.')
}
boot().catch(disconnected);
setInterval(()=>{if(!invite||w)sync().catch(disconnected)},7000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&w)sync().catch(disconnected)});
})();
