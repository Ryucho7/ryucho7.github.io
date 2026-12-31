// 직원 전용 운영실 연결. 기존 주문과 별도 장부를 사용한다.
'use strict';

// IndexedDB에 전송 전에 명령을 저장한다. 로컬 대기는 승인으로 취급하지 않는다.
function offlineFlow(name='street-ops'){
  const ready=new Promise((resolve,reject)=>{
    const r=indexedDB.open(name,1);
    r.onupgradeneeded=()=>r.result.createObjectStore('desk');
    r.onsuccess=()=>resolve(r.result);
    r.onerror=()=>reject(r.error);
  });
  async function access(fn){
    const db=await ready;
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('desk','readwrite'),req=fn(tx.objectStore('desk'));
      tx.oncomplete=()=>resolve(req.result);
      tx.onabort=()=>reject(tx.error);
    });
  }
  return {
    put:(k,v)=>access(s=>s.put(v,k)),get:k=>access(s=>s.get(k)),remove:k=>access(s=>s.delete(k)),
    pending:async()=>(await access(s=>s.getAll())).filter(v=>v.command).sort((a,b)=>a.at-b.at)
  };
}

// 커피 주문과 정산은 기존 장부에 남겨두고 선택한 수량만 새 실험의 초깃값으로 사용한다.
window.mountOperations=function(street,cafe){
  const $=id=>document.getElementById(id),desk=document.createElement('dialog'),cloud=window.OperationsCloud;
  const disk=offlineFlow(cloud?.storage);
  const request=(path,opts)=>cloud?cloud.call(path,opts):fetch('/ops/v1/'+path,opts);
  const opener=document.createElement('button');
  opener.textContent='가맹점 운영 실험 열기';
  opener.id='opsOpen';opener.className='primary wide';
  $('debug').prepend(opener);
  desk.id='opsDesk';desk.setAttribute('aria-labelledby','opsTitle');
  desk.innerHTML=`
    <div class="opsHead">
      <div class="row"><h2 id="opsTitle">가맹점 운영 실험</h2><button id="opsClose" aria-label="운영실 닫기">닫기</button></div>
      <div class="tabs" role="group" aria-label="운영 도구">
        <button data-tab="0">주문</button><button data-tab="1">처리 기록</button>
        <button data-tab="2">본사</button><button data-tab="3">서버</button>
      </div>
      <p id="messageOps" role="status"></p>
    </div>
    <div class="pair"><select id="branch" aria-label="매장"><option value="0">고양이 카페</option><option value="1">토끼 식당</option></select>
    <button id="networkOps">연결 끊기</button></div>
    <p id="connection"></p>
    <div id="waitingOps"></div>
    <section id="composeOps">
      <p id="seed"></p>
      <div class="pair">
        <label>장애 시나리오<select id="faultOps">
          <option value="LOSS">POS 응답 유실</option><option value="NONE">정상 주문</option>
          <option value="HOLD">직원 대조 대기</option><option value="DECLINE">승인 거절</option>
          <option value="FAIL">승인 후 접수 실패</option><option value="BLOCK">접수 전 정지</option>
          <option value="CACHE">Redis 우회</option><option value="DELAY">이벤트 지연</option>
        </select></label>
        <label>수령 방법<select id="method"><option value="delivery">배달</option><option value="pickup">매장 수령</option></select></label>
      </div>
      <p id="scenario"></p>
      <div id="cartOps"></div>
      <div class="row total"><span id="countOps"></span><b id="totalOps"></b></div>
      <button class="wide run" id="submitOps">모의 주문 접수</button>
      <p>실험용 장부에만 저장합니다. 실제 결제와 배달은 없습니다.</p>
      <details><summary>메뉴 더 보기</summary><div id="extraOps"></div></details>
    </section>
    <section id="traceOps" hidden>
      <label>실험 주문<select id="ordersOps"></select></label>
      <div id="progressOps"></div>
      <div id="decideOps"></div>
      <div id="refundOps" hidden><div class="pair"><input aria-label="환불 금액" id="refundValue" min="1" type="number"><button id="refundSend">입력 금액 환불</button></div></div>
      <ol id="timeline"></ol>
      <details><summary>DB 저장값 보기</summary><pre id="rawOps"></pre></details>
      <details id="sourceOps"><summary>실행한 Java 코드 보기</summary><select id="fileOps" aria-label="Java 파일"></select><pre id="codeOps"></pre></details>
    </section>
    <section id="companyOps" hidden>
      <h3>두 매장 통합 현황</h3><div id="summaryOps"></div>
      <h3 id="policyTitle">매장 정책</h3>
      <div class="pair"><select id="priceOps" aria-label="기본가 조정"><option value="0">기본가</option><option value="500">기본가 +500원</option><option value="1000">기본가 +1,000원</option></select><button id="applyPrice">가격 적용</button></div>
      <button id="toggleOrders" class="wide"></button>
      <h3>재고와 자동 발주</h3><p>메뉴별로 2개 이하가 남거나 수량이 부족하면 10개를 발주합니다.</p>
      <div id="stockOps"></div><h3>영업일 마감</h3>
      <p>전달일 기준(KST) · 남은 결제액의 3%를 수수료로 공제합니다.</p>
      <div id="bills"></div><div id="closes"></div>
    </section>
    <section id="serversOps" hidden>
      <h3>데이터센터</h3>
      <p>주문과 서버 상태를 1초마다 확인합니다. 층을 선택하면 3D 장면의 표시가 바뀝니다.</p>
      <div id="floorsOps"></div><h3>분 단위 승인 순액</h3><p>Flink가 지연 이벤트를 원래 거래 시각에 반영합니다. 한국시간 기준입니다.</p><div id="minutesOps"></div>
    </section>`;
  document.body.append(desk);
  if(cloud){
    // 공개판은 서버리스 실행을 표시한다. 로컬에만 있는 브로커와 워커 지표는 추정하지 않는다.
    $('sourceOps').querySelector('summary').textContent='AWS에서 실행한 Python 코드 보기';
    $('fileOps').setAttribute('aria-label','Python 파일');
    $('faultOps').querySelector('[value="CACHE"]').textContent='캐시 장애 가정';
    $('serversOps').querySelector('p').textContent='시드니 AWS의 장부를 조회합니다. 로컬 Kafka·Flink·Temporal 실험은 실행하지 않습니다.';
    $('minutesOps').previousElementSibling.textContent='Lambda가 승인 시각을 기준으로 지연 이벤트를 합산합니다. 한국시간 기준입니다.';
    const guide=document.createElement('p');
    guide.textContent='AWS 공개 체험 · 브라우저별 2시간, 매장별 주문 30건까지 저장합니다. 실제 결제는 없습니다.';
    $('composeOps').append(guide);
  }
  const won=n=>Number(n).toLocaleString('ko-KR')+'원';
  const clock=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'});
  const put=(id,value)=>{if($(id).textContent!==String(value))$(id).textContent=value};
  // 폼과 포커스는 조회 갱신으로 교체하지 않는다.
  const draw=(id,html)=>{if($(id).lastHtml!==html){$(id).innerHTML=html;$(id).lastHtml=html}};
  const phase={NEW:'승인 대기',RESERVED:'승인 완료',BLOCK:'접수 전 정지',HOLD:'직원 대조 필요',LOST:'응답 유실 · 재확인 대기',
    RETRY:'접수 대조 중',COOK:'조리 중',ROAD:'배달 중',DONE:'전달 완료',VOID:'승인 취소',REJECT:'주문 거절'};
  const scenarios={LOSS:'POS가 저장한 뒤 응답을 잃습니다. 약 5초 뒤 같은 번호로 접수를 확인합니다.',
    NONE:'승인부터 조리와 전달, 정산까지 순서대로 확인합니다.',HOLD:'POS에 저장한 뒤 직원이 같은 번호로 대조할 때까지 기다립니다.',
    DECLINE:'카드 승인을 거절합니다. 재고가 그대로인지 확인하세요.',FAIL:'승인 후 접수 실패를 확정하고 결제와 재고를 되돌립니다.',
    BLOCK:'승인과 재고 예약 후 멈춥니다. 처리 기록에서 취소하거나 계속할 수 있습니다.',
    CACHE:'Redis를 건너뛰고 매장 DB로 중복 여부를 확인합니다.',DELAY:'승인 이벤트만 12초 늦게 보내 분석 금액의 차이를 관찰합니다.'};
  if(cloud)scenarios.CACHE='캐시 장애를 가정하고 DynamoDB 장부의 주문 키를 확인합니다.';
  let state,shop=0,offline=false,connected=false,busy=false,polling=false,page=0,selected='',queue=[],items=[2,0,0,0,0,0];
  let scene='',floor=0,source,epoch=0,viewOrder='',lastSeen=0;
  const current=()=>state?.shops[shop];
  const message=text=>put('messageOps',text);
  const tabs=Array.from(desk.querySelectorAll('[data-tab]'));
  function show(index){
    page=index;
    ['composeOps','traceOps','companyOps','serversOps'].forEach((id,i)=>{
      $(id).hidden=i!==page;tabs[i].setAttribute('aria-pressed',i===page);
    });
    desk.scrollTop=0;render();
  }
  tabs.forEach((b,i)=>b.onclick=()=>{message('');show(i)});
  function choose(n,values){
    shop=n;selected='';$('branch').value=n;items=values?.slice()||[2,0,0,0,0,0];
    if(scene==='shop')scene='';
    put('seed','');$('extraOps').parentElement.open=false;
    if(current())$('priceOps').value=current().surcharge;
    cart();render();
  }
  $('branch').onchange=()=>choose(Number($('branch').value));
  $('faultOps').onchange=()=>put('scenario',scenarios[$('faultOps').value]);
  $('faultOps').onchange();
  function cart(){
    const menu=Town.menus[shop];
    const lines=menu.map(([name,price],i)=>`<div class="menu lineItem">
      <div><b>${name}</b><small id="unit${i}">${won(price)}</small></div>
      <input type="number" inputmode="numeric" min="0" max="10" data-slot="${i}" id="qty${i}" value="${items[i]}" aria-label="${name} 수량"></div>`);
    $('cartOps').innerHTML=lines.filter((_,i)=>i===0||items[i]>0).join('');
    $('extraOps').innerHTML=lines.filter((_,i)=>i>0&&!items[i]).join('');
    $('extraOps').parentElement.hidden=!$('extraOps').childElementCount;
    desk.querySelectorAll('[data-slot]').forEach(el=>el.oninput=()=>{items[+el.dataset.slot]=el.valueAsNumber;total()});
    total();
  }
  function total(){
    const b=current(),amount=items.reduce((a,v,i)=>a+v*(Town.menus[shop][i][1]+(b?.surcharge||0)),0);
    const qty=items.reduce((a,n)=>a+n,0);
    if(b)Town.menus[shop].forEach(([,price],i)=>put('unit'+i,won(price+b.surcharge)+' · 재고 '+b.stock[i].qty+'개'));
    put('countOps',Number.isFinite(qty)?'총 '+qty+'개':'수량 확인');
    put('totalOps',Number.isFinite(amount)&&b?won(amount):'가격 확인 중');
    put('submitOps',offline||!connected?'기기에 주문 저장':'모의 주문 접수');
    $('submitOps').disabled=busy||cloud?.expired||!b||qty<1||qty>10||!items.every(n=>Number.isInteger(n)&&n>=0);
  }
  // 재연결 때는 조회부터 하고 보류 건은 사용자가 같은 키로 동기화한다.
  async function poll(){
    if(polling||offline||!desk.open||document.hidden||cloud?.expired)return;
    polling=true;const generation=epoch;
    try{
      const res=await request('state',{signal:AbortSignal.timeout(8500),cache:'no-store'});
      if(!res.ok)throw Error();
      const next=await res.json();
      if(generation!==epoch)return;
      state=next;connected=true;lastSeen=performance.now();
      await disk.put('catalog',state.shops.map(({shop,surcharge,version,stock})=>({shop,surcharge,version,stock})));
    }catch{connected=false}
    finally{polling=false;render()}
  }
  $('networkOps').onclick=async()=>{
    offline=!offline;epoch++;connected=false;
    await disk.put('offline',offline);message('');render();
    if(!offline)await poll();
  };
  const act=(type,data={})=>run({type,token:Town.code(),shop,...data});
  async function run(command,old){
    if(busy||cloud?.expired)return;
    busy=true;total();message('');
    const token=command.token,entry={at:old?.at||Date.now(),command};
    try{
      await disk.put(token,entry);
      if(offline||!connected){message('기기에 저장했습니다. 연결 후 동기화해 주세요.');return}
      const res=await request('action',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(command),signal:AbortSignal.timeout(9000)});
      if(res.status===409||res.status===400||res.status===422){
        const reason=(await res.json()).reason||'입력값을 확인하세요.';
        if(command.type==='order'&&res.status!==422){
          await disk.put(token,{...entry,rejected:true,reason});
        }else await disk.remove(token);
        message(reason);return;
      }
      if(!res.ok||!(await res.json()).accepted)throw Error();
      await disk.remove(token);
      if(command.type==='order'){
        if(shop!==command.shop)choose(command.shop);
        selected=token;show(1);
      }else message('처리 결과를 장부에서 확인하세요.');
    }catch{
      message('처리 결과를 확인하지 못했습니다. 같은 요청으로 동기화해 주세요.');
    }finally{
      busy=false;queue=await disk.pending();render();await poll();
    }
  }
  $('submitOps').onclick=()=>act('order',{items:items.slice(),version:current().version,fault:$('faultOps').value,delivery:$('method').value==='delivery'});
  function pending(){
    const lines=queue.map(({command:c,rejected})=>`<div class="lineItem">
      <b>${Town.stores[c.shop]} · ${c.type==='order'?c.items.reduce((a,n)=>a+n,0)+'개':c.type} · ${rejected?'접수 거절':'미확인'}</b>
      <div class="row"><button data-sync="${c.token}">${rejected?'같은 조건 재확인':'동기화'}</button>
      ${rejected?'<'+'button data-fix="'+c.token+'">새 가격으로 검토</button>':''}</div></div>`);
    draw('waitingOps',lines.join(''));
    $('waitingOps').querySelectorAll('button').forEach(button=>{
      button.disabled=busy||!connected;
      button.onclick=async()=>{
        const q=queue.find(r=>r.command.token===(button.dataset.sync||button.dataset.fix));
        if(button.dataset.sync)return run(q.command,q);
        // 명시적으로 거절된 건만 편집한다. 응답이 유실된 건은 원문 그대로 재시도한다.
        choose(q.command.shop,q.command.items);$('faultOps').value=q.command.fault;$('faultOps').onchange();
        $('method').value=q.command.delivery?'delivery':'pickup';show(0);
        await disk.remove(q.command.token);queue=await disk.pending();render();
        message('거절된 주문을 장바구니로 옮겼습니다. 변경된 금액을 확인한 뒤 접수하세요.');
      };
    });
  }
  // 영업 장면은 기존 3D 엔진에 맡긴다. 배달은 서버 출발·도착 시각을 기준으로 보간한다.
  function setScene(name){
    if(scene===name)return;
    if(scene==='dc')cafe?.liveFloor(null);
    scene=name;
    if(name==='shop')cafe?.store(shop);
    cafe?.headquarters(name!=='shop',true,name==='dc',name==='ride');
    if(name==='dc')cafe?.dataFloor(floor);
  }
  function ticket(){
    const b=current();
    return b?.tickets?.find(r=>r.id===selected)||(!selected?b?.tickets?.[0]:null);
  }
  function trace(b){
    const t=ticket();
    draw('ordersOps',b.tickets.map(o=>`<option value="${o.id}">${o.number?'POS '+o.number+'번':clock.format(o.created)} · ${phase[o.stage]} · ${won(o.amount)}</option>`).join(''));
    if(t)$('ordersOps').value=t.id;
    $('refundOps').hidden=true;
    if(!t){
      put('progressOps',selected?'처리 결과 확인 중입니다.':'주문 탭에서 첫 실험을 시작하세요.');
      draw('decideOps','');draw('timeline','');put('rawOps','');return;
    }
    const cash=t.paid-t.refunded,now=state.now;
    const recovery=t.recovered?' · 복구 '+((t.recovered-t.issue)/1000).toFixed(1)+'초':'';
    const label=t.stage==='COOK'&&now<t.cook_start?'앞 주문 조리 대기':phase[t.stage];
    const recipe=t.items.split(',').map((n,i)=>+n?Town.menus[shop][i][0]+' '+n+'개':'').filter(Boolean).join(', ');
    const progress=t.stage==='ROAD'?Math.max(0,Math.min(1,(now-t.ready)/(t.arrival-t.ready))):0;
    draw('progressOps',`<div class="status"><b>${label}</b><p>${recipe}</p>
      POS 전송 ${t.attempts}회 · 저장 ${t.number?1:0}건${recovery}</div>
      <div class="row"><span>모의 승인 ${won(t.paid)}</span><span>환불·취소 ${won(t.refunded)}</span></div>
      <p>${t.seconds?'메뉴 조리 '+t.seconds+'초 · 대기 '+Math.max(0,Math.round((t.cook_start-(t.recovered||t.received))/1000))+'초 · 60배속 시연':''}</p>
      ${t.stage==='COOK'?'<progress aria-label="조리 진행률" max="1" value="'+Math.max(0,Math.min(1,(now-t.cook_start)/(t.ready-t.cook_start)))+'"></progress>':''}
      ${t.rider?'<p>배달 기사 '+t.rider+' · '+t.meters+'m'+(t.stage==='ROAD'?' · '+Math.round(progress*100)+'%':'')+'</p>':''}
      ${t.day?'<p>정산일 '+t.day+' · 환불 반영 후 '+won(cash-Math.floor(cash*3/100))+'</p>':''}`);
    const decisions=[];
    if(['NEW','BLOCK','RESERVED'].includes(t.stage))decisions.push(['cancel','주문 취소']);
    if(t.stage==='BLOCK')decisions.push(['release','접수 계속']);
    if(['HOLD','LOST'].includes(t.stage))decisions.push(['recover','같은 번호로 대조']);
    draw('decideOps',decisions.map(([type,name])=>`<button class="wide" data-choice="${type}">${name}</button>`).join(''));
    $('decideOps').querySelectorAll('button').forEach(el=>el.onclick=()=>act(el.dataset.choice,{id:t.id}));
    $('refundOps').hidden=t.stage!=='DONE'||!cash;
    if(viewOrder!==t.id+'/'+cash){
      viewOrder=t.id+'/'+cash;
      $('refundValue').value=Math.ceil(cash/2);$('refundValue').max=cash;
    }
    $('refundSend').onclick=()=>{
      const amount=$('refundValue').valueAsNumber;
      if(!Number.isInteger(amount)||amount<1||amount>cash)return message('1원부터 '+won(cash)+'까지 입력하세요.');
      act('refund',{id:t.id,amount});
    };
    // 변경 단계별 저장값을 현재 상태와 구분한다. 이전 버전 이벤트의 값은 추정하지 않는다.
    const events=b.events.filter(e=>e.id===t.id);
    const active=$('timeline').querySelector('details[open]')?.dataset.seq;
    draw('timeline',events.map(e=>`<li><time>${clock.format(e.at_ms)}</time><div>${e.detail} · ${e.sent?(cloud?'반영':'발행'):'대기'}
      ${e.snapshot?'<details data-seq="'+e.seq+'"><summary>저장 직후 DB</summary><pre></pre></details>':''}</div></li>`).join(''));
    for(const el of $('timeline').querySelectorAll('details')){
      if(el.dataset.seq===active)el.open=true;
      el.querySelector('pre').textContent=JSON.stringify(JSON.parse(events.find(e=>e.seq===+el.dataset.seq).snapshot),null,2);
    }
    put('rawOps',JSON.stringify(t,null,2));
  }
  $('ordersOps').onchange=()=>{selected=$('ordersOps').value;render()};
  $('sourceOps').ontoggle=async()=>{
    if(!$('sourceOps').open||source)return;
    try{
      const r=await request('source');
      if(!r.ok)throw Error();
      source=await r.json();
      Object.keys(source).forEach(k=>$('fileOps').add(new Option(k+(cloud?'.py':'.java'),k)));
      $('fileOps').value=cloud?'engine':'ChaosFlow';$('fileOps').onchange();
    }catch{put('codeOps','코드를 읽을 수 없습니다. 연결 후 다시 열어 주세요.')}
  };
  $('fileOps').onchange=()=>put('codeOps',source[$('fileOps').value]);
  function company(b){
    draw('summaryOps',state.shops.map(x=>`<div class="lineItem"><div class="row"><b>${Town.stores[x.shop]}</b>${won(x.metrics.balance)}</div>
      <p>POS ${x.metrics.receipts}건 · 조리 대기 포함 ${x.metrics.kitchen}건 · 미확인 ${x.metrics.unresolved}건</p></div>`).join(''));
    put('policyTitle',Town.stores[shop]+' · 기본가 +'+won(b.surcharge));
    put('toggleOrders',b.accepting?'신규 접수 중단':'신규 접수 재개');
    draw('stockOps',b.stock.map((s,i)=>`<div class="row lineItem"><span>${Town.menus[shop][i][0]} · ${s.qty?s.qty+'개':'품절'}</span>
      ${s.pending?'<button data-receive="'+i+'">발주 '+s.pending+'개 입고</button>':'<small>재고 충분</small>'}</div>`).join(''));
    $('stockOps').querySelectorAll('button').forEach(el=>el.onclick=()=>act('receive',{slot:+el.dataset.receive}));
    draw('bills',b.days.map(d=>`<div class="lineItem"><div class="row"><b>${d.day} · ${d.count}건</b>${won(d.net)}</div>
      <p>매출 ${won(d.gross)} · 환불 ${won(d.refund)} · 수수료 ${won(d.fee)}</p>
      <div class="row"><span>${d.gap?'승인 대조 필요':'승인액 일치'}</span><button data-close="${d.day}">${b.closes.some(c=>c.day===d.day)?'차액 재마감':'마감하기'}</button></div></div>`).join('')||'<p>전달된 주문이 없습니다.</p>');
    $('bills').querySelectorAll('button').forEach(el=>el.onclick=()=>act('close',{day:el.dataset.close}));
    draw('closes',b.closes.map(c=>`<p>${c.day} · ${clock.format(c.at_ms)} 마감 · 차액 ${won(c.adjustment)}</p>`).join(''));
    cafe?.salesBoard('승인 순액 '+won(state.shops.reduce((n,s)=>n+s.metrics.balance,0)));
  }
  $('toggleOrders').onclick=()=>act(current().accepting?'pause':'resume');
  $('applyPrice').onclick=()=>act('price',{amount:+$('priceOps').value});
  const layers=cloud?['주문 저장','이벤트 대기','장애 복구','분별 집계','응답 시간']:['요청 처리','이벤트 발행','장애 복구','스트림 집계','서버 부하'];
  draw('floorsOps',layers.map((name,i)=>`<div class="row lineItem"><button data-floor="${i}">${i+1}층 · ${name}</button><span id="metric${i}"></span></div>`).join(''));
  $('floorsOps').querySelectorAll('button').forEach(el=>el.onclick=()=>{floor=+el.dataset.floor;cafe?.dataFloor(floor);render()});
  function servers(b){
    const m=b.metrics;
    const screen=cloud?['POS '+m.receipts+'건','대기 '+m.pending+'건','미확인 '+m.unresolved+'건',
      '집계 '+m.processed+'/'+m.total,cloud.ms+' ms']:['POS '+m.receipts+'건','Kafka 대기 '+m.pending,'미확인 '+m.unresolved+'건',
      'Flink '+m.processed+'/'+m.total,'Heap '+state.heap+' MB'];
    cafe?.liveFloor(connected?screen[floor]:'연결 확인 중');
    const metrics=cloud?['DynamoDB · '+screen[0],screen[1],screen[2],'Lambda · '+screen[3],'브라우저 왕복 '+screen[4]]:
      ['Redis '+state.redis+' · POS '+m.receipts+'건','Kafka '+state.kafka+' · 대기 '+m.pending+'건',
      'Temporal '+state.temporal+' · 미확인 '+m.unresolved+'건','Flink '+state.flink+' · '+m.processed+'/'+m.total+'건',
      'CPU '+(state.cpu<0?'측정 중':state.cpu+'%')+' · 힙 '+state.heap+' MB'];
    metrics.forEach((v,i)=>{
        put('metric'+i,v);
        $('floorsOps').querySelector('[data-floor="'+i+'"]').setAttribute('aria-pressed',i===floor);
      });
    draw('minutesOps',`<div class="status">지연 ${m.late}건 · 원장과 차이 ${won(m.balance-m.streamed)}</div>`+
      b.minute.map(m=>`<div class="row lineItem"><span>${m.minute_kst} · ${m.count}건</span><b>${won(m.amount)}</b></div>`).join(''));
  }
  function render(){
    if(!desk.open)return;
    if(cloud?.expired){
      connected=false;message('장부가 만료됐습니다. 새로고침하면 새 실험을 시작합니다. 미확인 주문은 옮기지 않습니다.');
    }
    const b=current();
    put('networkOps',offline?'다시 연결':'연결 끊기');
    put('connection',connected?(cloud?'AWS 시드니 · ':'')+'연결됨 · '+clock.format(state.now)+' KST':(offline?'오프라인':'연결 확인 중')+' · 저장된 정보 기준');
    pending();total();
    if(page!==0&&!b?.tickets){
      message('서버에 연결한 후 처리 기록을 확인하세요.');
      return show(0);
    }
    desk.dataset.shop=shop;
    setScene(['shop',ticket()?.stage==='ROAD'?'ride':'shop','hq','dc'][page]);
    if(page===1)trace(b);
    if(page===2)company(b);
    if(page===3)servers(b);
    desk.querySelectorAll('#companyOps button,#decideOps button,#refundSend').forEach(el=>el.disabled=busy||!connected);
  }
  function tick(){
    if(!desk.open)return;
    const t=ticket();
    if(scene==='ride'&&t?.stage==='ROAD'&&connected){
      const start=shop?640:0;
      const progress=Math.max(0,Math.min(1,(state.now+performance.now()-lastSeen-t.ready)/(t.arrival-t.ready)));
      cafe?.ride(start+t.meters*progress);
    }
    requestAnimationFrame(tick);
  }
  async function open(){
    if(desk.open)return;
    cloud?.prepare();
    const snapshot=street.snapshot(),key=$('traceOrder').value;
    const order=key?snapshot.db.orders.find(o=>o.shop+'-'+o.id===key):
      snapshot.db.orders.slice().sort((a,b)=>b.created-a.created||b.number-a.number)[0];
    if($('panel').open)$('panel').close();
    if($('hqRoom').open)$('hqRoom').close();
    desk.showModal();message('');
    try{
      offline=!!await disk.get('offline');queue=await disk.pending();
      const cached=await disk.get('catalog');
      if(!state&&cached)state={shops:cached};
      choose(order?.shop??snapshot.shop,order?.items);
      if(order)put('seed',Town.stores[shop]+' '+order.number+'번의 품목을 가져왔습니다. 실험은 별도로 기록합니다.');
      show(0);tick();await poll();
      if(current())$('priceOps').value=current().surcharge;
    }catch{message('기기 저장소를 열 수 없습니다. 브라우저 저장 권한을 확인하세요.')}
  }
  desk.onclose=()=>{
    if(scene==='dc')cafe?.liveFloor(null);
    scene='';epoch++;cafe?.headquarters(false);cafe?.store(street.shop());
    $('dev').focus({preventScroll:true});
  };
  $('opsClose').onclick=()=>desk.close();
  opener.onclick=open;
  setInterval(()=>{
    if(cloud?.expired){if(desk.open&&connected)render();return}
    if(cloud&&connected&&performance.now()-lastSeen<4500&&!state.shops.some(b=>b.metrics.pending||b.tickets.some(t=>t.due)))return;
    poll();
  },1000);
  if(!cloud&&'serviceWorker' in navigator)navigator.serviceWorker.register('/offline-worker.js').catch(()=>message('오프라인 화면을 저장하지 못했습니다.'));
  if(new URLSearchParams(location.search).get('ops')==='1')setTimeout(open,0);
};
