// 매장별 키오스크와 QR, POS, 웨이팅, 호출 전광판을 같은 체험 장부에 연결한다.
'use strict';
function mountStreet(cafe,view,getPeriod){
  const $=id=>document.getElementById(id),suite=$('suite'),main=$('officeMain');
  const cloud=window.StreetCloud,web=cloud&&!cloud.relay;
  const server=web||document.documentElement.hasAttribute('data-server');
  const spring=web||document.documentElement.hasAttribute('data-spring');
  let internetLinks=[],bridgeDown=false,observedAt=0,lastRead=0,checked=false;
  const {won}=MenuView,{stores,menus,seated,channels,stages}=Town;
  const sections={kiosk:'키오스크',qr:'QR 주문',pos:'POS',wait:'웨이팅',table:'테이블오더',did:'DID',sales:'마감'};
  if(spring)sections.manage='매장 관리';
  let shop=0,tab='kiosk',db=Town.fresh(),links=[],offset=0,mode='',seat=0,busy=false,connected=!server,stamp='';
  let people=2,waitKey='',clockVersion=0,watchScene=true;
  const now=()=>Date.now()+offset;
  const step=o=>Town.status(o,now());
  const records=()=>db.orders.filter(o=>o.shop===shop);
  const queue=()=>db.queue.filter(w=>w.shop===shop&&!['취소','퇴장'].includes(w.status));
  const lines=o=>o.items.map((n,i)=>n?menus[o.shop][i][0]+' × '+n:'').filter(Boolean).join(', ');
  const channel=o=>channels[o.channel]+(o.seat?' · '+o.seat+'번 테이블':'');
  const button=(txt,act,key='',css='')=>'<button class="'+css+'" data-act="'+act+'" data-key="'+key+'">'+txt+'</button>';
  const note=msg=>{$('notice').textContent=msg};
  const blank=message=>'<p class="blank">'+message+'</p>';
  const active=()=>records().filter(o=>step(o)<3);
  const showCode=o=>'<b>'+o.number+'번</b> '+channel(o);
  function setDb(payload,rev){
    if(rev<clockVersion||payload.db.revision<db.revision)return;
    if(spring)payload.db.shops.forEach((s,i)=>MenuView.verify(i,s));
    const changed=!!spring&&db.shops?.[shop]?.revision!==payload.db.shops[shop].revision;
    // 첫 조회와 재시작은 기존 장부를 복원한다. 손님이 방금 접수한 QR 주문만 3D에서 따라간다.
    const incoming=spring&&db.shops&&payload.db.orders.find(o=>o.shop===shop&&o.channel==='qr'&&o.number>db.serial[shop]);
    if(links[shop]!==payload.links[shop])stamp='';
    db=payload.db;links=payload.links;offset=payload.now-Date.now();clockVersion=rev;connected=true;
    observedAt=payload.now;lastRead=performance.now();
    if(incoming&&!busy&&!document.hidden&&watchScene&&step(incoming)<3){
      if(suite.open&&tab==='qr'&&!mode)suite.close();
      if(!document.querySelector('dialog[open]')&&incoming.auto&&incoming.at<=now())cafe?.follow();
    }
    refresh();
    if(changed&&suite.open&&!busy&&(mode==='cart'||tab==='kiosk'))renderCart();
  }
  let revision=0,reading=false;
  async function poll(){
    if(!server||busy||document.hidden||web&&reading)return;
    reading=true;
    const rev=++revision;
    try{
      if(web)return setDb(await cloud.read(),rev);
      const res=await fetch('/street/v1/state',{cache:'no-store',signal:AbortSignal.timeout(5000)});
      if(!res.ok)throw Error();
      setDb(await res.json(),rev);
    }catch{if(rev>=clockVersion){connected=false;refresh()}}
    finally{reading=false;checked=true}
  }
  // 결과가 불명확할 때는 전송하지 않고 조회한다. 손님이 직접 재시도해도 초안의 번호와 수량을 유지한다.
  async function dispatch(cmd){
    const c={shop,id:Town.code(),...cmd};
    if(!server){const result=Town.apply(db,c);refresh();return result}
    const rev=++revision;
    let res;
    try{
      res=web?await cloud.event(c):await fetch('/street/v1/event',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(c),signal:AbortSignal.timeout(8000)});
      const data=await res.json();
      if(!res.ok)throw Object.assign(Error(data.error||'요청을 확인해 주세요.'),{known:true,status:res.status,rejected:spring&&[400,409].includes(res.status)});
      setDb(data,rev);return data.result;
    }catch(e){
      if(e.known)throw e;
      throw Error('결과를 확인하지 못했어요. 같은 번호로 확인해 주세요.');
    }
  }
  function refresh(){
    const rows=records();
    const sig=[db.revision,shop,connected,...rows.map(o=>step(o)),...rows.map(o=>o.at<=now())].join('/');
    if(stamp===sig)return;
    stamp=sig;cafe?.events(rows,now(),db.queue.filter(w=>w.shop===1&&w.status==="이용 중").map(w=>w.seat));
    const current=rows.find(o=>step(o)<3)||rows.findLast(o=>now()-o.at<15000);
    $('track').hidden=!current&&connected;
    $('track').textContent=!connected?'연결 확인 중':current?current.number+'번 · '+stages[step(current)]:'';
    $('network').textContent=cloud?.expired?'체험 종료 · 새로고침해 주세요':!server?'오프라인 체험':connected?(web?'온라인 체험':spring?'Spring Boot 연결':'로컬 서버 연결'):'연결 끊김 · 마지막 조회';
    if(suite.open&&!busy&&!mode&&tab!=='kiosk')render();
  }
  function pick(index){
    if(busy)return;
    if(atHQ)showHQ(false);
    shop=index;seat=0;waitKey='';people=2;
    $('cafeStore').setAttribute('aria-pressed',!index);
    $('bistroStore').setAttribute('aria-pressed',!!index);
    $('visitLabel').textContent=index?'웨이팅':'키오스크';
    $('orderName').textContent=index?'메뉴 주문':$('orderName').dataset.cafe||'주문하기';
    document.body.dataset.shop=index;
    view(false);cafe?.store(index);cafe?.time(getPeriod());stamp='';refresh();
  }
  $('cafeStore').onclick=()=>pick(0);$('bistroStore').onclick=()=>pick(1);
  // 본사는 주문을 받지 않는다. 마지막 매장과 카메라를 보관하고 기존 주문 조회를 계속한다.
  const hq=$('hqRoom'),frame=$('hqFrame'),city='https://ryucho7.github.io';
  const projects=['sync','stock','traffic','search','deploy'];
  let atHQ=false,labReady=false,labIndex=0,lastCount=0;
  const report=mountShopReport(cafe,()=>({db,server,connected,observedAt,lastRead,checked,receipts:web&&cloud?.journal?cloud.journal():[],expired:cloud?.expired}));
  if(server){
    $('hqWindow').href=location.pathname;
    $('hqWindow').hidden=false;
  }
  // 같은 장부를 읽는 창에서만 갱신한다. 프로젝트 실습 프레임에 직원 장부나 식별자를 넘기지 않는다.
  setInterval(report.tick,350);
  // 공개 상점가만 동일 출처의 실습창으로 최근 주문 숫자를 전송한다. 로컬 파일은 예제로만 열린다.
  const dcFrame=$('dcFrame');
  let atDC=false,dcReady=false,lastPacket='',floor=0;
  function sendRows(){
    if(!atDC||!hq.open||!dcReady||document.hidden||location.origin!==city)return;
    const rows=db.orders.slice(-100).map(o=>[o.shop,o.number,o.created,o.sum,...o.items]);
    const data={type:'center-rows',festival:festivalPhase(),rows,known:!server||observedAt>0,
      online:!!connected&&(!server||checked&&performance.now()-lastRead<8500&&!cloud?.expired)};
    const key=JSON.stringify(data);
    if(key===lastPacket)return;
    dcFrame.contentWindow.postMessage(data,city);
    lastPacket=key;
  }
  setInterval(sendRows,750);
  window.addEventListener('message',e=>{
    if(e.origin!==city||e.source!==dcFrame.contentWindow||!atDC||!hq.open)return;
    if(e.data?.type==='center-close'){hq.close();return}
    if(e.data?.type==='center-ready'){dcReady=true;lastPacket='';sendRows()}
    if(e.data?.type==='center-floor'&&Number.isInteger(e.data.floor)&&e.data.floor>=0&&e.data.floor<5){
      floor=e.data.floor;cafe?.dataFloor(floor);
    }
  });
  // 배달 체험은 직원 키·주소·주문 ID를 받지 않는다. 공개 상점가에서 숫자 표본만 복사한다.
  const routeFrame=$('routeFrame');
  let atRoute=false,routeReady=false,previous='',cartRequest=null;
  function shareOrders(){
    if(!atRoute||!hq.open||!routeReady||document.hidden||location.origin!==city)return;
    const rows=db.orders.slice(-24).map(o=>[o.shop,o.number,o.created,o.sum,...o.items]);
    const packet={type:'route-rows',rows,shop,known:!server||observedAt>0,
      online:!!connected&&(!server||checked&&performance.now()-lastRead<8500&&!cloud?.expired)};
    const key=JSON.stringify(packet);
    if(key!==previous){routeFrame.contentWindow.postMessage(packet,city);previous=key}
  }
  setInterval(shareOrders,800);
  window.addEventListener('message',e=>{
    if(e.origin!==city||e.source!==routeFrame.contentWindow||!atRoute||!hq.open)return;
    const d=e.data;
    if(d?.type==='route-ready'){routeReady=true;previous='';shareOrders()}
    if(d?.type==='route-close')hq.close();
    if(d?.type==='route-position'&&(d.m===null||Number.isFinite(d.m)&&d.m>=-1600&&d.m<=2170))cafe?.ride(d.m);
    // 추천은 빈 장바구니에만 한 항목을 담는다. 주문 제출은 기존 확인 버튼의 역할이다.
    if(d?.type==='route-cart'&&[0,1].includes(d.shop)&&Number.isInteger(d.item)&&d.item>=0&&d.item<6&&!busy){
      cartRequest={shop:d.shop,item:d.item};hq.close();
    }
  });
  // 주문당 주재료 사용 수량만 전송한다. 키, 매출, 고객 정보와 주문 ID는 전송하지 않는다.
  const industryFrame=$('industryFrame');
  let atIndustry=false,industrialReady=false,supplyVersion=0,priorSupply='',writing=false;
  let atFactory=false,atCity=false;
  // 금융센터는 같은 항목의 매장·입고·도시 원장을 읽고 별도의 가상 전표만 추가한다.
  let atFinance=false,atRetail=false,financeTab=0,shopTab=0;
  const moneyDesk=window.createFinanceDesk?.({
    cloud,frame:industryFrame,origin:city,
    open:()=>(atFinance||atRetail)&&atIndustry&&hq.open&&industrialReady,
    visible:()=>hq.open&&!atDC&&!atRoute&&(!atIndustry||atFinance||atRetail),
    mall:()=>atRetail&&atIndustry,rush:()=>['show','exit'].includes(cloud?.festival?.()?.summary?.phase),
    shopScene:(tab,summary)=>{shopTab=tab;cafe?.retail(tab,summary)},
    source:()=>({orders:db.orders.map(o=>[o.shop,o.number,o.sum]),
      fresh:!!connected&&checked&&observedAt>0&&performance.now()-lastRead<8500}),
    scene:(tab,summary)=>{financeTab=tab;cafe?.finance(tab,summary)}
  });
  function openFinance(){
    if(busy||writing)return;
    if(!atIndustry)showHQ(true,false,false,true);
    if(!hq.open)enterHQ('finance');else loadHall('finance');
  }
  $('financeStore').onclick=openFinance;
  $('financeOpen').onclick=openFinance;
  function openRetail(){
    if(busy||writing)return;
    if(!atIndustry)showHQ(true,false,false,true);
    if(!hq.open)enterHQ('retail');else loadHall('retail');
  }
  $('retailStore').onclick=$('retailOpen').onclick=openRetail;
  // 도시는 기존 상점가의 주문 수치와 전력 비용만 사용한다. 예매 방문 키는 이 통로로 받지 않는다.
  function urbanPacket(){
    const ledger=cloud?.festival?.(),work=cloud?.production?.();
    const rows=db.orders.map(o=>[o.shop,o.number,o.sum,o.items[0]+o.items[1]]);
    return {type:'industry-rows',rows,bonus:cloud?.retail?.()?.parking||0,events:ledger?.events||[],energy:Object.values(work||{}).reduce((n,r)=>n+r.won,0),
      known:!server||observedAt>0,online:!!ledger&&!!work&&!!connected&&(!server||checked&&performance.now()-lastRead<8500&&!cloud?.expired)};
  }
  function festivalPhase(){return cloud?.festival?.()?.summary?.phase||'calm'}
  function openCity(){
    if(busy||writing)return;
    if(!atIndustry)showHQ(true,false,false,true);
    if(!hq.open)enterHQ('city');else loadHall('city');
  }
  $('cityStore').onclick=openCity;
  $('cityOpen').onclick=openCity;
  function updateCity(){
    const s=cloud?.festival?.()?.summary,zone=$('cityStatus');
    const label=s?'빈자리 '+s.free+'/6 · 충전 '+s.kwh.toLocaleString('ko-KR')+'Wh · 입장 '+s.admitted+'명 · 관람객 '+s.people+'명 · 최고 혼잡 지수 '+s.peak+'% · 버스 '+s.bus+'대 · 주차·충전 '+s.won.toLocaleString('ko-KR')+'원':'공연과 교통 실습을 시작해 보세요.';
    if(zone.textContent!==label)zone.textContent=label;
  }

  // 두 화면이 같은 주문·입고 버전을 사용하므로 창 전환 중 오래된 응답으로 승인할 수 없다.
  function loadHall(factory){
    atFactory=factory===true;atCity=factory==='city';atFinance=factory==='finance';atRetail=factory==='retail';
    $('hqTitle').textContent=atRetail?'스마트 대형마트':atFinance?'금융센터':atCity?'스마트시티':factory?'스마트팩토리':'산업단지';
    const page=atRetail?'/retail/':atFinance?'/finance/':atCity?'/smart-city/':factory?'/smart-factory/':'/industry/';
    const src=city+page+'?embed=1'+(location.origin===city?'&street=1':'');
    if(atRetail){cafe?.headquarters(true,true,false,false,true);cafe?.retail(shopTab,null)}
    else if(atFinance){cafe?.headquarters(true,true,false,false,true);cafe?.finance(financeTab,null)}
    else if(atCity){cafe?.headquarters(true,true,false,false,true);cafe?.district(0,null)}
    else if(factory)cafe?.plant('plan',0);
    else cafe?.headquarters(true,true,false,false,true);
    priorSupply='';
    if(industryFrame.getAttribute('src')!==src){
      industrialReady=false;industryFrame.title=atRetail?'대형마트 실습':atFinance?'가상 금융센터 창구':atCity?'스마트시티 교통 및 공연 실습':factory?'스마트팩토리 생산 라인':'산업단지 수요 예측과 물류 실습';
      industryFrame.src=src;
    }else industryFrame.contentWindow.postMessage({type:'industry-open'},city);
    sendMaterial();
  }
  $('enterPlant').onclick=()=>{if(!busy&&atIndustry)enterHQ(true)};
  $('plantOpen').onclick=()=>{if(!busy){showHQ(true,false,false,true);loadHall(true)}};
  const plantStages={run:'가동 중',paused:'일시 정지',missing:'센서 확인',alarm:'이상 감지',repair:'정비 중',check:'검사 대기',hold:'불량 격리',ready:'출고 대기'};
  function productionStatus(){
    if(!hq.open||atIndustry||atDC||atRoute||document.hidden)return;
    updateCity();
    const rows=cloud?.production?.(),receipts=cloud?.journal?.(),area=$('plantStatus');
    if(!rows||!receipts){area.textContent='이 기기에서 생산 기록을 확인할 수 없습니다.';return}
    const entries=Object.values(rows),last=entries.at(-1),active=rows[receipts.length+1];
    if(!last){area.textContent='작업 지시 전 · 산업단지 발주를 확인하세요.';return}
    const total=entries.reduce((n,r)=>n+r.won,0),fmt=n=>n.toLocaleString('ko-KR');
    const qty=last.job.loads;
    area.textContent=last.job.batch+'차 · '+(active?plantStages[last.phase]:'매장 입고 완료')+
      ' · 원두 '+fmt(qty[0])+'g / 면 '+fmt(qty[1])+'g · 격리 '+fmt(last.held)+'g · 누적 예상 전력비 '+fmt(total)+'원';
  }
  setInterval(productionStatus,500);
  function materialPacket(){
    const receipts=cloud?.journal?cloud.journal():[];
    const rows=db.orders.map(o=>[o.shop,o.number,o.items[0]+o.items[1]]);
    const table=cloud?.production?.(),active=table?.[(receipts?.length||0)+1];
    return {type:'industry-rows',rush:festivalPhase()!=='calm',rows,receipts,job:active?.job||null,phase:active?.phase||null,invalid:table===null,known:!server||observedAt>0,
      online:!!connected&&(!server||checked&&performance.now()-lastRead<8500&&!cloud?.expired)};
  }
  // 별도 통로로 공급 상태만 전달한다. 서로 독립된 생산 기록을 변경할 때 기존 검수가 초기화되지 않는다.
  let lastRetail='',supplying=false;
  function sendRetailJobs(force=false){
    const data=cloud?.retail?.()?.supply||null,key=JSON.stringify([atFactory,data]);
    if(force||key!==lastRetail){
      lastRetail=key;industryFrame.contentWindow.postMessage({type:'retail-jobs',data},city);
    }
  }
  function sendMaterial(){
    if(!atIndustry||!hq.open||!industrialReady||document.hidden||location.origin!==city)return;
    if(atFinance||atRetail){moneyDesk?.refresh();return}
    if(!atCity)sendRetailJobs();
    const data=atCity?urbanPacket():materialPacket(),key=JSON.stringify(data);
    if(key===priorSupply)return;
    priorSupply=key;
    industryFrame.contentWindow.postMessage({...data,version:++supplyVersion},city);
  }
  setInterval(sendMaterial,650);
  window.addEventListener('message',async e=>{
    if(e.origin!==city||e.source!==industryFrame.contentWindow||!atIndustry||!hq.open)return;
    const d=e.data;
    if(d?.type==='industry-ready'){industrialReady=true;priorSupply='';sendMaterial()}
    if(d?.type==='industry-close'){hq.close();return}
    if(d?.type==='industry-hall'&&!writing){loadHall(d.factory===true);return}
    if(atFinance||atRetail){moneyDesk?.message(d);return}
    if(!atCity&&d?.type==='retail-jobs-ready'){sendRetailJobs(true);return}
    if(!atCity&&d?.type==='retail-supply'){
      const valid=()=>atIndustry&&hq.open&&!atCity&&!atFinance&&!atRetail&&d.plant===atFactory;
      if(!valid()||supplying)return;
      supplying=true;
      try{
        const message=await moneyDesk.supply(d,valid);
        if(valid()){sendRetailJobs(true);industryFrame.contentWindow.postMessage({type:'retail-result',message},city)}
      }finally{supplying=false}
      return;
    }
    if(atCity&&d?.type==='city-view'&&Number.isInteger(d.tab)&&d.tab>=0&&d.tab<5){
      cafe?.district(d.tab,d.data);return;
    }
    if(atCity&&d?.type==='city-write'&&!writing){
      writing=true;
      let ok=false;
      try{
        const data=urbanPacket();
        const unchanged=()=>atCity&&atIndustry&&hq.open&&d.version===supplyVersion&&JSON.stringify(urbanPacket())===priorSupply;
        if(data.online&&data.known&&unchanged())ok=await cloud.appendCity(d.next,unchanged);
      }catch{}finally{writing=false}
      industryFrame.contentWindow.postMessage({type:'city-saved',ok},city);
      priorSupply='';sendMaterial();return;
    }
    if(atCity)return;
    if(atFactory&&d?.type==='industry-scene'&&[0,1].includes(d.line)){
      cafe?.plant(d.phase,d.line);return;
    }
    if(atFactory&&d?.type==='industry-advance'&&!writing){
      writing=true;
      let ok=false;
      try{
        const data=materialPacket();
        const same=()=>atIndustry&&atFactory&&hq.open&&d.version===supplyVersion&&JSON.stringify(materialPacket())===priorSupply;
        if(data.online&&data.known&&same()&&plantStages[d.record?.phase]&&Number.isSafeInteger(d.record?.won)&&Number.isSafeInteger(d.record?.held)){
          ok=await cloud.advance(d.record,same);
        }
      }catch{}finally{writing=false}
      industryFrame.contentWindow.postMessage({type:'industry-saved',ok},city);
      priorSupply='';sendMaterial();return;
    }
    if(!atFactory&&d?.type==='industry-position'&&(d.x===null||Number.isFinite(d.x)&&d.x>=-77&&d.x<=12.8))cafe?.freight(d.x);
    if(atFactory||d?.type!=='industry-confirm'||writing||location.origin!==city)return;
    writing=true;
    let ok=false;
    try{
      const data=materialPacket(),row=d.receipt;
      const current=()=>atIndustry&&hq.open&&d.version===supplyVersion&&JSON.stringify(materialPacket())===priorSupply;
      if(data.known&&data.online&&data.receipts&&Array.isArray(row)&&current()&&[0,1].every(i=>
        row[i]===Math.max(0,...data.rows.filter(r=>r[0]===i).map(r=>r[1])))){
        ok=await cloud.receive(row,JSON.stringify(data.receipts),current);
      }
    }catch{}finally{writing=false}
    industryFrame.contentWindow.postMessage({type:'industry-result',ok},city);
    priorSupply='';sendMaterial();
  });
  function showHQ(active,dc=false,route=false,industry=false){
    atIndustry=active&&industry;
    document.body.toggleAttribute('data-industry',atIndustry);
    $('industryStore').setAttribute('aria-pressed',atIndustry);
    industryFrame.hidden=!atIndustry;
    atRoute=active&&route;
    document.body.toggleAttribute('data-route',atRoute);
    $('routeStore').setAttribute('aria-pressed',atRoute);
    routeFrame.hidden=!atRoute;
    atDC=active&&dc;
    document.body.toggleAttribute('data-center',atDC);
    $('dcStore').setAttribute('aria-pressed',atDC);
    $('hqTitle').textContent=atIndustry?'산업단지':atRoute?'배달센터':atDC?'IT 데이터센터':'본사 운영실';
    $('hqEntrance').querySelector('span').textContent=atIndustry?'농장·제면소에서 매장 입고까지':atRoute?'메뉴 추천부터 조리와 배차까지':atDC?'주문 처리와 장애 복구 · 5개 층':'매출·재고 현황과 프로젝트 실습';
    $('enterHQ').firstChild.textContent=atIndustry?'산업단지 입장 ':atRoute?'배달센터 입장 ':atDC?'데이터센터 입장 ':'본사 들어가기 ';
    dcFrame.hidden=!atDC;
    atHQ=active;
    document.body.toggleAttribute('data-hq',active);
    $('hqEntrance').hidden=!active;
    $('hqStore').setAttribute('aria-pressed',active&&!dc&&!route&&!industry);
    $('cafeStore').setAttribute('aria-pressed',!active&&!shop);
    $('bistroStore').setAttribute('aria-pressed',!active&&!!shop);
    $('world').setAttribute('aria-label',atIndustry?'산업단지. 물류센터를 눌러 입장하세요.':atRoute?'배달센터. 건물을 누르거나 배달센터 입장을 선택하세요.':atDC?'IT 데이터센터. 건물을 누르거나 데이터센터 입장을 선택하세요.':active?'Flow 본사. 건물을 누르거나 본사 들어가기를 선택하세요.':
      (shop?'토끼 식당':'고양이 카페')+'. 드래그나 방향키로 둘러보고 더하기와 빼기 키로 확대, 축소하세요.');
    cafe?.headquarters(active,false,atDC,atRoute,atIndustry);
  }
  function enterHQ(factory=false){
    if(!atHQ||hq.open)return;
    hq.showModal();
    cafe?.headquarters(true,true,atDC,atRoute,atIndustry);
    if(atIndustry){
      loadHall(factory==='retail'?'retail':factory==='finance'?'finance':factory==='city'?'city':factory===true);return;
    }
    if(atRoute){
      previous='';
      if(!routeFrame.hasAttribute('src'))routeFrame.src=city+'/delivery-lab/?embed=1'+(location.origin===city?'&street=1':'');
      else routeFrame.contentWindow.postMessage({type:'route-open'},city);
      shareOrders();return;
    }
    if(atDC){
      cafe?.dataFloor(floor);lastPacket='';
      if(!dcFrame.hasAttribute('src'))dcFrame.src=city+'/data-center/?embed=1'+(location.origin===city?'&street=1':'');
      sendRows();return;
    }
    // 외출 중 새 주문이 있으면 현황을 먼저 보여 주고 실습 입력은 그대로 둔다.
    if(db.orders.length!==lastCount||!$('hqReport').hidden)selectHQ(false);
    else cafe?.project(labIndex);
  }
  function selectHQ(labs){
    $('showReport').setAttribute('aria-pressed',!labs);
    $('showLabs').setAttribute('aria-pressed',labs);
    $('hqReport').hidden=labs;
    frame.hidden=!labs||!labReady;
    $('hqLoading').hidden=!labs||labReady;
    if(!labs){$('hqReport').scrollTop=0;report.show();return}
    cafe?.project(labIndex);
    // 장부 키와 검색 문자열을 전달하지 않는다. 닫았다 열어도 새 요청을 보내지 않는다.
    if(!frame.hasAttribute('src')){
      frame.src=city+'/flow-city/office.html';
      setTimeout(()=>{
        if(!labReady)$('hqLoading').querySelector('p').textContent='운영실 연결이 지연되고 있어요. 인터넷 연결을 확인해 주세요.';
      },12000);
    }
  }
  window.addEventListener('message',e=>{
    if(atIndustry||atDC||atRoute||e.origin!==city||e.source!==frame.contentWindow)return;
    if(e.data?.type==='flow-office-close'&&hq.open){hq.close();return}
    if(e.data?.type!=='flow-office')return;
    const index=projects.indexOf(e.data.project);
    if(index<0)return;
    labReady=true;labIndex=index;
    if($('hqReport').hidden){
      frame.hidden=false;$('hqLoading').hidden=true;
      cafe?.project(index);
    }
  });
  $('showReport').onclick=()=>selectHQ(false);
  $('showLabs').onclick=()=>selectHQ(true);
  $('hqStore').onclick=()=>{if(!busy){if(atHQ&&!atDC&&!atRoute&&!atIndustry)enterHQ();else showHQ(true)}};
  $('industryStore').onclick=()=>{if(!busy){if(atIndustry)enterHQ();else showHQ(true,false,false,true)}};
  $('routeStore').onclick=()=>{if(!busy){if(atRoute)enterHQ();else showHQ(true,false,true)}};
  $('dcStore').onclick=()=>{if(!busy){if(atDC)enterHQ();else showHQ(true,true)}};
  $('world').addEventListener('headquarters',enterHQ);
  $('enterHQ').onclick=enterHQ;
  $('leaveHQ').onclick=()=>hq.close();
  hq.onclose=()=>{
    if(atIndustry)industryFrame.contentWindow.postMessage({type:'industry-stop'},city);
    const target=atIndustry?(atRetail?'retailStore':atFinance?'financeStore':atCity?'cityStore':'industryStore'):atRoute?'routeStore':atDC?'dcStore':'hqStore';
    if(atRoute)routeFrame.contentWindow.postMessage({type:'route-stop'},city);
    if(!atDC&&!atRoute&&!atIndustry)lastCount=db.orders.length;
    showHQ(false);$(target).focus({preventScroll:true});
    if(cartRequest){
      const {shop:index,item}=cartRequest;cartRequest=null;
      pick(index);
      const key=index+'/kiosk/',draft=drafts.get(key);
      const empty=!draft||!draft.locked&&!draft.items.some(Boolean);
      if(empty)drafts.set(key,{id:draft?.id||Town.code(),items:menus[index].map((_,i)=>Number(i===item)),locked:false});
      open('kiosk');
      if(!empty)note('기존 장바구니를 유지했습니다. 메뉴를 확인해 주세요.');
    }
  };
  function open(name,sub=''){
    if(busy)return;
    mode=sub;tab=name;note('');
    if(!suite.open)suite.showModal();
    render();main.scrollTop=0;
    const link=$('officeTabs').querySelector('[aria-pressed="true"]');
    if(link)link.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  $('visit').onclick=()=>open(shop?'wait':'kiosk');
  $('manager').onclick=()=>open('pos');
  $('track').onclick=()=>open('did');
  $('officeClose').onclick=()=>suite.close();
  suite.oncancel=e=>{if(busy)e.preventDefault()};
  $('world').addEventListener('pos',()=>open('pos'));
  for(const name of ['wait','kiosk','did','table'])$('world').addEventListener(name,()=>open(name));
  function render(){
    $('shopTitle').textContent=stores[shop];
    $('officeTabs').innerHTML=Object.entries(sections).map(([key,txt])=>
      '<button data-tab="'+key+'" aria-pressed="'+(key===tab)+'">'+txt+'</button>').join('');
    suite.dataset.tab=tab;
    if(mode==='cart'||tab==='kiosk')return renderCart();
    if(tab==='qr')return renderQR();
    if(tab==='pos')return renderPos();
    if(tab==='wait')return renderWait();
    if(tab==='table')return renderTable();
    if(tab==='did')return renderBoard();
    if(tab==='sales')return renderSales();
    if(tab==='manage')return renderShop();
  }
  $('officeTabs').onclick=e=>{if(e.target.dataset.tab)open(e.target.dataset.tab)};
  const drafts=new Map();
  function renderCart(){
    const guest=tab==='table'?seated(db,shop,seat):null;
    if(tab==='table'&&!guest){mode='';return renderTable()}
    const key=[shop,tab,guest?.id].join('/');
    if(!drafts.has(key))drafts.set(key,{id:Town.code(),items:menus[shop].map(()=>0),locked:false});
    const d=drafts.get(key);
    if(spring&&!db.shops)return void(main.innerHTML=blank('매장 설정을 확인하고 있어요.'));
    main.innerHTML='<div class="strip"><strong>'+(guest?seat+'번 테이블':tab==='qr'?'휴대폰 주문':tab==='pos'?'직원 주문':'메뉴 선택')+
      '</strong><span>최대 10개 · 실제 결제 없음</span>'+(tab==='kiosk'?'':button('돌아가기','back'))+'</div>'+
      MenuView.menu(shop,d.items);
    MenuView.bind(main,shop,d.items,async()=>{
      if(busy)throw Error();
      lock(true);
      try{
        await dispatch({type:'order',id:d.id,channel:tab,items:d.items.slice(),seat:guest?.seat||0,visit:guest?.id||''});
        drafts.delete(key);
        suite.close();view(false);
        const ordered=records().find(o=>o.id===d.id);
        if(ordered?.auto&&ordered.at<=now())cafe?.follow();
        stamp='';refresh();
      }catch(e){
        note(e.message);
        d.locked=d.locked||!e.rejected;throw e;
      }finally{lock(false)}
    },d.locked,db.shops?.[shop]);
  }
  function renderQR(){
    if(cloud?.expired){main.innerHTML=blank('체험 시간이 끝났어요. 새로고침하면 새 QR을 받을 수 있어요.');return}
    const address=cloud?.relay?internetLinks[shop]:links[shop],remote=address&&!address.startsWith('http://127.');
    const internet=address?.startsWith('https://');
    main.innerHTML='<div class="scan"><div id="matrix"></div><div><h3>휴대폰에서 주문하기</h3><p>'+
      (bridgeDown?'인터넷 주문 연결을 다시 확인하고 있어요.':internet?'LTE·5G나 다른 Wi-Fi에서도 주문할 수 있어요. 휴대폰 카메라로 QR을 찍어 주세요.'+(cloud?.relay?' 이 창을 열어 두세요.':''):remote?'PC와 같은 공유기의 Wi-Fi에 연결한 뒤 휴대폰 카메라로 QR을 찍어 주세요.':address?'현재 이 PC에서만 연결돼요. 새 창에서 손님 화면을 열고 이 창의 POS와 비교해 보세요.':spring?'매장의 QR 주소를 확인하고 있어요.':'파일 체험에서는 이 화면에서 QR 주문을 연습할 수 있어요. 실제 코드는 로컬 서버에서 발급해요.')+
      '</p>'+(remote&&spring?'<label class="qrWatch"><input id="watchScene" type="checkbox" '+(watchScene?'checked':'')+'>주문이 들어오면 3D 매장 보기</label>':'')+
      (address?'<a class="wide primary" target="_blank" rel="noopener" href="'+address+'">손님 화면 새 창으로 열기</a>':'')+
      button('이 화면에서 주문','cart','','wide')+'</div></div>';
    if($('watchScene'))$('watchScene').onchange=e=>{watchScene=e.target.checked};
    if(address){
      const qr=qrcode(0,'M');qr.addData(address);qr.make();
      $('matrix').innerHTML=qr.createSvgTag({cellSize:5,margin:20,scalable:true});
    }else $('matrix').remove();
  }
  function renderPos(){
    const rows=records().slice().reverse(),auto=db.auto[shop];
    const entry=o=>'<div class="receiptRow"><div>'+showCode(o)+'<p>'+lines(o)+'</p><b>'+won(o.sum)+'</b>'+button('처리 흐름','inspect',o.id,'inspectLink')+'</div><aside><strong>'+stages[step(o)]+'</strong>'+
      (!o.auto&&o.step<3?button(['제조 시작','호출하기','전달 완료'][o.step],'advance',o.id,'primary'):o.auto&&step(o)<3?'<small>자동 진행</small>':'')+'</aside></div>';
    main.innerHTML='<div class="strip"><strong>진행 중 '+active().length+'건</strong>'+button(auto?'자동 진행 켜짐':'직접 처리 중','mode',auto?'0':'1','toggle')+
      button('직원 주문','cart','','primary')+'</div><p class="sub">진행 방식은 다음 주문부터 적용돼요. 주문 번호는 DID와 같아요.</p>'+
      (rows.length?rows.filter(o=>step(o)<3).reverse().map(entry).join('')+rows.filter(o=>step(o)===3).slice(0,15).map(entry).join(''):blank('주문을 기다리고 있어요. 키오스크나 직원 주문으로 시작하세요.'));
  }
  function renderWait(){
    const q=queue(),free=[1,2,3].filter(n=>!seated(db,shop,n));
    const next=q.find(w=>w.status==='대기');
    main.innerHTML='<div class="strip"><strong>대기 '+q.filter(w=>w.status==='대기').length+'팀</strong><span>빈 테이블 '+free.length+'개</span>'+button('테이블 보기','tables')+'</div>'+
      '<div class="register"><label>인원 <select id="people">'+[1,2,3,4].map(n=>'<option '+(n===people?'selected':'')+' value="'+n+'">'+n+'명</option>').join('')+'</select></label>'+
      button('대기 등록','wait','','primary')+'</div>'+
      (q.length?q.map(w=>'<div class="receiptRow"><div><b>대기 '+w.number+'번 · '+w.people+'명</b><p>'+w.status+(w.seat?' · '+w.seat+'번 테이블':'')+'</p></div><div class="controls">'+
        (w===next?button('호출','call',w.id,'primary'):'')+
        (w.status==='호출'?free.map(n=>button(n+'번 착석','seat',w.id+':'+n,'primary')).join(''):'')+
        (w.seat?button('메뉴 주문','table',w.seat):button('취소','cancel',w.id))+'</div></div>').join(''):blank('인원을 선택하고 대기 등록을 눌러 주세요.'));
    $('people').onchange=e=>{people=+e.target.value};
  }
  function renderTable(){
    main.innerHTML='<div class="strip"><strong>테이블오더</strong>'+button('대기 등록 · 착석','waiting')+'</div>'+
      [1,2,3].map(n=>{
        const w=seated(db,shop,n);
        const orders=w?records().filter(o=>o.visit===w.id):[];
        return '<div class="receiptRow"><div><strong>'+n+'번 테이블</strong><p>'+
          (w?w.people+'명 · '+orders.length+'건 · '+won(orders.reduce((s,o)=>s+o.sum,0)):'빈자리')+'</p>'+
          orders.map(o=>'<small>'+o.number+'번 · '+lines(o)+' · '+stages[step(o)]+'</small>').join('')+'</div>'+
          (w?'<div class="controls">'+button('메뉴 주문','table',n,'primary')+button('퇴장','leave',w.id)+'</div>':'')+'</div>';
      }).join('');
  }
  function renderBoard(){
    const rows=active();
    const column=(title,codes)=>'<div><h3>'+title+'</h3><strong>'+ (codes.join('　')||'—')+'</strong></div>';
    main.innerHTML='<div class="did">'+column('준비 완료',rows.filter(o=>step(o)===2).map(o=>o.number))+
      column('준비 중',rows.filter(o=>step(o)<2).map(o=>o.number))+column('입장할 대기 번호',queue().filter(w=>w.status==='호출').map(w=>w.number))+'</div>'+
      '<div class="strip"><span>호출된 번호만 준비 완료에 표시해요.</span>'+button('POS 보기','pos')+'</div>';
  }
  // 매장 설정을 바꿔도 이미 접수한 주문은 그대로 처리한다.
  function renderShop(){
    const s=db.shops?.[shop];
    if(!s){main.innerHTML=blank('매장 정보를 확인하고 있어요.');return}
    main.innerHTML='<div class="strip"><strong>'+(s.accepting?'신규 주문 접수 중':'신규 주문 중지')+'</strong>'+
      button(s.accepting?'접수 중지':'접수 재개','accepting',s.accepting?'0':'1','primary')+'</div>'+
      '<p class="sub">기존 주문과 다른 가게에는 영향을 주지 않아요.</p>'+
      s.menu.map((m,i)=>'<div class="receiptRow"><div><b>'+menus[shop][i][0]+'</b><p>'+won(m.price)+' · '+(m.available?'판매 중':'품절')+'</p></div>'+
        button(m.available?'품절 설정':'판매 재개','available',i+':'+(m.available?'0':'1'))+'</div>').join('');
  }
  async function statement(el){
    try{
      const res=web?await cloud.statement():await fetch('/street/v1/statement',{cache:'no-store',signal:AbortSignal.timeout(6500)});
      if(!res.ok)throw Error();
      const lines=await res.json();
      if(!el.isConnected)return;
      el.innerHTML='<h3>정산 예정액</h3><p class="sub">'+(web?'온라인 체험':'SettlementFlow')+' · 한국시간 전달일 기준 · 모의 수수료 3%</p>';
      if(!lines.length)el.append('아직 전달 완료된 주문이 없어요.');
      for(const r of lines){
        const row=document.createElement('div');row.className='receiptRow';
        const label=document.createElement('span'),amount=document.createElement('b');
        label.textContent=r.day+' · '+stores[r.shop]+' '+r.count+'건 · 수수료 '+won(r.fee);
        amount.textContent=won(r.net);
        row.append(label,amount);el.append(row);
      }
    }catch{
      if(el.isConnected)el.innerHTML='정산 금액을 확인하지 못했어요. '+button('다시 조회','reload');
    }
  }
  function renderSales(){
    main.innerHTML=(spring?'<section id="statement" aria-live="polite">정산 내역 조회 중…</section>':'')+'<div class="strip"><strong>두 매장 주문 장부</strong><span>이번 장부 누적 · 모의 금액</span></div>'+
      stores.map((s,i)=>{
        const rows=db.orders.filter(o=>o.shop===i);
        const sum=items=>won(items.reduce((a,o)=>a+o.sum,0));
        return '<h3>'+s+'</h3><div class="line"><strong>접수 '+rows.length+'건</strong><b>'+sum(rows)+'</b></div>'+
          Object.entries(channels).map(([key,title])=>{
            const found=rows.filter(o=>o.channel===key);
            return '<div class="line"><span>'+title+' '+found.length+'건</span><span>'+sum(found)+'</span></div>';
          }).join('')+'<div class="line"><strong>전달 완료</strong><b>'+sum(rows.filter(o=>step(o)===3))+'</b></div>';
      }).join('')+'<p class="sub">기존 공개 API의 주문과 정산 연습 예시는 합산하지 않아요.</p>';
    if(spring)statement($('statement'));
  }
  function lock(value){
    busy=value;$('officeClose').disabled=value;$('officeTabs').inert=value;
    main.inert=value;
  }
  main.addEventListener('click',async e=>{
    const a=e.target.closest('[data-act]');if(busy||!a)return;
    const {act,key}=a.dataset;
    if(act==='inspect'){suite.close();suite.dispatchEvent(new CustomEvent('inspect',{detail:shop+'-'+key}));return}
    if(act==='reload')return renderSales();
    if(act==='cart')return open(tab,'cart');
    if(act==='back')return open(tab);
    if(act==='tables')return open('table');
    if(act==='waiting')return open('wait');
    if(act==='pos')return open('pos');
    if(act==='table'){seat=+key;return open('table','cart')}
    lock(true);note('');
    try{
      const [id,n]=key.split(':');
      if(act==='accepting')await dispatch({type:act,enabled:key==='1'});
      else if(act==='available')await dispatch({type:act,slot:+id,enabled:n==='1'});
      else if(act==='mode')await dispatch({type:'mode',auto:key==='1'});
      else if(act==='wait'){
        waitKey||=Town.code();await dispatch({type:'wait',people,id:waitKey});waitKey='';
      }else if(act==='advance'){
        const row=records().find(o=>o.id===key);await dispatch({type:act,id,step:row.step});
      }else await dispatch({type:act,id,seat:+n});
      if(act==='seat'){seat=+n;tab='table'}
    }catch(err){note(err.message)}
    finally{lock(false);render()}
  });
  // 이 체험의 카운터 주문도 로컬 매장 POS에 한 건만 반영한다.
  async function counter(id,cups){
    const result=await dispatch({type:'order',shop:0,id,items:[cups,0,0,0,0,0],channel:'counter'});
    return result.created;
  }
  // PC 바로가기에는 매장과 화면만 넣고 손님용 키는 실행 중인 서버에서 읽는다.
  if(spring){
    const query=new URLSearchParams(location.search);
    const page=query.has('qr')?'qr':'pos',store=query.get(page);
    if(store==='cafe'||store==='bistro'){
      if(store==='bistro')pick(1);
      open(page);
    }
  }
  const params=new URLSearchParams(location.search);
  if(params.get('retail')==='live'&&!['dev','qr','pos'].some(k=>params.has(k))){
    openRetail();
  }else if(params.get('finance')==='live'&&!['dev','qr','pos'].some(k=>params.has(k))){
    openFinance();
  }else if(params.get('city')==='live'&&!['dev','qr','pos'].some(k=>params.has(k))){
    openCity();
  }else if(['1','live'].includes(params.get('factory'))&&!['dev','qr','pos'].some(k=>params.has(k))){
    showHQ(true,false,false,true);
    if(params.get('factory')==='live')enterHQ(true);
  }else if(['1','live'].includes(params.get('industry'))&&!['dev','qr','pos'].some(k=>params.has(k))){
    showHQ(true,false,false,true);
    if(params.get('industry')==='live')enterHQ();
  }else if(['1','live'].includes(params.get('delivery'))&&!['dev','qr','pos'].some(k=>params.has(k))){
    showHQ(true,false,true);
    if(params.get('delivery')==='live')enterHQ();
  }else if(['1','live'].includes(params.get('dc'))&&!['dev','qr','pos'].some(k=>params.has(k))){
    showHQ(true,true);
    if(params.get('dc')==='live')enterHQ();
  }else if(['1','live'].includes(params.get('hq'))&&!['dev','qr','pos'].some(k=>params.has(k))){
    showHQ(true);
    if(params.get('hq')==='live')enterHQ();
  }
  refresh();poll();setInterval(refresh,300);
  if(server){
    // 알림에는 주문 정보가 없다. 끊김·복귀와 커밋 후 응답 유실도 주기적 원장 조회로 보완한다.
    let live=false,last=0;
    if(cloud?.relay){
      setInterval(()=>cloud.bridge({...db,offset},urls=>{
        if(bridgeDown===!urls&&internetLinks[0]===urls?.[0])return;
        bridgeDown=!urls;internetLinks=urls||[];
        if(suite.open&&tab==='qr'&&!mode)renderQR();
      }),1100);
    }
    if(web)document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});
    if(spring&&!web&&window.EventSource){
      const events=new EventSource('/street/v1/updates');
      events.onmessage=()=>{live=true;last=Date.now();poll()};
      events.onerror=()=>{live=false};
      document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});
    }
    setInterval(()=>{if(!live||Date.now()-last>=4000){last=Date.now();poll()}},1100);
  }
  // 개발자 창은 같은 장부를 구독한다. 조회에는 직원 권한만 사용하고 손님 링크에는 이력을 넣지 않는다.
  function snapshot(){
    return {db,web,server,spring,connected,expired:!!cloud?.expired,shop,
      now:connected?now():observedAt,link:cloud?.relay?internetLinks[shop]:links[shop]};
  }
  async function history(o){
    const res=web?await cloud.trace(o.shop,o.id):await fetch('/street/v1/trace?'+new URLSearchParams({shop:o.shop,id:o.id}),
      {cache:'no-store',signal:AbortSignal.timeout(6500)});
    if(!res.ok)throw Error('처리 기록 조회 실패');
    return res.json();
  }
  return {open,counter,shop:()=>shop,snapshot,history,pick};
}

// 매장별 실습용 기초 수량과 메뉴 한 개당 사용량. 단가나 판매 여부는 바꾸지 않는다.
// 같은 원료는 한 매장 안에서만 합치고, 같은 메뉴라도 카페와 식당의 재고를 분리한다.
const shopSupplies=[
  [['원두',900,'g'],['우유',3600,'mL'],['말차',200,'g'],['딸기청',900,'g'],['크루아상',20,'개'],['딸기 케이크',16,'조각']],
  [['파스타면',3000,'g'],['토마토소스',2400,'g'],['버섯',900,'g'],['생크림',1800,'mL'],['밥',4000,'g'],['달걀',40,'개'],['샐러드 채소',1800,'g'],['레몬청',1200,'mL'],['딸기 케이크',12,'조각']]
];
const shopRecipes={
  coffee:{원두:18},latte:{원두:18,우유:180},matcha:{말차:10,우유:180},berry:{딸기청:45,우유:180},
  bread:{크루아상:1},cake:{'딸기 케이크':1},pasta:{파스타면:100,토마토소스:120},
  cream:{파스타면:100,버섯:60,생크림:120},rice:{밥:200,달걀:2},salad:{'샐러드 채소':120},lemon:{레몬청:60}
};

// 원장 전체를 기준으로 재구성한다. 결과 유실 후 재조회, 순서가 바뀐 응답, 장부 복원은 추가 출고가 아니다.
function shopReport(town,orders,asOf,inbound=[]){
  const shops=shopSupplies.map(list=>({
    amount:0,delivered:0,count:0,
    stock:Object.fromEntries(list.map(([name,start,unit])=>[name,{name,start,unit,used:0,left:start}]))
  }));
  // 레시피와 원매출은 유지하고 확정된 원두·면 입고만 잔량에 더한다.
  for(const [shop,name] of ['원두','파스타면'].entries()){
    const stock=shops[shop].stock[name];
    stock.received=inbound.reduce((sum,r)=>sum+r[3+shop],0);
    stock.left+=stock.received;
  }
  const seen=new Map(),receipts=[];
  let amount=0,delivered=0,completed=0;
  for(const o of orders){
    const shop=shops[o.shop],menu=town.menus[o.shop],key=o.shop+'/'+o.id;
    if(!shop||!o.id||!Number.isSafeInteger(o.sum)||o.sum<0||!Number.isSafeInteger(o.number)||
      !Number.isSafeInteger(o.created)||!Number.isSafeInteger(o.at)||!Object.hasOwn(town.channels,o.channel)||
      !Array.isArray(o.items)||o.items.length!==menu.length||!o.items.every(n=>Number.isInteger(n)&&n>=0&&n<=10)||
      o.items.reduce((a,b)=>a+b,0)!==o.qty||o.qty<1||o.qty>10)throw Error('영수증 확인 필요');
    const signature=[o.number,o.sum,o.channel,...o.items].join('/');
    if(seen.has(key)){
      if(seen.get(key)!==signature)throw Error('동일 번호의 영수증 불일치');
      continue;
    }
    seen.set(key,signature);
    const stage=town.status(o,asOf),used=new Map(),items=[];
    if(!Number.isInteger(stage)||!town.stages[stage])throw Error('주문 상태 확인 필요');
    o.items.forEach((qty,i)=>{
      if(!qty)return;
      const [name,,kind]=menu[i];
      items.push(name+' × '+qty);
      for(const [part,perItem] of Object.entries(shopRecipes[kind])){
        const row=shop.stock[part],delta=perItem*qty;
        row.used+=delta;row.left-=delta;
        used.set(row,(used.get(row)||0)+delta);
      }
    });
    // 전달 완료는 정산 대상이 되는 시점이다. 금액은 현재 메뉴 가격 대신 접수 영수증을 따른다.
    amount+=o.sum;shop.amount+=o.sum;shop.count++;
    if(stage===3){delivered+=o.sum;shop.delivered+=o.sum;completed++}
    receipts.push({shop:o.shop,number:o.number,sum:o.sum,created:o.created,stage,channel:town.channels[o.channel],
      items:items.join(' · '),change:[...used].map(([r,n])=>r.name+' −'+n.toLocaleString('ko-KR')+r.unit).join(' · ')});
  }
  receipts.sort((a,b)=>b.created-a.created||b.number-a.number);
  return {amount,delivered,completed,shops,receipts};
}
if(typeof module!=='undefined')module.exports={shopReport,shopRecipes,shopSupplies};

// 화면 갱신 실패가 주문 접수 결과에 영향을 주지 않도록 본사는 독립적인 읽기 전용 구독자로 둔다.
function mountShopReport(cafe,read){
  const $=id=>document.getElementById(id),{won}=MenuView;
  const fmt=n=>n.toLocaleString('ko-KR');
  const clock=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  const update=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value};
  const write=(id,html)=>{if($(id).innerHTML!==html)$(id).innerHTML=html};
  let report,selected=null,signature='',monitor='';
  function stock(){
    if(!report)return;
    const index=selected??report.receipts[0]?.shop??0,rows=report.shops[index].stock;
    $('stockCafe').setAttribute('aria-pressed',index===0);
    $('stockBistro').setAttribute('aria-pressed',index===1);
    update('hqCaption',Town.stores[index]+' · 접수 기준 모의 재고');
    const amount=(n,r)=>fmt(n)+r.unit;
    write('hqItems',Object.values(rows).map(r=>{
      const low=r.left<=r.start*.2;
      const left=r.left<0?'부족 '+amount(-r.left,r):r.left===0?'소진':amount(r.left,r);
      return '<tr><th scope="row">'+r.name+'</th><td>'+amount(r.start,r)+(r.received?'<br>입고 +'+amount(r.received,r):'')+'</td><td>'+(r.used?'−'+amount(r.used,r):'—')+
        '</td><td class="'+(low?'low':'')+'">'+left+'<meter min="0" max="'+(r.start+(r.received||0))+'" value="'+Math.max(0,r.left)+'" aria-label="'+r.name+' 잔량"></meter></td></tr>';
    }).join(''));
    write('hqRecipe',Town.menus[index].map(([name,,kind])=>'<div class="hqLine"><b>'+name+'</b><span>'+
      Object.entries(shopRecipes[kind]).map(([part,n])=>part+' '+amount(n,rows[part])).join(' · ')+'</span></div>').join(''));
  }
  $('stockCafe').onclick=()=>{selected=0;stock()};
  $('stockBistro').onclick=()=>{selected=1;stock()};
  function row(o,recent){
    return '<div class="hqLine"><strong>'+(recent?'최근 · ':'')+Town.stores[o.shop]+' '+o.number+'번</strong><b>+'+won(o.sum)+'</b></div>'+
      '<p>'+clock.format(o.created)+' · '+o.channel+' · '+Town.stages[o.stage]+'</p><div>'+o.items+'</div><div class="hqUsage">'+o.change+'</div>';
  }
  function draw(){
    const {receipts,amount,delivered,shops}=report;
    update('hqAmount',won(amount));update('hqDelivered',won(delivered));update('hqPending',won(amount-delivered));
    $('hqShare').style.width=(amount?shops[0].amount*100/amount:0)+'%';
    $('hqShare').parentElement.classList.toggle('empty',!amount);
    write('hqTotals',shops.map((s,i)=>'<div><strong>'+Town.stores[i]+' · '+s.count+'건</strong><b>'+won(s.amount)+
      '</b><span>전달 완료 '+won(s.delivered)+'</span></div>').join(''));
    write('hqRecent',receipts.length?row(receipts[0],true):'아직 주문이 없어요. 카페나 식당에서 주문하면 금액과 사용한 재료가 여기에 표시돼요.');
    write('hqReceipts',receipts.length?receipts.map(o=>'<article>'+row(o,false)+'</article>').join(''):'<p>접수된 주문이 없어요.</p>');
    stock();$('hqFigures').hidden=false;
  }
  function tick(){
    if(document.body.hasAttribute('data-center')||document.body.hasAttribute('data-route')||document.body.hasAttribute('data-industry')||!$('hqRoom').open||document.hidden)return;
    const {db,connected,server,observedAt,lastRead,expired,checked,receipts}=read();
    const valid=!server||observedAt>0;
    const stale=server&&(!connected||performance.now()-lastRead>8500);
    const time=server?observedAt:Date.now();
    let state=expired?'체험 종료 · 새로고침 필요':!server?'오프라인 체험':!valid&&!checked?'장부 연결 중':
      stale?(valid?'연결 끊김 · 마지막 조회':'연결 재시도 중'):'실시간 연결';
    let issue=stale&&checked;
    if(valid){
      // 서버 장부는 서버가 조회한 시각까지만 확정한다. 오프라인 시연만 이 기기 시계를 쓴다.
      const key=[db.revision,JSON.stringify(receipts),...db.orders.map(o=>Town.status(o,time))].join('/');
      try{
        if(key!==signature){
          if(!receipts)throw Error('입고 이력 확인 필요');
          report=shopReport(Town,db.orders,time,receipts);
          draw();signature=key;
        }
        update('hqTime',clock.format(time)+' KST 기준');
      }catch{
        issue=true;state='장부 확인 필요';$('hqFigures').hidden=true;signature='';report=null;update('hqTime','');
      }
    }
    update('hqState',state);$('hqState').classList.toggle('stale',issue);
    update('hqCount',report?(issue?'확인 중':report.receipts.length+'건'):'');
    const next=issue||!report?state:'접수 '+won(report.amount);
    if(!$('hqReport').hidden&&monitor!==next){cafe?.salesBoard(next);monitor=next}
  }
  return {tick,show(){monitor='';selected=null;tick();stock()}};
}
