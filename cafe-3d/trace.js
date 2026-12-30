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
  function tabs(show){
    pane.hidden=!show;$('retryPane').hidden=show;
    $('traceTab').setAttribute('aria-pressed',show);
    $('retryTab').setAttribute('aria-pressed',!show);
    if(show){view='';tick()}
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
  }
  setInterval(tick,250);
  return initial=>{
    pinned=initial;choices='-';ticket='';view='';observed='';trace=null;epoch++;busy=false;failed=false;
    tabs(true);
  };
}
