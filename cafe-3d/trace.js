// 주문 한 건의 실제 처리 기록을 표시한다. 자동 제조·호출은 주문 원장의 시작 시각에 따른 시연이다.
'use strict';
function mountTrace(street){
  const $=id=>document.getElementById(id),pane=$('tracePane'),panel=$('panel'),suite=$('suite');
  const picker=$('traceOrder'),steps=$('traceSteps');
  const key=o=>o.shop+'-'+o.id,won=MenuView.won;
  const clock=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hourCycle:'h23',
    hour:'2-digit',minute:'2-digit',second:'2-digit',fractionalSecondDigits:3});
  const time=ms=>ms?clock.format(ms):'';
  let pinned='',view='',choices='',ticket='',observed='',trace=null,failed=false,busy=false,epoch=0;
  const visible=()=>panel.open&&!$('debug').hidden&&!pane.hidden;
  const map=mountFlowMap(pane);
  panel.addEventListener('close',()=>{if(!panel.open)map.stop()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)map.stop()});
  function tabs(show){
    pane.hidden=!show;$('retryPane').hidden=show;
    $('traceTab').setAttribute('aria-pressed',show);
    $('retryTab').setAttribute('aria-pressed',!show);
    if(show){view='';tick()}else map.stop();
  }
  $('traceTab').onclick=()=>tabs(true);
  $('retryTab').onclick=()=>tabs(false);
  picker.onchange=()=>{pinned=picker.value;view='';tick()};
  $('traceReload').onclick=()=>{observed='';tick()};
  $('traceKiosk').onclick=()=>{
    const before=street.snapshot().db.orders.length;
    panel.close();
    suite.addEventListener('close',()=>{
      if(street.snapshot().db.orders.length>before&&!panel.open)$('dev').click();
    },{once:true});
    street.open('kiosk');
  };

  // 주문을 바꾼 뒤 이전 요청이 늦게 끝나도 다른 주문의 처리 결과로 덮지 않는다.
  let retries=0;
  async function load(order,stage){
    const token=++epoch;
    busy=true;failed=false;
    try{
      const result=await street.history(order);
      if(token===epoch){
        trace=result;
        // 전달 경계에서 서비스 시각 차이가 나면 조회만 두 번 더 한다. 주문 요청은 보내지 않는다.
        if(stage===3&&['pending','waiting'].includes(trace.settlement)&&retries++<2)
          setTimeout(()=>{if(token===epoch&&visible()){observed='';tick()}},2000);
      }
    }catch{if(token===epoch)failed=true}
    finally{
      if(token===epoch){busy=false;view='';tick()}
    }
  }
  function empty(s){
    const guide=$('traceGuide'),qr=$('traceQr');
    qr.replaceChildren();
    if(!s.link||s.link.startsWith('http://127.')){
      guide.textContent=s.server&&!s.link?'연결되면 QR이 여기에 나타나요.':'키오스크로 주문하면 이곳에서 진행 단계를 볼 수 있어요.';
      return;
    }
    guide.textContent=Town.stores[s.shop]+' QR을 찍거나 키오스크로 주문해 보세요. 접수되면 이 화면에서 바로 따라갑니다.';
    const matrix=qrcode(0,'M');matrix.addData(s.link);matrix.make();
    qr.innerHTML=matrix.createSvgTag({cellSize:5,margin:20,scalable:true});
    qr.setAttribute('aria-label',Town.stores[s.shop]+' 주문 QR');
  }
  function draw(o,s,stage){
    const visit=s.db.queue.find(w=>w.id===o.visit&&w.shop===o.shop);
    const title=Town.stores[o.shop]+' '+o.number+'번';
    $('traceName').textContent=title;
    $('traceTotal').textContent=won(o.sum);
    const lines=o.items.map((n,i)=>n?Town.menus[o.shop][i][0]+' × '+n:'').filter(Boolean);
    $('traceItems').textContent=Town.channels[o.channel]+' · '+lines.join(', ');
    const bar=$('traceProgress');
    if(bar.dataset.step!==String(stage)){
      bar.dataset.step=stage;
      bar.replaceChildren(...Town.stages.map((name,i)=>{
        const node=document.createElement('span');node.textContent=name;
        if(i<=stage)node.classList.add('passed');
        if(i===stage)node.setAttribute('aria-current','step');
        return node;
      }));
    }
    const points=trace?.points||[],at=name=>points.find(p=>p.action===name)?.at;
    const opened=new Set([...steps.querySelectorAll('details[open]')].map(d=>d.dataset.name));
    const focus=steps.contains(document.activeElement)?document.activeElement.closest('details')?.dataset.name:null;
    const fragment=document.createDocumentFragment();
    // 각 행은 확인된 결과를 먼저 읽고 펼치면 호출한 메서드와 세부 시각을 볼 수 있다.
    function row(name,project,summary,stamp,details,status='done'){
      const li=document.createElement('li'),box=document.createElement('details'),head=document.createElement('summary');
      li.className=status;box.dataset.name=name;box.open=opened.has(name);
      const label=document.createElement('strong'),when=document.createElement('time'),text=document.createElement('span');
      label.textContent=project;when.textContent=stamp;text.textContent=summary;
      head.append(label,when,text);box.append(head);
      const body=document.createElement('div');body.className='traceBody';
      for(const line of details.filter(Boolean)){
        const item=document.createElement('div');item.textContent=line;body.append(item);
      }
      box.append(body);li.append(box);fragment.append(li);
    }
    if(s.spring){
      if(visit)row('visit','WaitingFlow','대기 '+visit.number+'번 · '+visit.people+'명 · '+o.seat+'번 테이블 착석',time(at('seat')),
        ['WaitingApi.apply',...['wait','call','seat'].map((p,i)=>at(p)?time(at(p))+'  '+['대기 등록','입장 호출','착석'][i]:'')]);
      if(at('menu'))row('store','StoreFlow','판매 가능 여부와 수량 '+o.qty+'개 확인',time(at('menu')),
        ['ShopService.accept','영업 상태와 품절 여부를 검사하고 메뉴 단가를 주문 서비스에 전달했어요.']);
      if(at('occupied'))row('seat','WaitingFlow',o.seat+'번 테이블의 방문 정보 일치',time(at('occupied')),
        ['WaitingApi.state → ShopService.accept','테이블 번호와 이용 중인 방문 번호를 대조했어요.']);
    }
    row('order',s.spring?'OrderFlow':'주문 장부',o.number+'번 접수 · '+won(o.sum),time(at('order')||o.created),
      [s.spring?'StreetOrders.apply':'Town.apply','매장과 요청 번호가 같으면 기존 주문을 확인해요.',
       '주문 번호 '+o.number+' · '+o.qty+'개 · '+won(o.sum)]);
    const history=[];
    for(let i=1;i<=stage;i++){
      const ms=o.auto?o.at+[0,3100,8400,11300][i]:at('step'+i)||(i===stage?o.at:0);
      if(ms)history.push(time(ms)+'  '+Town.stages[i]);
    }
    const queued=o.auto&&s.now<o.at;
    const current=queued?'앞 주문 처리 중':stage===0?'제조 대기':stage===2?'DID 픽업 호출':Town.stages[stage];
    row('process',o.auto?'자동 진행':'POS 직접 처리',current,stage===3?time(o.auto?o.at+11300:o.at):'',
      [o.auto?'주문 원장의 시작 시각으로 계산한 시연 시간이에요.':'직원이 POS에서 단계를 변경하면 기록해요.',...history],
      stage===3?'done':'active');
    if(s.spring){
      const sale=trace?.sale,settled=stage===3&&sale&&trace.settlement==='confirmed';
      const uncertain=failed||trace?.settlement==='unverified';
      row('book','SettlementFlow',settled?'수수료 '+won(sale.fee)+' · 정산 예정 '+won(sale.net):
        stage<3?'전달 완료 후 정산 대조':uncertain?'정산 내역 확인 필요':'전달 건 대조 중',settled?sale.day:'',
        ['StreetBook.reconcile → StreetBook.detail',settled?'전달 '+time(sale.delivered)+' · 한국시간':
          '전달 완료된 주문만 매장·주문 번호와 금액을 대조해요.',settled?'실제 지급이 없는 모의 정산이에요.':''],
        settled?'done':stage<3?'waiting':uncertain?'error':'active');
    }
    if(at('leave'))row('leave','WaitingFlow','퇴장 · '+o.seat+'번 테이블 사용 종료',time(at('leave')),
      ['StreetOrders.apply → WaitingApi.apply','미전달 주문을 확인한 뒤 방문을 종료했어요.']);
    steps.replaceChildren(fragment);
    if(focus)steps.querySelector('details[data-name="'+focus+'"] summary')?.focus({preventScroll:true});
    $('traceHint').textContent=failed?'서버 기록을 불러오지 못했어요. 마지막 확인 결과를 표시합니다.':
      !s.spring?'모의 장부의 진행 상태예요. 프로젝트 기록은 Spring Boot 연결 시 표시해요.':
      busy?'처리 기록을 확인하고 있어요.':!at('order')?'접수 시점의 기록이 없어 현재 주문 장부를 표시해요.':
      '각 행을 누르면 '+(s.web?'공개 Spring Boot':'로컬 Spring Boot')+'의 처리 내용을 볼 수 있어요.';
    $('traceReload').hidden=busy||!(failed||stage===3&&trace?.settlement!=='confirmed'&&s.spring);
  }
  function tick(){
    if(!visible()||document.hidden)return;
    const s=street.snapshot();
    const orders=s.db.orders.slice().sort((a,b)=>b.created-a.created||b.number-a.number);
    const list=orders.map(key).join('/');
    if(list!==choices){
      choices=list;
      picker.replaceChildren(new Option('최신 주문 따라가기',''),...orders.map(o=>
        new Option(Town.stores[o.shop]+' '+o.number+'번 · '+Town.channels[o.channel],key(o))));
      if(!orders.some(o=>key(o)===pinned))pinned='';
      picker.value=pinned;
    }
    const o=pinned?orders.find(r=>key(r)===pinned):orders[0];
    const id=o?key(o):'';
    if(ticket!==id){
      ticket=id;trace=null;observed='';failed=false;epoch++;busy=false;view='';retries=0;
      if(o&&o.shop!==s.shop)street.pick(o.shop);
    }
    const stage=o?Town.status(o,s.now):0;
    const request=[ticket,o?.step,stage===3,s.connected,s.db.queue.find(w=>w.shop===o?.shop&&w.id===o?.visit)?.status].join('/');
    if(o&&s.connected&&s.spring&&request!==observed&&!busy){observed=request;load(o,stage)}
    const stamp=[request,stage,o&&o.at<=s.now,s.link,s.expired,s.db.revision,busy].join('|');
    if(view===stamp)return;
    view=stamp;
    $('traceLive').textContent=s.expired?'체험 종료':!s.server?'파일 체험':s.connected?'실시간 연결':'연결 확인 중';
    $('traceLive').classList.toggle('on',!!s.server&&s.connected&&!s.expired);
    picker.disabled=!orders.length;
    $('traceEmpty').hidden=!!o;$('traceSheet').hidden=!o;
    if(o)draw(o,s,stage);else empty(s);
    map.update(ticket,o,s,stage,trace,failed,busy);
  }
  setInterval(tick,250);
  return initial=>{
    map.reset();
    pinned=initial;choices='-';ticket='';view='';observed='';trace=null;epoch++;busy=false;failed=false;
    tabs(true);
  };
}

// 연결선은 각 프로젝트가 주고받는 업무 데이터를 나타낸다. 공개판의 내부 메서드 호출도 같은 경로로 읽는다.
function mountFlowMap(pane){
  const nodes={
    channel:['주문 채널','QR · 키오스크 등','M7 2h10v20H7z M10 5h4 M11 19h2'],
    store:['StoreFlow','영업 · 메뉴 확인','M4 11v10h16V11 M2 9l2-6h16l2 6a3 3 0 0 1-5 2 3 3 0 0 1-5 0 3 3 0 0 1-5 0 3 3 0 0 1-5-2z M9 21v-6h6v6'],
    wait:['WaitingFlow','대기 · 착석 확인','M4 3h16M4 21h16M6 3v4l5 5-5 5v4M18 3v4l-5 5 5 5v4M9 7h6M10 18h4'],
    order:['OrderFlow','접수 · 주문 상태','M5 2l3 2 4-2 4 2 3-2v20l-3-2-4 2-4-2-3 2z M9 9h6 M9 14h4'],
    screen:['POS · DID','제조 · 픽업 안내','M2 4h20v13H2z M8 21h8 M12 17v4 M6 10h3l2-3 3 7 2-4h2'],
    book:['SettlementFlow','매출 · 수수료 대조','M4 3h16v18H4z M8 7h8 M8 12h1 M12 12h1 M16 12v5 M8 17h1 M12 17h1']
  };
  // 선의 양 끝은 440 × 350 좌표에서 각 상자의 테두리와 만난다.
  const routes={
    menu:['channel','store','M170 40H270'],
    visit:['store','wait','M305 80V96Q305 108 293 108H97Q85 108 85 120V135'],
    order:['store','order','M355 80V135'],
    display:['order','screen','M305 215V231Q305 243 293 243H97Q85 243 85 255V270'],
    sale:['order','book','M355 215V270']
  };
  const icon=d=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+d+'"/></svg>';
  const board=document.createElement('section');
  board.id='flowMap';board.setAttribute('aria-label','프로젝트 연결도');
  // 고정 도형만 HTML로 만들고 주문별 데이터는 아래에서 textContent로 갱신한다.
  board.innerHTML=`
    <div class="flowHead"><div><h3>프로젝트 연결도</h3><span>프로젝트를 눌러 API 보기</span></div>
      <button type="button" id="flowReplay" disabled>${icon('M4 4v6h6 M4 10a8.5 8.5 0 1 1 1 7')}다시 재생</button>
    </div>
    <div class="flowGraph">
      <svg class="flowRails" viewBox="0 0 440 350" preserveAspectRatio="none" aria-hidden="true">
        <defs><marker id="flowArrow" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 7 7" refX="6" refY="3.5" orient="auto-start-reverse">
          <path d="M0 0L6 3.5 0 7z" stroke="none" fill="#a4c3b6"/></marker></defs>
        ${Object.entries(routes).map(([id,[,,d]])=>`<g data-route="${id}">
          <path d="${d}" marker-end="url(#flowArrow)" ${id==='visit'?'marker-start="url(#flowArrow)"':''}/>
          <path class="parcel" d="${d}" pathLength="100" stroke-dasharray="9 110"/>
        </g>`).join('')}
      </svg>
      ${Object.entries(nodes).map(([id,[name,role,d]])=>`<button type="button" data-node="${id}" aria-pressed="false" aria-controls="flowApi">${icon(d)}<strong>${name}</strong><span>${role}</span></button>`).join('')}
    </div>
    <div class="flowReadout"><strong></strong><span></span></div>`;
  pane.querySelector('.traceTools').after(board);
  const calls=mountCallPanel(board);
  const find=selector=>board.querySelector(selector);
  const replay=find('button'),headline=find('.flowReadout strong'),detail=find('.flowReadout span');
  const name=id=>find('[data-node="'+id+'"] strong').textContent;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let ticket='',events=[],pending=[],timer,animation,playing=false;
  const replayLabel=replay.innerHTML;
  function clearActive(){
    animation?.cancel();animation=null;
    board.querySelectorAll('.moving').forEach(el=>el.classList.remove('moving'));
  }
  function caption(event,prefix){
    const [from,to]=ends(event);
    headline.textContent=prefix+name(from)+' → '+name(to);
    detail.textContent=event.message;
  }
  function stop(){
    clearTimeout(timer);clearActive();pending=[];playing=false;
    replay.innerHTML=replayLabel;
    replay.disabled=!events.length;
    if(events.length)caption(events.at(-1),'');
  }
  function reset(){events=[];ticket='';stop()}
  function ends(event){
    const pair=routes[event.route].slice(0,2);
    return event.id==='occupied'?pair.reverse():pair;
  }
  function advance(){
    clearActive();
    if(!pending.length){stop();return}
    const {event,prefix}=pending.shift();
    if(!playing)replay.innerHTML=icon('M5 5l10 7-10 7z M19 5v14')+'건너뛰기';
    playing=true;replay.disabled=false;
    const edge=find('[data-route="'+event.route+'"]');
    edge.classList.add('moving');
    for(const id of ends(event))find('[data-node="'+id+'"]').classList.add('moving');
    caption(event,prefix);
    // 3D 일시정지와 운영체제 동작 최소화 모두 이동 대신 선과 노드만 강조한다.
    const duration=pending.length>3?540:850;
    if(!reduced.matches&&document.getElementById('motion').getAttribute('aria-label')!=='움직임 재생'){
      animation=edge.querySelector('.parcel').animate(
        [{strokeDashoffset:9,opacity:1},{strokeDashoffset:-100,opacity:1}],
        {duration,easing:'linear',direction:event.id==='occupied'?'reverse':'normal'});
    }
    timer=setTimeout(advance,duration+80);
  }
  reduced.addEventListener('change',()=>{if(reduced.matches)animation?.cancel()});
  function play(list,prefix){
    pending.push(...list.map(event=>({event,prefix})));
    if(!playing&&pending.length)advance();
  }
  replay.onclick=()=>playing?stop():play(events,'재생 · ');

  function update(id,o,s,stage,trace,failed,busy){
    if(id!==ticket){reset();ticket=id}
    find('[data-node="channel"] strong').textContent=o?Town.channels[o.channel]:nodes.channel[0];
    find('[data-node="channel"] span').textContent=o?o.number+'번 · '+MenuView.won(o.sum):nodes.channel[1];
    calls.update(id,o,s,stage,trace,failed,busy);
    const next=flowEvents(o,stage,trace);
    // 재조회·폴링·탭 복귀 때 같은 단계가 또 움직이지 않도록 주문별 처리 이름을 비교한다.
    const fresh=next.filter(e=>!events.some(old=>old.id===e.id));
    const history=!events.length&&stage===3;
    events=next;
    const used=new Set(events.map(e=>e.route)),seen=new Set(events.flatMap(ends));
    for(const route of Object.keys(routes))find('[data-route="'+route+'"]').classList.toggle('used',used.has(route));
    for(const node of Object.keys(nodes))find('[data-node="'+node+'"]').classList.toggle('used',seen.has(node));
    if(!events.length){
      headline.textContent=!o?'주문을 기다리는 중':!s.spring?'프로젝트 구성 예시':failed?'기록 조회 실패':busy?'처리 기록 조회 중':'주문 장부만 확인됨';
      detail.textContent=!o?'주문이 들어오면 이용한 경로를 따라 빛이 이동해요.':
        !s.spring?'Spring Boot에 연결하면 처리 경로가 나타나요.':'확인된 기록이 있을 때만 경로를 표시해요.';
    }
    play(fresh,history?'기록 · ':'');
  }
  return {update,stop,reset};
}

// 자동 단계는 주문 시작 시각으로 계산한 화면 표시다. 정산은 서버가 같은 주문과 금액을 확인한 뒤에만 연결한다.
function flowEvents(o,stage,trace){
  if(!o||!trace)return [];
  const events=[],has=action=>trace.points.some(p=>p.action===action);
  const add=(id,route,message)=>events.push({id,route,message});
  if(has('seat'))add('seat','visit','방문 기록 · '+o.seat+'번 테이블 착석');
  if(has('menu'))add('menu','menu','판매 가능 확인 · 메뉴 '+o.qty+'개');
  if(has('occupied'))add('occupied','visit',o.seat+'번 테이블 · 방문 정보 일치');
  if(has('order')){
    add('order','order',o.number+'번 접수 · '+MenuView.won(o.sum));
    add('received','display',o.number+'번 · POS 주문 목록 반영');
  }
  for(let i=1;i<=stage;i++){
    if(o.auto?has('order'):has('step'+i))
      add('step'+i,'display',(o.auto?'자동 시연':'POS 직접 처리')+' · '+o.number+'번 '+Town.stages[i]);
  }
  if(stage===3&&trace.settlement==='confirmed'&&trace.sale)
    add('sale','sale','모의 정산 · 수수료 '+MenuView.won(trace.sale.fee)+' · 예정 '+MenuView.won(trace.sale.net));
  if(has('leave'))add('leave','visit',o.seat+'번 테이블 이용 종료');
  return events;
}

// 서버가 기록한 호출만 목록에 넣는다. 공개 함수 내부의 Java 호출과 독립 서버의 HTTP 경로를 분리한다.
function projectCalls(o,s,stage,trace){
  if(!o||!s.spring)return [];
  const web=s.web,rows=[];
  const labels={menu:'주문 요청',order:'주문 접수',wait:'대기 등록',call:'입장 호출',seat:'착석',occupied:'방문 대조',
    leave:'퇴장',step1:'제조 시작',step2:'픽업 호출',step3:'전달 완료'};
  const internal=(method,http)=>web?method:http;
  const guest=web?'POST /street/v1 · guest':'POST /q/{key}';
  const event=web?'POST /street/v1 · event':'POST /street/v1/event';
  const paths={
    guest:[['store','channel'],guest,'QR 손님 → StoreFlow'],
    event:[['store','channel'],event,'주문 채널 → StoreFlow'],
    orders:[['order','store'],internal('StreetOrders.apply','POST /internal/street/v1/orders'),'StoreFlow → OrderFlow'],
    queue:[['wait','store'],internal('WaitingApi.apply','POST /internal/street/v1/queue'),'StoreFlow → WaitingFlow'],
    queueRead:[['wait','store'],internal('WaitingApi.state','GET /internal/street/v1/queue'),'StoreFlow → WaitingFlow']
  };
  // 새 필드가 생겨도 원문, 링크, 키 및 다른 주문이 개발자 화면에 섞이지 않게 표시 목록을 고정한다.
  const pick=(value,names)=>Object.fromEntries(names.split(' ').filter(k=>value?.[k]!=null).map(k=>[k,value[k]]));
  for(const p of trace?.points||[]){
    const api=p.api;
    if(!api||!Object.hasOwn(paths,api.target))continue;
    const [projects,path,route]=paths[api.target];
    let request=pick(api.request,'type shop channel seat people items prices auto step');
    let response=api.response?pick(api.response,'created number sum stage shop people seat status'):null;
    let note='접수 번호와 처리 결과는 서버 응답에서 가져왔어요.';
    if(api.target==='guest'){
      if(web)request={op:'guest',shop:o.shop,...request};
      note='손님에게 반환한 접수 시점의 주문 번호, 합계, 단계예요.';
    }else if(api.target==='event'){
      if(web)request={op:'event',event:request};
      if(response)response={result:response};
      note='매장 장부 전체에서 이번 요청의 결과만 표시해요.';
    }else if(api.target==='queueRead'){
      request=null;
      note='대기 목록 중 이 주문과 방문 번호가 일치한 한 건이에요.';
    }else if(p.action==='order')note='items는 메뉴별 수량, prices는 같은 순서의 원 단위 단가예요.';
    else if(api.target==='queue')note='number는 주문 번호와 별개로 발급한 대기 번호예요.';
    else if(api.request.step!=null)note='step은 POS가 처리하기 직전의 주문 단계예요.';
    rows.push({projects,path,route,request,response,note,key:p.action,label:labels[p.action],at:p.at,
      stored:p.action==='occupied'?response:p.stored});
  }
  // 화면에 표시하는 단계는 자동 주문일 때 계산값이므로 서버에서 받은 step과 구분한다.
  const snapshot=pick(o,'shop number channel qty sum auto step');
  rows.push({projects:['screen'],key:'screen',label:'주문 장부',path:web?'POST /street/v1 · state':'GET /street/v1/state',
    route:'StoreFlow → POS · DID',request:web?{op:'state'}:null,response:snapshot,
    stored:{shop:o.shop,number:o.number,channel:o.channel,amount:o.sum,step:o.step,auto:o.auto},
    note:'장부 조회 경로와 현재 주문 한 건이에요. '+(o.auto?'시간으로 계산한 자동 시연':'POS 처리')+' · '+Town.stages[stage]});
  if(stage===3&&trace?.settlement==='confirmed'&&trace.sale){
    const sale=pick(trace.sale,'shop number day delivered gross fee net');
    rows.push({projects:['book','store'],key:'sale',label:'주문별 정산',route:'StoreFlow → SettlementFlow',
      path:internal('StreetBook.detail','GET /internal/street/v1/sale'),request:{shop:o.shop},
      stored:{shop:sale.shop,number:sale.number,day:sale.day,delivered_ms:sale.delivered,gross:sale.gross,fee:sale.fee},
      response:web?sale:{sale},note:'전달 건을 대조했어요. gross는 매출, fee는 수수료, net은 정산 예정액이에요.'});
  }
  return rows;
}

// 연결도는 그대로 두고 오른쪽 주문 내역 자리에 선택한 프로젝트의 요청과 응답을 펼친다.
function mountCallPanel(board){
  const box=document.createElement('section');
  box.id='flowApi';box.hidden=true;box.setAttribute('aria-labelledby','apiProject');
  box.innerHTML=`
    <div class="apiTop"><h3 id="apiProject"></h3><button type="button" id="apiBack">처리 내역</button></div>
    <div id="apiContext" role="status"></div>
    <select id="apiPick" aria-label="호출 기록 선택"></select>
    <div id="apiBody">
      <div id="apiRoute"></div>
      <button id="apiInspect" type="button" aria-expanded="false" aria-controls="flowProof">
        <code id="apiPath"></code><span>코드 · DB 보기</span>
      </button>
      <div class="apiFields"><h4>요청</h4><pre id="apiRequest"></pre></div>
      <div class="apiFields"><h4>응답</h4><pre id="apiResponse"></pre></div>
      <p id="apiNote"></p>
    </div>
    <p id="apiEmpty"></p><p id="apiPrivacy">업무 필드만 표시해요. 인증 정보와 요청 식별자는 제외했어요.</p>`;
  board.after(box);
  const $=id=>box.querySelector('#'+id),pick=$('apiPick'),back=$('apiBack');
  const proof=mountProof(board,$('apiInspect'));
  const nodes=board.querySelectorAll('[data-node]');
  const clock=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'});
  const label={store:'StoreFlow',wait:'WaitingFlow',order:'OrderFlow',book:'SettlementFlow',channel:'주문 채널',screen:'POS · DID'};
  let active=null,latest=null,chosen='',listKey='';
  // 배열은 메뉴 순서가 읽히도록 한 줄에 둔다. 응답과 URL을 HTML로 해석하지 않는다.
  function json(data){
    return JSON.stringify(data,null,2).replace(/\[[\d,\s]+\]/g,items=>JSON.stringify(JSON.parse(items)));
  }
  function draw(){
    if(!latest||!active)return;
    const {o,s,stage,trace,failed,busy}=latest,node=active.dataset.node;
    const calls=projectCalls(o,s,stage,trace).filter(c=>c.projects.includes(node)).reverse();
    // 매장 노드는 접수 요청을 먼저 보여 주고, 목록에서 하위 프로젝트로 보낸 호출까지 선택할 수 있다.
    const current=calls.find(c=>c.key===chosen)||calls[0];
    const list=calls.map(c=>c.key+'-'+c.at).join('/');
    if(list!==listKey){
      listKey=list;
      pick.replaceChildren(new Option('최신 호출 따라가기',''),...calls.map(c=>
        new Option(c.label+(c.at?' · '+clock.format(c.at):''),c.key)));
      if(calls.length&&!calls.some(c=>c.key===chosen))chosen='';
      pick.value=chosen;
    }
    pick.hidden=calls.length<2;
    $('apiProject').textContent=label[node]+' API';
    const status=failed?'기록 조회 실패':!s.connected?'연결 확인 중':busy?'조회 중':s.web?'공개 Spring Boot':'로컬 Spring Boot';
    $('apiContext').textContent=(o?Town.stores[o.shop]+' '+o.number+'번 · ':'')+(s.spring?status:'오프라인 체험');
    $('apiEmpty').hidden=!!current;$('apiBody').hidden=!current;
    proof.update(current,o,s);
    if(!current){
      $('apiRequest').textContent=$('apiResponse').textContent=$('apiPath').textContent='';
      $('apiEmpty').textContent=!s.spring?'Spring Boot에 연결하면 호출 기록을 볼 수 있어요.':
        !o?'주문이 접수되면 이 프로젝트의 호출이 여기에 나타나요.':
        failed?'처리 내역에서 기록을 다시 확인해 주세요.':busy?'처리 기록을 확인하고 있어요.':
        node==='book'?(stage<3?'전달이 끝나면 정산 결과를 대조해요.':trace?.settlement==='unverified'?'정산을 확인하지 못했어요.':'정산 결과를 기다리고 있어요.'):
        node==='wait'&&!o.visit?'이 주문은 웨이팅과 테이블 확인을 거치지 않았어요.':'이 주문에 저장된 API 상세 기록이 없어요.';
      return;
    }
    const c=current;
    $('apiRoute').textContent=c.route+' · '+c.label+(c.at?' · '+clock.format(c.at)+' KST':'');
    $('apiPath').textContent=c.path;
    $('apiRequest').textContent=c.request?json(c.request):'인자 없음';
    $('apiResponse').textContent=c.response?json(c.response):'응답 미확인';
    $('apiNote').textContent=c.note;
  }
  function select(button){
    proof.hide();
    active=button;chosen=active?.dataset.node==='store'?'menu':'';listKey='';box.hidden=!button;
    for(const b of nodes)b.setAttribute('aria-pressed',b===button);
    if(!button)return;
    draw();box.scrollTop=0;
    back.focus({preventScroll:true});
    if(matchMedia('(max-width:860px)').matches)box.scrollIntoView({block:'start'});
  }
  function close(){
    const origin=active;
    select(null);origin?.focus({preventScroll:true});
    if(matchMedia('(max-width:860px)').matches)board.scrollIntoView({block:'start'});
  }
  for(const b of nodes)b.onclick=()=>active===b?close():select(b);
  back.onclick=close;
  pick.onchange=()=>{chosen=pick.value;draw()};
  board.closest('dialog')?.addEventListener('close',()=>select(null));
  return {update(id,o,s,stage,trace,failed,busy){
    if(latest?.id!==id){chosen=active?.dataset.node==='store'?'menu':'';listKey='';box.scrollTop=0}
    latest={id,o,s,stage,trace,failed,busy};draw();
  }};
}

// 배포할 때 고정한 Java 원문과 서버가 확인한 행을 결합한다. 브라우저는 소스 경로나 SQL을 서버로 보내지 않는다.
function mountProof(board,toggle){
  const pane=document.createElement('section');
  pane.id='flowProof';pane.hidden=true;pane.setAttribute('aria-label','실행 코드와 DB 기록');
  pane.innerHTML=`
    <div class="proofHead"><h3>실행 코드와 DB</h3><button type="button">연결도로</button></div>
    <div class="proofScroll">
      <p id="proofStatus" role="status"></p>
      <div id="proofData">
        <a id="proofLink" target="_blank" rel="noopener noreferrer"></a>
        <div id="proofSource"></div>
        <div class="proofTable"><strong id="proofTable"></strong><span id="proofMode"></span></div>
        <p id="proofNote"></p><dl id="proofValues"></dl>
      </div>
    </div>`;
  board.after(pane);
  const find=selector=>pane.querySelector(selector),close=find('button'),link=find('#proofLink');
  const small=matchMedia('(max-width:860px)');
  const kst=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',hourCycle:'h23',year:'numeric',month:'2-digit',
    day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',fractionalSecondDigits:3});
  const entry=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el};
  const fields=['shop','number','amount','qty','step','auto','channel','seat','people','status','items','accepting',
    'revision','day','gross','fee','created_ms','start_ms','delivered_ms'];
  let current,order,web,stamp='';
  function hide(){
    pane.hidden=true;toggle.setAttribute('aria-expanded','false');
    toggle.querySelector('span').textContent='코드 · DB 보기';
    stamp='';find('#proofValues').replaceChildren();
  }
  function back(){
    hide();toggle.focus({preventScroll:true});
    if(small.matches)toggle.scrollIntoView({block:'center'});
  }
  close.onclick=back;
  toggle.onclick=()=>{
    if(!pane.hidden){back();return}
    pane.hidden=false;toggle.setAttribute('aria-expanded','true');toggle.querySelector('span').textContent='연결도 보기';
    draw();close.focus({preventScroll:true});
    if(small.matches)pane.scrollIntoView({block:'start'});
  };
  // 각 줄의 원본 번호와 고정 커밋 링크를 유지한다. 코드나 DB 값을 HTML로 실행하지 않는다.
  function code(blocks){
    const source=find('#proofSource');
    source.replaceChildren();link.hidden=!blocks?.length;
    if(!blocks?.length){source.textContent='이 버전의 소스 발췌가 없어요.';return}
    link.href=blocks[0].link;link.textContent=blocks[0].method+' · GitHub 원문';
    for(const block of blocks){
      const indent=Math.min(...block.lines.filter(l=>l.trim()).map(l=>l.search(/\S/)));
      block.lines.forEach((line,i)=>{
        const n=block.first+i,el=document.createElement('div'),num=entry('a',n);
        num.href=block.link.split('#')[0]+'#L'+n;num.target='_blank';num.rel='noopener noreferrer';
        num.setAttribute('aria-label','GitHub에서 '+n+'행 열기');
        el.className=n===block.highlight?'proofLine highlighted':'proofLine';
        const java=entry('code','');
        for(const piece of line.slice(indent).split(/(?<=[,(])/))java.append(piece,document.createElement('wbr'));
        el.append(num,java);source.append(el);
      });
    }
  }
  function draw(){
    if(pane.hidden)return;
    const next=JSON.stringify([order?.shop,order?.number,current?.key,current?.stored,web]);
    if(next===stamp)return;
    stamp=next;find('.proofScroll').scrollTop=0;
    const values=find('#proofValues');
    values.replaceChildren();find('#proofData').hidden=!current;
    find('#proofStatus').textContent=current?Town.stores[order.shop]+' '+order.number+'번 · '+current.label:
      '선택한 주문에서 확인된 호출을 기다리고 있어요.';
    if(!current){code(null);return}
    const key=current.key.startsWith('step')?'advance':current.key;
    code(window.StreetSource?.[key]);
    const visit=['wait','call','seat','leave','occupied'].includes(key);
    const mode=['menu','screen','sale','occupied'].includes(key)?'SELECT':['wait','order'].includes(key)?'INSERT':'UPDATE';
    find('#proofTable').textContent=key==='menu'?'shop':key==='sale'?'street.sale':visit?'visit':'street.receipt';
    find('#proofMode').textContent=mode+' · '+(web?'H2':'PostgreSQL');
    let note=mode==='SELECT'?'조회한 행의 일부예요.':'같은 트랜잭션에서 변경 직후 읽은 값이에요.';
    if(web&&mode!=='SELECT')note+=' '+(visit?'방문':'주문')+' 장부는 DynamoDB에 저장돼요.';
    if(key==='sale')note=web?'요청 중 계산한 임시 정산 행이에요. H2는 응답 후 롤백돼요.':'정산 원장에 반영된 행이에요. net은 조회할 때 계산해요.';
    if(key==='screen')note='현재 장부에서 읽은 주문이에요. 화면 조회로 주문은 바뀌지 않아요.';
    if(key==='menu')note='접수 시 읽은 영업 설정이에요. 주문은 OrderFlow에서 저장해요.';
    if(current.stored?.auto&&['order','screen'].includes(key))note+=' 자동 진행은 저장된 step을 바꾸지 않아요.';
    find('#proofNote').textContent=current.stored?note:'이 호출은 당시의 DB 기록이 없어요. 현재 배포 소스만 표시합니다.';
    for(const key of fields){
      const v=current.stored?.[key];
      if(v===undefined||v!==null&&typeof v==='object')continue;
      const row=document.createElement('div'),ms=key.endsWith('_ms')&&Number.isFinite(v);
      const value=entry('dd',v===null?'NULL':String(v));
      if(ms){
        row.className='proofTime';
        value.append(entry('small',kst.format(v).replace(/,(?=\d{3}$)/,'.')+' KST'));
      }
      row.append(entry('dt',key),value);values.append(row);
    }
  }
  return {hide,update(c,o,s){current=c;order=o;web=s.web;draw()}};
}
