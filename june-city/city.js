// 공동 도시. 단말은 확정 ACK를 받기 전까지 같은 명령을 IndexedDB에 보관한다.
'use strict';
const $=id=>document.getElementById(id),html=(id,v)=>$(id).innerHTML=v;
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const rng=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>v.toString(16).padStart(2,'0')).join('');
const key=localStorage['junepay.v1.'] ||= rng(32), API='https://qbaljcmwjk.execute-api.ap-southeast-2.amazonaws.com/square/v1';
const base=location.origin+'/june-city/',params=new URLSearchParams(location.search);
const channels={pos:'POS',kiosk:'키오스크',table:'테이블 QR',mobile:'모바일 앱',delivery:'배달',market:'외부 주문'};
const stages={reserved:'결제 대기',paid:'주방 접수',cooking:'조리 중',ready:'수령 대기',road:'배달 중',done:'전달 완료',expired:'예약 만료',cancel:'취소',supply:'입고',claim:'쿠폰 발급',practice:'미션 완료',draw:'쿠폰 경쟁 실험'};
const pages={city:'도시 · 주문',orders:'주문판',kds:'주방 KDS',hq:'본사 · 대사',data:'매출 · AI',member:'멤버십',game:'장애 게임',infra:'서버 실습'};
const regions={1:'서울',2:'부산',3:'대전',4:'제주'},extras=['기본','추가 옵션','세트'],methods={card:'모의 카드',wallet:'June Pay',bank:'가상 계좌'};
const won=v=>Number(v).toLocaleString('ko-KR')+'원',time=t=>new Date(t).toLocaleTimeString('en-GB',{timeZone:'Asia/Seoul',hour12:false});
const btn=(act,text,id='',cls='',disabled=false)=>`<button data-do="${act}" data-id="${esc(id)}" class="${cls}" ${disabled?'disabled':''}>${text}</button>`;
const primary=(a,t,i)=>btn(a,t,i,'primary');
const select=(id,dict,value,label)=>`<select id="${id}" aria-label="${label}">${Object.entries(dict).map(([k,v])=>`<option value="${esc(k)}" ${String(value)===k?'selected':''}>${esc(v)}</option>`).join('')}</select>`;
const table=(head,rows)=>`<div class="scroll"><table><thead><tr>${head.map(v=>'<th>'+v+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
const panel=(title,body)=>`<section class="panel"><h2>${title}</h2>${body}</section>`, actions=(...xs)=>'<div class="actions">'+xs.join('')+'</div>';
const metrics=xs=>'<div class="metrics">'+xs.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('')+'</div>';
const tag=x=>'<span class="tag">'+x+'</span>',obj=x=>'<pre>'+esc(JSON.stringify(x,null,2))+'</pre>';
const onHome=()=>location.hash.slice(1),val=id=>$(id)?.value,number=id=>Number(val(id)),checked=id=>!!$(id)?.checked;
let view='city',w,menu=[],town,lab,actual=[],profile={},pipe={},live=false,rev=1,offset=0,pause=sessionStorage.cityOffline==='1',busy=false,reading=0,queue=[],connected=false;
let channel=Object.hasOwn(channels,params.get('channel'))?params.get('channel'):'pos',seat=Math.max(1,Math.min(20,parseInt(params.get('table'))||1)),region=1,method='card',cart={},term='',measured=[],mode='all',searchIndex,award=null;
let access=localStorage.cityAccess||'',member=null,review,db;
const now=()=>Date.now()+offset;
const token=()=>rng(16);
function message(text,err=false){$('msg').textContent=text;$('msg').className=err?'warn':'';if($('dialog').open)$('error').textContent=err?text:''}
function popup(t,body){$('title').textContent=t;html('detail',body);$('error').textContent='';$('dialog').showModal()}
function share(url,caption){const q=qrcode(0,'M');q.addData(url);q.make();popup(caption,q.createSvgTag(4,4)+'<textarea readonly id="url">'+esc(url)+'</textarea>'+actions(primary('copy','링크 복사')))}
function hide(){$('dialog').close()}
function database(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('june-city',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('box');
  req.onerror=()=>reject(req.error);req.onsuccess=()=>resolve(req.result)
 })
}
function store(method,...args){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('box',method.startsWith('get')?'readonly':'readwrite');
  const r=tx.objectStore('box')[method](...args);
  tx.oncomplete=()=>resolve(r.result);tx.onabort=()=>reject(tx.error)
 })
}
async function call(data){
 const t=performance.now(),r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12500),body:JSON.stringify({op:'city',key,...data})});
 const body=await r.json();
 measured=measured.concat({task:data.task,ms:Math.round(performance.now()-t),at:now(),status:r.status}).slice(-60);
 if(!r.ok)throw Object.assign(Error(body.reason||'서버 응답을 확인하세요.'),{status:r.status});
 return body
}
function indicator(){
 $('online').className=connected&&!pause?'ok':'bad';
 $('online').textContent=(pause?'단말 중지':connected?'연결됨':'재연결')+' · 대기 '+queue.length;
 $('pending').hidden=!queue.length;
 if(queue.length)html('pending',`<b>단말에 저장된 요청 ${queue.length}건</b>　${queue[0].error?esc(queue[0].error):'서버 승인 결과를 확인하세요.'}${actions(btn('check','ACK 조회'),btn('drain','동일 키로 동기화'),queue[0].error?btn('drop','거절된 요청 정리'):'')}`)
}
async function sync(force=false){
 if(pause||(!force&&(busy||document.hidden)))return;
 const stamp=++reading;
 const response=await call({task:'state',rev:force?undefined:w?.rev,day:w?.day});
 if(stamp!==reading)return;
 connected=true;offset=response.now-Date.now();pipe=response.pipe;live=response.live;
 if(response.board){
  w=response.board;menu=response.menu;profile=response.profile;rev=response.catalog;
  await store('put',{board:w,menu,profile,rev},'state');
  if(view==='city'&&$('products'))paintHome();else if(view==='ops')CityOps.changed();else draw()
 }else if(view==='infra'||view==='data'||view==='member')monitor();
 indicator()
}
async function getLab(){
 const data=await call({task:'lab'});lab=data.lab;actual=data.actual;return data
}
async function send(task,fields={},lose=false){
 if(busy)return;
 if(queue.length&&!(task==='order'&&(pause||!connected)))throw Error('먼저 확인 대기 중인 요청을 처리하세요.');
 if((pause||!connected)&&task!=='order')throw Error('연결 후 진행하세요. 오프라인은 모의 카드 주문만 저장합니다.');
 if(queue.length>=16)throw Error('단말 대기 한도입니다. 연결 후 동기화하세요.');
 const cmd={task,token:token(),at:now(),...fields};
 if((pause||!connected)&&(cmd.method!=='card'||cmd.coupon))throw Error('오프라인에서는 쿠폰 없이 모의 카드만 선택하세요.');
 busy=true;
 try{
  const rec={cmd,attempt:0,session:key.slice(-12)};
  await store('put',rec,cmd.token);queue.push(rec);indicator();
  if(task==='order'||task==='reserve'){cart={};term='';if(view==='city')pos()}
  if(pause||!connected){hide();message('단말 저장 완료 · 미승인 주문입니다. 연결 후 동기화하세요.');return}
  return await flush(lose)
 }finally{busy=false;indicator()}
}
async function erase(rec){
 await store('delete',rec.cmd.token);queue=queue.filter(v=>v.cmd.token!==rec.cmd.token)
}
async function flush(lose=false){
 let result;
 for(const rec of [...queue]){
  const cmd=rec.cmd;
  if(rec.session!==key.slice(-12))throw Error('원래 지갑으로 다시 연결하세요.');
  if(rec.error)throw Error(rec.error);
  if(rec.attempt>0){
   const receipt=await call({task:'receipt',lookup:cmd.token});
   if(receipt.result){result=receipt.result;await erase(rec);continue}
  }
  rec.attempt++;await store('put',rec,cmd.token);
  try{
   result=await call({...cmd,...(cmd.coupon||cmd.task==='claim'?{access}:{})});
   if(lose)throw Error('ACK 유실 실습')
  }catch(e){
   if(e.status>=400&&e.status<500&&e.status!==408&&e.status!==429){
    rec.error=e.message;
    if(cmd.task==='order'||cmd.task==='reserve'){
     await store('put',rec,cmd.token);
    }else await erase(rec)
   }else{
    rec.retry=Date.now()+Math.min(60000,1000*2**rec.attempt);await store('put',rec,cmd.token);
    hide();message('응답 미확정 · 대기함에서 원요청을 조회하세요.',true);return
   }
   throw e
  }
  await erase(rec)
 }
 hide();
 if(result?.task==='practice'||['hq','game'].includes(view))await getLab();
 await sync(true);
 if(['hq','game','infra','member'].includes(view))draw();
 if(result?.task==='close')popup('내 단말 정산 확인','<p>최근 대사 '+result.count+'건 · 순액 '+won(result.net)+'</p>');
 if(result?.proof)share(base+'#review='+[result.target,result.proof,result.rev,result.i].join('.'),'다른 담당자에게 검토 요청');
 message(result?.no?'#'+result.no+' · '+stages[result.state]+' 확인':result?.rank?'쿠폰 발급 순번 '+result.rank+'번':'서버 처리 결과를 확인했습니다.');
 return result
}
async function drain(){
 if(busy||!queue.length||pause)return;busy=true;
 try{await flush()}finally{busy=false;indicator()}
}
function lost(){connected=false;live=false;indicator();message('연결이 끊겼습니다. 화면은 마지막 조회 결과입니다.',true)}
function draw(){
 html('nav',Object.entries(pages).map(([id,t])=>`<a href="#${id}" ${view===id?'aria-current="page"':''}>${t}</a>`).join(''));
 $('stage').hidden=view!=='city';
 if(view!=='ops')CityOps.close();
 if(!w)return;
 if(view==='city'){html('work','');pos();paintHome()}
 else if(view==='orders'||view==='kds')html('work',orders());
 else if(view==='ops')CityOps.open().catch(fail);
 else html('work',desk(view));
 if(view==='infra'||view==='data'||view==='member')monitor()
}
function go(page){if(location.hash==='#'+page)route();else location.hash=page}
async function route(){
 const hash=onHome();
 if(hash.startsWith('review=')){
  const [target,proof,v,i]=hash.slice(7).split('.');
  review={target,proof,labRev:Number(v),i:Number(i),action:'allow'};
  history.replaceState(null,'',base+'#hq')
 }
 view=onHome().startsWith('ops')?'ops':Object.hasOwn(pages,onHome())?onHome():'city';
 if(['hq','game','infra'].includes(view)&&connected)await getLab();
 draw();window.scrollTo(0,0);
 if(review)popup('격리 대사 승인','<p>합성 주문 '+(1001+review.i)+'번의 중복 또는 취소 불일치를 바로잡습니다. 실제 결제는 변경되지 않습니다.</p>'+primary('allow','검토 후 승인'))
}
function paintHome(){
 if(!town)town=window.juneTown();
 town?.show(w,live);
 const last=w.events[0];
 html('ticker',last?`<b>${last.order?'#'+last.order:'도시'}</b>${channels[last.channel]||''} ${stages[last.state]||last.state} · ${time(last.at)}`:'<b>첫 주문</b> 메뉴를 선택하고 주방에서 확인해 보세요.');
 html('summary',metrics([['오늘 순매출',won(w.net)],['결제 완료',w.count+'건'],['조리 대기',w.orders.filter(x=>x.state==='paid').length+'건']])+actions(btn('jump','주문하기','','primary jump'),btn('off',pause?'연결 복구':'오프라인 실습'),btn('tab','호출 화면','orders'),btn('tab','주방 보기','kds'))+'<small>단말 저장은 결제가 아닙니다. 복구 시 같은 번호로 승인 여부를 확인합니다.</small>');
 products()
}
function pos(){
 $('stage').classList.toggle('focus',channel==='kiosk');
 html('pos',`<div class="bar"><h2>${channel==='kiosk'?'셀프 주문':channel==='table'?seat+'번 테이블':channel==='delivery'?'배달 접수':channel==='market'?'외부 주문 연동':channel==='mobile'?'모바일 주문':'주문 단말'}</h2>${select('channel',channels,channel,'판매 채널')}</div>
 <div class="actions">${select('area',regions,region,'지역')}${select('seat',Object.fromEntries(Array.from({length:20},(_,i)=>[i+1,(i+1)+'번 테이블'])),seat,'테이블')}${btn('tableQR','테이블 QR')}</div>
 ${['delivery','market'].includes(channel)?'<small>외부 주문 항목을 SKU·수량·옵션으로 변환합니다. 배달 주문은 준비 후 배달 단계를 거칩니다.</small>':''}
 <input type="search" id="find" value="${esc(term)}" aria-label="메뉴 검색" placeholder="메뉴, 재료, 초성 검색">
 <div class="products" id="products"></div><div id="basket"></div>
 <div class="bar line"><b>결제 수단</b>${select('method',methods,method,'결제 수단')}</div>
 ${profile.day===w.day&&!profile.used?'<label><input type="checkbox" id="coupon">멤버십 1,000원 할인</label>':''}
 <details><summary>결제 확인 및 통신 실습</summary><label><input id="confirm" type="checkbox">위험 거래 추가 확인 · 금액과 매장을 확인했습니다.</label><label><input id="lose" type="checkbox">서버 반영 후 ACK 유실</label></details>
 <div class="actions">${btn('reserve','재고만 예약')}${primary('order','가상 결제')}</div>`);
 products();basket()
}
function products(){
 if(!$('products'))return;
 const chosen=searchItems(term);
 html('products',chosen.map(i=>{
  const [name,price]=menu[i];return btn('add',`<b>${name}${cart[i]?' × '+cart[i].qty:''}</b><small>${won(price)} · 재고 ${w.stock[i]}</small>`,i,cart[i]?'picked':'',w.stock[i]===0)
 }).join('')||'<small>일치하는 메뉴가 없습니다.</small>')
}
function basket(){
 let total=0;
 html('basket',Object.entries(cart).map(([i,v])=>{
  total+=v.qty*(menu[i][1]+[0,500,2500][v.extra]);
  return `<div class="bar line"><strong>${menu[i][0]}</strong>${select('option'+i,['기본','추가 +500','세트 +2,500'],v.extra,'옵션')}<div class="row">${btn('minus','−',i)}${v.qty}${btn('add','+',i)}</div></div>`
 }).join('')+`<div class="bar line"><b>합계</b><strong>${won(Math.max(0,total-(checked('coupon')?1000:0)))}</strong></div>`)
}
function purchase(task){
 const items=Object.entries(cart).map(([i,v])=>[Number(i),v.qty,v.extra]);
 if(!items.length)throw Error('메뉴를 선택하세요.');
 const data={channel,table:seat,region,method,catalog:rev,confirm:checked('confirm'),coupon:checked('coupon')};
 if(['delivery','market'].includes(channel))data.lines=items.map(([sku,count,extra])=>({sku,count,extra}));else data.items=items;
 return send(task,data,checked('lose'))
}
function orders(){
 const cooking=view==='kds';
 const list=w.orders.filter(o=>cooking?['paid','cooking','ready','road'].includes(o.state):mode==='all'||(mode==='mine'?o.mine:o.state==='ready'));
 const top=`<div class="bar"><h2>${cooking?'주방 작업대':'공동 주문판'}</h2>${cooking?tag(list.length+'건'):select('scope',{all:'전체 주문',mine:'내 주문',ready:'고객 호출'},mode,'조회 범위')}</div>`;
 return `<section class="panel">${top}<p>${cooking?'다른 방문자가 접수한 주문도 처리할 수 있습니다.':'재고 예약은 5분 동안 유지됩니다. 주문자는 조리 전에만 취소할 수 있습니다. <a href="#ops-trace">주문별 처리 내역</a>'}</p>
 <div class="tiles">${list.map(o=>{
 const next={paid:'조리 시작',cooking:'준비 완료',ready:o.channel==='delivery'?'배달 출발':'전달 완료',road:'배달 완료'}[o.state];
 return `<article><div class="bar"><h3>#${o.no} · ${o.table}번</h3>${tag(stages[o.state])}</div><p>${o.mine?'내 주문 · ':''}${channels[o.channel]} · ${regions[o.region]} · ${time(o.created)}</p>
 ${o.items.map(([i,n,x])=>`<div>${menu[i][0]} ${extras[x]} × ${n}</div>`).join('')}
 <b>${won(o.amount)}</b>
 ${actions(next?primary(o.state==='road'?'arrive':'next',next,o.id):'',o.mine&&o.state==='reserved'?btn('confirm','결제하기',o.id):'',o.mine&&['reserved','paid'].includes(o.state)?btn('cancel','취소',o.id):'')}
 <details><summary>진행 이력</summary>${o.history.map(([s,t])=>'<small>'+time(t)+' · '+stages[s]+'</small>').join('')}</details></article>`
 }).join('')||'<p>해당 주문이 없습니다.</p>'}</div>
 ${actions(btn('tab','도시로 돌아가기','city'),btn('tab',cooking?'주문판':'주방 보기',cooking?'orders':'kds'))}</section>`
}
async function act(a,id){
 if(a==='dismiss'){review=null;return hide()}
 if(a==='copy'){await navigator.clipboard.writeText(val('url'));hide();return message('링크를 복사했습니다.')}
 if(a==='share'||a==='tableQR')return share(base+(a==='share'?'':'?channel=table&table='+seat),'기본 상권 참여 · '+(a==='share'?'초대':seat+'번 테이블'));
 if(a==='rotate')return town?.rotate();
 if(a==='jump')return $('pos').scrollIntoView({behavior:'smooth'});
 if(a==='tab')return go(id);
 if(a==='place'){
  if(id==='bank'){location.href='/june-pay/';return}
  if(['pos','market'].includes(id)){channel=id;if(view!=='city')return go('city');pos();return $('pos').scrollIntoView()}
  return go(id==='supply'?'data':id)
 }
 if(a==='off'||a==='sync'){
  pause=a==='off'?!pause:false;sessionStorage.cityOffline=pause?'1':'0';indicator();
  if(pause){message('단말 연결을 중지했습니다. 주문은 브라우저에만 저장합니다.');return draw()}
  await sync(true);await drain();return message(queue.length?'대기함을 확인하세요.':'연결과 동기화를 마쳤습니다.')
 }
 if(a==='check'){
  const rec=queue[0],data=await call({task:'receipt',lookup:rec.cmd.token});
  if(!data.result)return message('확정 ACK가 없습니다. 동일 번호로 동기화하세요.',true);
  await erase(rec);indicator();await sync(true);return message('원요청 확인 완료 · 중복 전송 없음')
 }
 if(a==='drop'&&queue[0]?.error){await erase(queue[0]);indicator();return message('거절 내역을 정리했습니다. 재고와 금액을 확인하고 새로 주문하세요.')}
 if(a==='drain'){pause=false;sessionStorage.cityOffline='0';await sync(true);return drain()}
 if(a==='add'||a==='minus'){
  if(a==='add'&&Object.values(cart).reduce((s,x)=>s+x.qty,0)>=6)throw Error('주문당 최대 6개입니다.');
  const v=cart[id]||={qty:0,extra:0};v.qty+=a==='add'?1:-1;if(!v.qty)delete cart[id];products();return basket()
 }
 if(a==='order'||a==='reserve')return purchase(a);
 if(['next','cancel','confirm','arrive','settleOrder'].includes(a)){
  const o=w.orders.find(x=>x.id===id);
  if(a==='confirm')return popup('예약 결제 · '+won(o.amount),select('payment',methods,method,'결제 수단')+'<label><input type="checkbox" id="risk">위험 거래 추가 확인</label>'+primary('settleOrder','가상 결제',id));
  return send(a==='settleOrder'?'confirm':a,{id,stage:o.state,method:val('payment'),confirm:checked('risk')})
 }
 return handleDesk(a,id)
}
function fail(e){message(e.message,true)}
document.addEventListener('click',e=>{const b=e.target.closest('[data-do]');if(!b||busy)return;act(b.dataset.do,b.dataset.id).catch(fail)});
document.addEventListener('input',e=>{if(e.target.id==='find'){term=e.target.value;products()}});
document.addEventListener('change',e=>{
 const id=e.target.id;
 if(id==='seat'){seat=number(id);if(channel==='table')pos()}
 if(id==='area')region=number(id);
 if(id==='method')method=val(id);
 if(id==='channel'){channel=val(id);pos()}
 if(id==='scope'){mode=val(id);draw()}
 if(id==='coupon')basket();
 if(id.startsWith('option')){cart[id.slice(6)].extra=number(id);basket()}
 if(id==='storeFilter')showStores();
});
window.addEventListener('hashchange',()=>route().catch(fail));
window.addEventListener('offline',lost);window.addEventListener('online',()=>{if(!pause)sync(true).then(drain).catch(lost)});
async function boot(){
 db=await database();queue=(await store('getAll')).filter(x=>x.cmd).sort((a,b)=>a.cmd.at-b.cmd.at);
 const saved=await store('get','state');
 if(saved){w=saved.board;menu=saved.menu;profile=saved.profile;rev=saved.rev}
 if(access)try{member=await call({task:'member',access})}catch{access=''}
 try{await sync(true);message(pause?'오프라인 단말 · 임시 저장 중':'가상 거래 전용 · 주문 채널을 골라 메뉴를 담아 보세요.')}catch{lost()}
 indicator();await route();
 if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>message('오프라인 페이지 보관을 확인하세요.',true))
}
boot().catch(fail);
setInterval(async()=>{
 if(document.hidden||pause||busy)return;
 try{
  const old=connected;await sync();
  if(!old)message('연결이 복구됐습니다.');
  if(queue[0]&&!queue[0].error&&queue[0].retry<=Date.now()&&queue[0].attempt<4)await drain()
 }catch{lost()}
},6000);
