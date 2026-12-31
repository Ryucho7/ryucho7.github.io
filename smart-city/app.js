// 원본 매장과 예매의 쓰기 API를 호출하지 않고 숫자 표본만 도시 계산으로 넘긴다.
'use strict';
const $=id=>document.getElementById(id),city='https://ryucho7.github.io',api='https://ou88dpe9f9.execute-api.ap-southeast-2.amazonaws.com/smart-city/v1';
const projects=[["parking","주차","주차 관제","ParkingFlow"],["charge","충전","전기차 충전","ChargeFlow"],["transit","버스","도시 순환버스","TransitFlow"],["access","입장","공연장 입장","AccessFlow"],["crowd","광장","광장 혼잡도","CrowdFlow"]];
const params=new URLSearchParams(location.search),embed=parent!==window&&params.has('embed'),street=embed&&params.has('street');
if(embed)document.body.classList.add('embedded');
const send=(type,extra={})=>{if(embed)parent.postMessage({type:'industry-'+type,...extra},city)};
const publish=(type,extra)=>{if(street)parent.postMessage({type:'city-'+type,...extra},city)};
const demo=[[0,11,3500,1],[1,21,11500,1]],phases={calm:'평상시',show:'공연 시작',exit:'공연 종료'};
let tab=Math.max(0,projects.findIndex(p=>p[0]===location.hash.slice(1))),sample=!street,packet=null,version=0,seq=0;
let model=null,examples=[],busy=false,saving=false,deadline,traffic=null,active=true;
const money=v=>v.toLocaleString('ko-KR')+'원',wh=v=>v.toLocaleString('ko-KR')+'Wh';
const el=(p,k,t='',cls='')=>{const e=document.createElement(k);e.textContent=t;e.className=cls;p.append(e);return e};
const btn=(p,t,fn,on)=>{const b=el(p,'button',t);b.onclick=fn;if(on!==undefined)b.setAttribute('aria-pressed',on);return b};
const notice=t=>$('notice').textContent=t,output=$('output'),actions=$('actions');
const row=(k,v)=>{const r=el(output,'div','','line');el(r,'span',k);el(r,'strong',v)};
const action=(title,cmd,n=0)=>btn(actions,title,()=>calculate([cmd,n]));
const note=t=>$('help').textContent=t;
function stats(a,b,c,d){
  const wrap=el(output,'div','','stats');
  for(const [k,v] of [[a,b],[c,d]]){const box=el(wrap,'div');el(box,'small',k);el(box,'b',v)}
}
function choose(i){
  tab=i;
  const [s,,title,n]=projects[i];if(!embed)history.replaceState(null,'','#'+s);
  $('title').textContent=title;$('name').textContent='0'+(i+1)+' / '+n;
  $('guide').href='guide.html#'+s;$('qa').href='guide.html?view=qa#'+s;$('git').href='https://github.com/Ryucho7/'+n.toLowerCase();
  [...$('floors').children].forEach((b,j)=>b.setAttribute('aria-pressed',j===tab));
  render();scrollTo(0,0);
}
function render(){
  $('entry').hidden=tab!==3||!model;
  $('reset').hidden=!sample;$('sample').hidden=!street;$('sample').textContent=sample?'내 장부 보기':'예제 사용';
  $('source').textContent=sample?'별도 예제 · 주문 2건':(packet?.online?'실시간 연결':'연결 대기')+' · 주문 '+(packet?.rows?.length||0)+'건';
  output.replaceChildren();actions.replaceChildren();$('festival').replaceChildren();note('');
  if(!model){output.textContent='매장 장부와 도시 이력을 확인하고 있습니다…';return}
  const {parking:p,charge:c,transit:b,access:a,crowd:z,minute,demand,sales,last}=model;
  for(const [v,title] of Object.entries(phases))btn($('festival'),title,()=>calculate([v,0]),v===z.phase);
  const bar=el(output,'div','','strip');el(bar,'span',phases[z.phase]+' · +'+minute+'분');el(bar,'strong',last);
  if(tab===0){
    stats('주차 가능',p.free+' / 6','내 차량',p.current?(p.spots.indexOf(0)+1)+'번 주차면':'미입차');
    const grid=el(output,'div','','spaces');
    p.spots.forEach((v,i)=>el(grid,'span',v===0?'내 차':v==null?'P'+(i+1):'사용',v===0?'mine':v==null?'free':'taken'));
    row('매장 주문',z.orders+'건 · '+money(sales[0]+sales[1]));
    if(!sample&&packet?.bonus)row('마트 구매 혜택',packet.bonus+'분 무료 · 큰 혜택 한 가지 적용');
    row('주차 할인',z.orders?'30분 추가 무료':'매장 이용 시 30분');
    row('이용 시간',(p.current?.minutes??p.last?.minutes??0)+'분');
    row(p.current?'예상 주차료':'최근 정산',money(p.current?.won??p.last?.won??0));
    if(!p.current)action('차량 입차','park');
    else{action('15분 경과','tick');action('출차 정산','leave',z.orders+501*(sample?0:(packet?.bonus||0)/30));btn(actions,'충전소로',()=>choose(1))}
    action('주변 차량 입차','fill');action('주변 차량 출차','clear');
    note('처음 10분은 무료이며 이후 10분마다 500원입니다. 이 장부에 매장 주문이 있으면 30분을 추가 공제합니다. 출차 후 요금은 고정됩니다.');
  }else if(tab===1){
    stats('배터리',c.percent+'%','확정 요금',money(c.won));
    const meter=el(output,'meter');meter.min=0;meter.max=100;meter.value=c.percent;meter.setAttribute('aria-label','배터리 잔량');
    row('충전기',c.connected?c.running?'충전 중':'대기':'통신 단절');row('현장 계량',wh(c.actual));row('미확인 전력량',wh(c.unconfirmed));
    row('공장 예상 전력비',money(c.factoryWon));row('공장 + 충전 전력 원가',money(c.combinedWon));
    if(!p.current)action('차량 입차','park');
    else if(!c.running&&c.connected)action('충전 시작','connect');
    if(c.running){action('15분 충전','tick');action('충전 종료','stop')}
    if(c.connected&&c.running)action('통신 끊기','drop');
    if(!c.connected)action('누적값 복구','recover');
    btn(actions,'주차장으로',()=>choose(0));
    note('7.2kW 모의 충전기입니다. 충전 요금은 kWh당 300원, 원가는 EnergyFlow의 한국시간 13시 실습 단가를 사용합니다. 통신이 끊기면 현장 계량만 증가합니다.');
  }else if(tab===2){
    stats('운행 차량',b.buses.length+'대','배차 간격',b.headway+'초');
    b.buses.forEach((v,i)=>{row((i+1)+'호차 → '+v.next,v.meters+'m · '+v.eta+'초')});
    row('운행 조건',({normal:'정상',jam:'공연장 앞 정체',detour:'우회 운행'})[b.mode]);
    row('대기 / 수송 가능',z.waiting+'명 / '+b.capacity+'명');row('잔여 수요',b.overflow+'명');
    action('30초 이동','move');action('정체 발생','jam');action('우회 운행','detour');action('정상 운행','normal');
    if(b.buses.length===1)action('버스 증차','extra');else action('기본 배차','single');
    note('상점가 → 중앙광장 → 공연장 → 주차장을 순환합니다. 운행 조건을 바꾸면 중앙광장에서 다시 출발해 같은 구간의 시간을 비교합니다.');
  }else if(tab===3){
    stats('입장 완료',a.admitted+'명','차단한 중복',a.duplicate+'건');
    row('확인 대기',a.waiting+'건');
    if(!sample&&traffic)row('선착순 쿠폰',traffic.entries+'명 접수 · '+traffic.issued+'장 발급');
    if(!sample){
      btn(actions,'공연 예매 열기',()=>portal('ticket'));
      btn(actions,'내 예매 확인',tickets);
      btn(actions,'공연 쿠폰 실습',()=>portal('traffic'));
    }else{
      btn(actions,'예제 QR 발급',()=>issue({demo:true}));
      action('만료권 확인','expired',2);action('취소권 확인','cancel',3);
    }
    note(sample?'예제 QR은 예제 안에서만 유효합니다.':'같은 탭의 TicketFlow에서 모의 결제를 마치고 돌아오세요. 검표 시 결제와 기한을 다시 조회합니다. 통신 복구 후 같은 QR을 다시 확인하세요.');
  }else{
    stats('가상 인구',z.total+'명','최고 혼잡 지수',z.peak+'%');
    for(const [i,zone] of z.zones.entries()){
      row(zone.name,zone.count+'명 · '+zone.level+'%');
      const cells=el(output,'div','','heat');
      z.grid[i].forEach(n=>el(cells,'span',String(n),zone.level>100?'high':zone.level>65?'mid':'low'));
    }
    row('카페 / 식당',money(sales[0])+' / '+money(sales[1]));
    row('내일 예상 수요',demand[0]+'잔 · '+demand[1]+'인분');
    if(z.phase==='exit'){
      action('세 갈래로 분산','spread');action('중앙로 집중','direct');
      row('광장 분산 전후',z.zones[1].before+' → '+z.zones[1].count+'명');
    }else action('퇴장 인파 보기','exit');
    btn(actions,'버스 배차 확인',()=>choose(2));
    note('모의 관람객 '+z.visitors+'명과 입장 승인 인원을 합산합니다. 각 칸은 가상 인원수이며 혼잡 지수는 실습 기준 대비 비율입니다. 매장 주문은 직접 주문한 만큼만 반영됩니다.');
  }
  if(embed&&active)parent.postMessage({type:'city-view',tab,data:model},city);
  disable();
}
function disable(){
  for(const b of document.querySelectorAll('#actions button,#festival button,#read,#offline'))b.disabled=busy||saving||(!sample&&!packet?.online);
}
async function calculate(event=null){
  if(event&&(busy||saving||(!sample&&!packet?.online)))return;
  if(!sample&&(!packet?.known||!Array.isArray(packet.events))){model=null;render();return}
  const id=++seq;busy=true;disable();$('retry').hidden=true;
  const history=sample?examples:packet.events;
  const events=event?[...history,event]:history;
  if(events.length>240){notice('이 장부의 도시 실습 한도에 도달했습니다. 예제를 사용하세요.');busy=false;disable();return}
  // 출차 뒤 반품이나 추가 구매가 있어도 기존 요금은 그 당시의 등급으로 복원한다.
  const data={events,rows:sample?demo:packet.rows,energy:sample?347:packet.energy};
  const linked=!sample&&(packet.bonus||events.some(([k,n])=>k==='leave'&&n>=501));
  const body=JSON.stringify(linked?{city:data,bonus:packet.bonus||0}:data);
  try{
    const res=await fetch(linked?'https://afvdxkyccg.execute-api.ap-southeast-2.amazonaws.com/retail/v1':api,{method:'POST',headers:{'content-type':'application/json'},body,signal:AbortSignal.timeout(18000)});
    if(!res.ok)throw Error();
    const d=await res.json();if(id!==seq)return;
    if(event&&!sample){
      saving=true;
      const summary={phase:d.crowd.phase,free:d.parking.free,kwh:d.charge.confirmed,people:d.crowd.total,
        won:d.parking.settled+d.charge.won,admitted:d.access.admitted,bus:d.transit.buses.length,peak:d.crowd.peak};
      publish('write',{version,next:{events,summary}});
      deadline=setTimeout(()=>{if(saving){saving=false;send('ready');notice('기록을 다시 조회합니다. 중복 실행하지 마세요.')}},4500);
      return;
    }
    if(event)examples=events;
    model=d;busy=false;render();
  }catch{
    if(id===seq){busy=false;notice('도시 상태를 확인할 수 없습니다. 장부를 다시 조회하세요.');$('retry').hidden=false;disable()}
  }
}
// TicketFlow가 관리하는 같은 탭의 키로 원래 /mine만 조회한다. 결제와 취소는 기존 앱 안에서만 수행한다.
let selected=null,lookup=0,passSeq=0,dialogKind='',checking=false;
const ticketMsg=t=>$('ticketMessage').textContent=t;
function clearPass(){
  lookup++;passSeq++;selected=null;$('passes').replaceChildren();$('code').hidden=true;$('scan').value='';ticketMsg('');
}
async function mine(){
  const visit=sessionStorage.getItem('ticketflow.visit.v1');
  if(!visit||!/^[a-f0-9]{64}$/.test(visit))return [];
  const r=await fetch('https://qufdg3s0ej.execute-api.ap-southeast-2.amazonaws.com/api/mine',{
    headers:{'X-Visit':visit},credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10500)});
  if(!r.ok)throw Error();
  const rows=await r.json();if(!Array.isArray(rows))throw Error();
  return rows.filter(t=>typeof t.id==='string'&&Array.isArray(t.seats));
}
async function tickets(){
  clearPass();const id=lookup;ticketMsg('예매 내역을 확인하고 있습니다…');
  try{
    const rows=await mine();if(id!==lookup||sample)return;
    for(const t of rows){
      if(t.state!=='PAID'||!(Date.parse(t.expires)>Date.now()))continue;
      for(const seat of t.seats)btn($('passes'),t.concert+' · '+seat+' QR 발급',()=>issue({id:t.id,seat}));
    }
    ticketMsg($('passes').childElementCount?'검표할 좌석을 선택하세요.':'같은 탭에 유효한 결제 완료 좌석이 없습니다.');
  }catch{if(id===lookup)ticketMsg('예매 연결을 확인하고 내역을 다시 조회하세요.')}
}
async function issue(item){
  const stamp=++passSeq;
  try{
    // QR에 예약 번호나 방문 키를 싣지 않는다. 이 탭의 선택 좌석과 다시 대조한다.
    const key=item.demo?'demo':item.id+'|'+item.seat;
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
    const token='CITY-'+[...new Uint8Array(digest).slice(0,16)].map(n=>n.toString(16).padStart(2,'0')).join('');
    if(stamp!==passSeq)return;
    let alias=1;
    if(!item.demo){
      alias=await navigator.locks.request('concert-code-v1',()=>{
        const now=Date.now(),arr=JSON.parse(localStorage.getItem('concert-code-v1')||'[]');
        const found=arr.findIndex(r=>r.code===token);
        if(found>=0)return found+1;
        let i=arr.findIndex(r=>r.until<now);
        if(i<0)i=arr.length;
        if(i>=1000)throw Error();
        arr[i]={code:token,until:now+24*60*60*1000};
        localStorage.setItem('concert-code-v1',JSON.stringify(arr));return i+1;
      });
    }
    if(stamp!==passSeq)return;
    const qr=qrcode(0,'M');qr.addData(token);qr.make();
    const canvas=$('qr'),m=qr.getModuleCount(),unit=6;
    canvas.width=canvas.height=(m+8)*unit;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#071e18';
    for(let y=0;y<m;y++)for(let x=0;x<m;x++)if(qr.isDark(y,x))ctx.fillRect((x+4)*unit,(y+4)*unit,unit,unit);
    selected={...item,token,alias};
    $('code').hidden=false;$('scan').value=token;ticketMsg('좌석 QR 발급 · 실습용 스캔값을 미리 채웠습니다.');
    $('code').scrollIntoView({block:'nearest'});
  }catch{ticketMsg('이 브라우저에서 QR을 발급하지 못했습니다. 저장 권한을 확인하세요.')}
}
async function scan(offline){
  const pass=selected;
  if(!pass||checking||busy||saving)return;
  if($('scan').value.trim()!==pass.token){ticketMsg('선택한 좌석과 스캔값이 다릅니다.');return}
  let cmd=offline?'wait':'scan';
  checking=true;
  try{
    if(!offline&&!sample){
      const rows=await mine(),t=rows.find(t=>t.id===pass.id&&t.seats.includes(pass.seat));
      if(!t||t.state!=='PAID')cmd='cancel';
      else if(!(Date.parse(t.expires)>Date.now()))cmd='expired';
    }
  }catch{cmd='wait'}finally{checking=false}
  if(selected!==pass||sample!==!!pass.demo)return;
  ticketMsg(cmd==='wait'?'미확인 · 연결 복구 후 다시 검표하세요.':'게이트 결과를 위에서 확인하세요.');
  calculate([cmd,pass.alias]);
}
function portal(kind){
  dialogKind=kind;
  $('portalName').textContent=kind==='traffic'?'선착순 행사 쿠폰':'TicketFlow 예매';
  $('partner').src=kind==='traffic'?'/flow-city/?festival=1#traffic':'/ticketflow/';
  $('portal').showModal();
}
$('return').onclick=()=>$('portal').close();
$('portal').onclose=()=>{
  $('partner').src='about:blank';
  if(dialogKind==='ticket')tickets();else render();
};
$('read').onclick=()=>scan(false);$('offline').onclick=()=>scan(true);
projects.forEach((p,i)=>el(btn($('floors'),'0'+(i+1),()=>choose(i),i===tab),'span',p[1]));
$('sample').onclick=()=>{if(!saving){clearPass();sample=!sample;model=null;notice('');render();calculate()}};
$('reset').onclick=()=>{if(sample){examples=[];clearPass();notice('');calculate()}};
$('retry').onclick=()=>{notice('');calculate()};
if(embed){
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('portal').open)send('close')});
  window.onmessage=e=>{
    if(e.origin!==city)return;
    const d=e.data;
    if(e.source===$('partner').contentWindow&&d?.type==='festival-traffic'){
      if(Number.isSafeInteger(d.entries)&&Number.isSafeInteger(d.issued))traffic=d;
      return;
    }
    if(e.source!==parent)return;
    if(d?.type==='industry-stop'){active=false;return}
    if(d?.type==='industry-open'){active=true;send('ready');render();return}
    if(d?.type==='city-saved'){
      clearTimeout(deadline);saving=false;
      notice(d.ok?'':'장부가 바뀌었거나 저장되지 않았습니다. 최신 상태를 확인하세요.');return;
    }
    if(street&&d?.type==='industry-rows'){
      if(saving){saving=false;notice('최근 변경을 조회합니다.')}
      packet=d;version=d.version;if(!sample)calculate();
    }
  };
  send('ready');
}
choose(tab);calculate();
