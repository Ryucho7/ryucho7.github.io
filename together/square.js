// 공개 공동 매장. 브라우저는 서버가 확정한 버전만 그리며 미확정 주문은 같은 키로만 조회·재전송한다.
'use strict';
(()=>{
 const $=id=>document.getElementById(id),all=q=>[...document.querySelectorAll(q)];
 const api='https://qbaljcmwjk.execute-api.ap-southeast-2.amazonaws.com/square/v1';
 const stream='wss://8ajm9oycj6.execute-api.ap-southeast-2.amazonaws.com/live';
 let key=sessionStorage.squareKey ||= Town.code()+Town.code();
 const initialTopic=new URLSearchParams(location.search).get('ops');
 const direct=new URLSearchParams(location.search).get('fleet')==='1';
 const role={guest:'손님',cashier:'카운터',kitchen:'주방',rider:'배달 기사',hq:'본사',dev:'개발자'};
 const place=['창구','입구','테라스','거리'];
 const stage={placed:'접수 대기',accepted:'접수 완료',cooking:'준비 중',ready:'수령 대기',dispatch:'배차 대기',road:'배달 중',done:'전달 완료',void:'취소'};
 const task={placed:['cashier','접수하기'],accepted:['kitchen','준비 시작'],cooking:['kitchen','준비 완료'],
   ready:['cashier','전달 완료'],dispatch:['rider','배차 받기'],road:['rider','배달 완료']};
 const money=n=>n.toLocaleString('ko-KR')+'원',sum=xs=>xs.reduce((a,b)=>a+b,0);
 const clock=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'});
 const time=t=>clock.format(t);
 const carts=Town.menus.map(()=>[1,0,0,0,0,0]);
 let w,me,cafe,tab=initialTopic?'ops':direct?'data':'shop',scene='',busy=false,pending=JSON.parse(sessionStorage.squarePending||'null');
 let ws,joined=false,stopped=false,attempt=0,reconnect,beat,timeout,poll,fetching,again=false;
 let offset=0,latency=0,monitor=false,lastSync=0,analyzing=false,toast;
 const now=()=>Math.round(performance.now()+offset);
 const ready=()=>!!me&&joined&&!busy&&!pending;
 const show=msg=>{clearTimeout(toast);$('notice').textContent=msg;toast=setTimeout(()=>$('notice').textContent='',6500)};
 const html=(id,s)=>{const e=$(id);if(e.innerHTML!==s)e.innerHTML=s};
 const line=(a,b)=>`<div class="line row"><span>${a}</span><b>${b}</b></div>`;
 const remaining=t=>`<span data-until="${t}"></span>`;
 const press=(attr,value)=>all('[data-'+attr+']').forEach(b=>b.setAttribute('aria-pressed',b.dataset[attr]===String(value)));
 const lab=window.setupPipeline({$,html,money,time,line,stage,request,refresh,ready,show,move,
   current:()=>({w,me,tab,cafe})});
 const fleet=window.setupFleet({$,time,money,direct,current:()=>({cafe,tab}),screen:lab.screen,leave:()=>{lab.leave();monitor=false}});
 const ops=window.setupOps({$,html,money,time,stage,request,refresh,ready,show,move,select,lab,now,initialTopic,
   current:()=>({cafe,w,me,tab,latency})});
 function tick(){
   all('[data-until]').forEach(e=>e.textContent=Math.max(0,Math.ceil((e.dataset.until-now())/1000))+'초');
   if(scene==='road'&&cafe){
     const o=road();
     if(o)cafe.ride(640*o.shop+390*Math.min(1,Math.max(0,(now()-o.at)/(o.due-o.at))));
   }
 }
 function road(){return w.orders.find(o=>o.stage==='road'&&o.shop===me.shop)}
 function street(){
   const ride=tab==='board'&&road();
   const next=ride?'road':tab==='ops'?'data':['book','data'].includes(tab)?tab:'store'+me.shop;
   $('walk').hidden=!next.startsWith('store');
   $('sceneNote').hidden=!$('walk').hidden;
   $('sceneNote').textContent=ride?'배달 중 · #'+ride.no:tab==='book'?'본사 · 오늘 매출':'데이터센터 · 실시간 현황';
   if(!cafe)return;
   if(tab!=='ops')cafe.operations(null);
   if(next!==scene){
     cafe.liveFloor(null);
     cafe.headquarters($('walk').hidden,$('walk').hidden,tab==='data'||tab==='ops',!!ride);
     if(!$('walk').hidden)cafe.store(me.shop);
     scene=next;
   }
   cafe.visitors(w.people);
   const rows=w.orders.filter(o=>o.shop===me.shop&&o.stage!=='void').map(o=>({
     ...o,id:String(o.no),number:o.no,qty:sum(o.items),auto:false,shared:true,
     step:({placed:0,accepted:1,cooking:1,ready:2,dispatch:2,road:3,done:3})[o.stage]}));
   cafe.events(rows,w.now,[]);
   if(tab==='book')cafe.salesBoard(money(w.days[w.day][me.shop].gross));
   if(tab==='data')fleet.paint();
   if(tab==='ops')ops.paint();
 }
 try{cafe=createCafe($('world'))}catch(e){$('over').hidden=false;console.warn(e.message)}
 function cart(){
   const s=me.shop,items=carts[s],count=sum(items);
   if($('dishes').dataset.shop!==String(s)){
     $('dishes').dataset.shop=s;
     $('dishes').innerHTML=Town.menus[s].map(([name,price],i)=>`<div class="line row">
       <div><b>${name}</b><br><small>${money(price)} · <span id="stock${i}"></span></small></div>
       <div class="step"><button data-minus="${i}" aria-label="${name} 빼기">−</button>
       <b id="qty${i}"></b><button data-plus="${i}" aria-label="${name} 추가">+</button></div></div>`).join('');
   }
   const blocked=!ready()||me.role!=='guest';
   items.forEach((n,i)=>{
     $('stock'+i).textContent=w.stock[s][i]?'남은 수량 '+w.stock[s][i]:'품절';
     $('qty'+i).textContent=n;
     document.querySelector('[data-minus="'+i+'"]').disabled=blocked||!n;
     document.querySelector('[data-plus="'+i+'"]').disabled=blocked||n>=w.stock[s][i]||count>=6;
   });
   $('submit').disabled=blocked||!count||items.some((n,i)=>n>w.stock[s][i]);
   $('delivery').disabled=blocked;
   $('submit').textContent=money(sum(items.map((n,i)=>n*Town.menus[s][i][1])))+' 주문하기';
   const first=w.line[0],mine=w.line.find(v=>v.mine);
   html('wait',s?`<h2>식당 대기 · ${w.line.length}팀</h2>${mine?'내 순번 '+mine.no+'번 · '+remaining(mine.until)+' 후 만료':
    me.role==='guest'?'<button data-action="wait">대기 등록 · 5분간 유효</button>':''}
    ${first&&me.role==='cashier'?`<button data-action="call" data-no="${first.no}">${first.no}번 ${first.name} 호출</button>`:''}`:'');
 }
 function order(o){
   const current=o.shop===me.shop,t=task[o.stage],can=t&&current&&t[0]===me.role&&(o.stage!=='road'||o.assigned||o.rider==='자동');
   const attrs=`data-no="${o.no}" data-stage="${o.stage}"`;
   const desc=o.items.map((n,i)=>n?Town.menus[o.shop][i][0]+' × '+n:'').filter(Boolean).join(', ');
   return `<article class="order" id="o${o.no}"><div class="row"><b>#${o.no} · ${Town.stores[o.shop]}${o.mine?' · 내 주문':''}</b><em>${stage[o.stage]}</em></div>
   <p>${desc} · ${money(o.sum)}</p><small>${o.name} · ${o.delivery?'배달':'매장 수령'} · ${time(o.created)}</small>
   ${t?`<small>${o.rider||role[t[0]]} 담당 · ${remaining(o.due)} 후 자동 처리</small>`:''}
   ${can?`<button class="primary" data-action="next" ${attrs}>${t[1]}</button>`:''}
   ${current&&o.mine&&o.stage==='placed'?`<button data-action="cancel" ${attrs}>주문 취소</button>`:''}
   ${!current&&t?`<button data-switch="${o.shop}">${Town.stores[o.shop]}로 이동</button>`:''}
   ${o.mine&&o.stage==='done'?`<p><a href="/june-pay/?order=${o.no}">June Pay 가상 결제 →</a></p>`:''}
   <button data-trace="${o.no}">주문 흐름 추적 →</button>
   <details><summary>처리 이력</summary>${o.history.map(([at,s,a])=>`<small>${time(at)} · ${stage[s]} · ${a}</small>`).join('')}</details></article>`;
 }
 function board(){
   const stamp=[w.rev,me.n,me.shop,me.role].join('-');
   if($('orders').dataset.stamp===stamp)return;
   $('orders').dataset.stamp=stamp;
   // 식당 카운터는 주문을 처리하는 자리에서 대기 손님도 바로 호출한다.
   const first=w.line[0];
   html('calls',me.shop===1&&first?`<div class="line row"><b>식당 대기 ${w.line.length}팀 · ${first.no}번 ${first.name}</b>
     ${me.role==='cashier'?`<button data-action="call" data-no="${first.no}">호출하기</button>`:remaining(first.until)}</div>`:'');
   const open=all('#orders details[open]').map(e=>e.parentNode.id);
   const focus=document.activeElement,container=focus.closest('.order')?.id;
   html('orders',[...w.orders.filter(o=>o.due),...w.orders.filter(o=>!o.due)].map(order).join('')||
     '<p class="line">첫 주문을 기다리고 있어요. 손님으로 메뉴를 골라 보세요.</p>');
   open.forEach(id=>{if($(id))$(id).querySelector('details').open=true});
   if(container&&!focus.isConnected)$(container)?.querySelector('summary')?.focus({preventScroll:true});
 }
 function book(){
   const s=me.shop,d=w.days[w.day],a=d[s];
   html('sales',`<div class="amount"><b>${Town.stores[s]} · 전달 ${a.count}건</b>
     <div class="big">${money(a.gross)}</div><small>수수료 ${money(a.fee)} · 정산 ${money(a.gross-a.fee)}</small></div>`+
     line('두 매장 합계',money(d[0].gross+d[1].gross)));
   html('stocks',w.stock[s].map((n,i)=>{
     const due=w.supply[s][i];
     return line(Town.menus[s][i][0]+(due?'<br><small>입고까지 '+remaining(due)+'</small>':''),
       n+'개'+(due&&me.role==='hq'?` <button data-action="receive" data-slot="${i}" data-due="${due}">입고</button>`:''));
   }).join(''));
   html('days',Object.keys(w.days).sort().reverse().map(day=>{
     const r=w.days[day][s];
     return line(day+(day===w.day?' · 영업 중':' · 마감'),r.count+'건 · '+money(r.gross-r.fee));
   }).join(''));
 }
 function data(){
   fleet.update();
   lab.render();
   const c=w.counts,m=w.machine;
   html('metrics',line('WebSocket',joined?'연결됨 · v'+w.rev:'재연결 중')+line('조회 왕복 / Lambda 처리',latency+' / '+w.lambdaMs+' ms')+
     line('누적 주문 / 전달 / 취소',c.orders+' / '+c.completed+' / '+c.cancels)+line('자동 처리',c.auto+'회'));
   html('events',w.log.slice(0,20).map(l=>line(time(l.at)+' · '+l.actor,(l.no?'#'+l.no+' ':'')+(stage[l.text]||l.text))).join(''));
   const x=m?.sample;
   if(m?.state==='idle'||m?.state==='disabled')monitor=false;
   html('machine',!m?'상태 확인 중':`<div class="amount"><b>${({idle:'분석 대기',starting:'측정값 대기 중',running:'분석 중',disabled:'준비 중'})[m.state]}</b>
     <small>오늘 남은 시작 횟수 ${m.left??0}회</small>
     ${m.until>w.now?`<small>종료 예정 ${time(m.until)} · 최대 ${time(m.hard)} KST</small>`:''}
     ${x?.at?`<small>${time(x.at)} 측정 · v${x.rev} 기준</small><p>부하 ${x.load} · 메모리 ${x.memory}% · 가동 ${x.uptime}초</p>
     <small>최근 전달 ${x.count}건 · 매출 ${money(x.gross)} · 정산 ${money(x.net)}</small>`:''}</div>`);
   $('start').hidden=monitor;
   $('start').disabled=!m||!ready()||me.role!=='dev'||analyzing||m.state==='disabled'||(m.state==='idle'&&!m.left);
   $('start').textContent=me.role!=='dev'?'개발자 역할에서 시작할 수 있어요':m?.until>w.now?'분석에 참여하기':'실시간 분석 시작';
   $('leave').hidden=!monitor;
 }

 function render(){
   $('people').textContent=joined&&me?me.name+' · '+w.people.length+'명':'연결 중';
   $('people').classList.toggle('live',!!me&&joined);
   $('shop').disabled=$('role').disabled=!ready();
   $('retry').hidden=!pending||busy;
   $('again').disabled=!joined||busy;
   all('[data-pos]').forEach(b=>b.disabled=!ready());
   if(!w||!me)return;
   document.body.dataset.shop=me.shop;
   $('role').value=me.role;$('shop').value=me.shop;
   press('tab',tab);press('pos',me.pos);
   for(const t of ['shop','board','book','data','ops'])$(t+'Tab').hidden=tab!==t;
   $('intro').textContent=({
     shop:me.role==='guest'?'한 번에 6개까지 고르세요. 주문하면 모두의 주문판에 표시됩니다.':'주문하려면 역할을 손님으로 바꾸세요.',
     board:'두 매장의 주문을 함께 봅니다. 담당자가 없으면 자동으로 진행합니다.',
     book:w.day+' · 한국시간 기준으로 전달을 마친 주문을 집계합니다.',
     ops:'주문 추적은 공동 매장을 읽고, 결제와 장애 실험은 별도 데이터를 씁니다.',
     data:'시드니 리전 · '+time(w.now)+' KST 기준'
   })[tab];
   html('roster',w.people.map(p=>line(p.name+(p.me?' (나)':'')+' · '+role[p.role],Town.stores[p.shop]+' · '+place[p.pos])).join(''));
   ({shop:cart,board,book,data,ops:ops.render})[tab]();
   all('[data-action],[data-switch]').forEach(b=>b.disabled=!ready());
   street();tick();
 }
 function select(t){
   tab=t;
   if(t!=='data'){monitor=false;if(t!=='ops')lab.leave()}
   $('desk').scrollTop=0;render();
   if(t==='data'||t==='ops')refresh();
 }
 async function request(op,more={}){
   const res=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,key,...more}),signal:AbortSignal.timeout(12000)});
   const x=await res.json();
   if(!res.ok||x.reason)throw Object.assign(Error(x.reason||'서버 응답을 확인하세요.'),{known:!!x.reason&&res.status<500});
   return x;
 }
 // 알림은 버전만 전달한다. 역순 응답을 버리고 누락된 알림은 주기 조회로 복구한다.
 async function refresh(){
   if(fetching){again=true;return fetching}
   clearTimeout(poll);
   const start=performance.now();
   fetching=(async()=>{
     let delay=8000;
     try{
       const x=await request('state',{monitor:tab==='data'||tab==='ops',stream:tab==='data'||tab==='ops'});
       if(w&&w.rev>x.rev)return;
       latency=Math.round(performance.now()-start);
       lastSync=performance.now();offset=x.now-lastSync;
       const person=x.people.find(p=>p.me);
       if(!person){if(joined&&start>=joined)ws?.close();return}
       w=x;me=person;
       if(me.role!=='dev')monitor=false;
       const deadlines=[...x.orders.map(o=>o.due),...x.supply.flat(),...x.line.map(p=>p.until)].filter(Boolean);
       delay=Math.max(200,Math.min(tab==='data'||tab==='ops'?(x.lab?.until>x.now?2800:6000):12000,...deadlines.map(d=>d-x.now+80)));
       render();
     }catch(e){show('최신 내역을 확인 중입니다.');console.warn(e.message)}
     finally{
       fetching=null;
       if(!stopped&&joined)poll=setTimeout(refresh,again?40:delay);
       again=false;
     }
   })();
   return fetching;
 }
 function connect(){
   clearTimeout(reconnect);
   if(stopped||ws&&ws.readyState<2)return;
   const socket=ws=new WebSocket(stream);
   const send=op=>{if(socket.readyState===1)socket.send(JSON.stringify({op,key}))};
   socket.onopen=()=>send('join');
   timeout=setTimeout(()=>socket.close(),14000);
   socket.onmessage=e=>{
     if(socket!==ws)return;
     const msg=JSON.parse(e.data);
     if(msg.error){show(msg.error);socket.close();return}
     if(msg.joined){
       joined=performance.now();attempt=0;clearTimeout(timeout);
       beat=setInterval(()=>send('beat'),25000);refresh();
     }else if(joined&&msg.rev>(w?.rev??-1))refresh();
   };
   socket.onclose=()=>{
     if(socket!==ws)return;
     clearTimeout(timeout);clearTimeout(poll);clearInterval(beat);joined=false;render();
     if(!stopped)reconnect=setTimeout(connect,Math.min(15000,600*2**attempt++)+Math.random()*300);
   };
 }
 // 같은 요청의 처리 여부가 불명확하면 새 번호를 발급하지 않는다. 복구 버튼도 원래 본문만 보낸다.
 async function commit(command){
   if(!joined||busy||pending&&pending!==command)return;
   show('');busy=true;pending=command;sessionStorage.squarePending=JSON.stringify(command);render();
   try{
     const r=await request('act',{command});
     if(!r.ok)throw Error();
     pending=null;sessionStorage.removeItem('squarePending');
     if(command.type==='order'){
       carts[command.shop].fill(0);select('board');show('#'+r.no+' 주문이 등록됐습니다.');
     }
     if(command.type==='move'){
       if(command.role!==me.role&&tab!=='ops')select(({guest:'shop',hq:'book',dev:'data'})[command.role]||'board');
       if(command.role!=='dev')monitor=false;
     }
   }catch(e){
     if(e.known){pending=null;sessionStorage.removeItem('squarePending');show(e.message)}
   }finally{
     await refresh();
     busy=false;render();
   }
 }
 function act(type,props={}){
   if(ready())commit({shop:me.shop,token:Town.code(),at:now(),type,...props});
 }
 function move(shop,role,pos){act('move',{shop,role,pos})}
 $('shop').onchange=e=>move(+e.target.value,me.role,1);
 $('role').onchange=e=>move(me.shop,e.target.value,me.pos);
 $('again').onclick=()=>commit(pending);
 $('submit').onclick=()=>act('order',{items:carts[me.shop].slice(),delivery:$('delivery').value==='1'});
 document.addEventListener('click',e=>{
   const b=e.target.closest('button');
   if(!b||b.disabled||!me)return;
   const d=b.dataset;
   if(d.tab)select(d.tab);
   if(d.trace)ops.trace(+d.trace);
   if(d.pos)move(me.shop,me.role,+d.pos);
   if(d.switch)move(+d.switch,me.role,1);
   if(d.plus||d.minus){carts[me.shop][+(d.plus||d.minus)]+=d.plus?1:-1;cart()}
   if(d.action)act(d.action,{...(d.no?{no:+d.no}:{}),...(d.stage?{stage:d.stage}:{}),...(d.slot?{slot:+d.slot,due:+d.due}:{})});
 });
 $('people').onclick=()=>$('members').showModal();
 $('exit').onclick=()=>$('members').close();
 $('share').onclick=$('invite').onclick=async()=>{
   const url='https://ryucho7.github.io/together/'+(tab==='ops'?'?ops='+$('topic').value:tab==='data'&&!$('fleet').hidden?'?fleet=1':'');
   try{await navigator.clipboard.writeText(url);$('members').close();show('초대 링크를 복사했습니다.')}
   catch{prompt('함께할 분에게 이 주소를 보내세요.',url)}
 };
 // 서버 탭에서 참여를 명시한 개발자만 기한을 갱신한다. 단순 조회나 숨긴 탭은 서버를 깨우지 않는다.
 async function analyze(op){
   if(analyzing||!ready()||me.role!=='dev'||tab!=='data'||document.hidden)return;
   analyzing=true;data();
   try{
     const m=await request(op);
     if(op==='analyze')monitor=tab==='data'&&me.role==='dev'&&m.until>now();
   }catch(e){monitor=false;show(e.known?e.message:'분석 상태를 다시 확인합니다.')}
   finally{analyzing=false;refresh()}
 }
 $('start').onclick=()=>analyze('analyze');
 $('leave').onclick=()=>{monitor=false;data();show('참여를 종료했습니다. 다른 참여자가 없으면 자동으로 정지합니다.')};
 setInterval(()=>{if(monitor)analyze('keep')},35000);
 setInterval(()=>{if(me&&!document.hidden)tick()},250);
 // 탭 복제로 세션 저장소가 복사돼도 먼저 연 사람의 소켓과 주문을 인계받지 않는다.
 let unlock,claimed=false;
 function enter(){
   stopped=false;
   if(!navigator.locks){claimed=true;connect();return}
   navigator.locks.request('square-'+key,{ifAvailable:true},lock=>{
     if(stopped)return;
     if(!lock){
       key=sessionStorage.squareKey=Town.code()+Town.code();
       pending=null;sessionStorage.removeItem('squarePending');
       enter();return;
     }
     claimed=true;connect();
     return new Promise(resolve=>{unlock=resolve});
   });
 }
 addEventListener('pagehide',()=>{stopped=true;monitor=false;claimed=false;ws?.close();unlock?.()});
 addEventListener('pageshow',enter);
 addEventListener('online',()=>{if(claimed)connect()});
 addEventListener('offline',()=>ws?.close());
 document.addEventListener('visibilitychange',()=>{
   if(!document.hidden&&claimed){
     if(joined&&performance.now()-lastSync>75000)ws.close();
     else if(joined)refresh();else connect();
   }
 });
 render();
})();
