// 선택한 층과 장애를 유지하고 새 주문 묶음만 전송한다. 응답의 순서가 바뀌어도 최신 요청만 반영한다.
'use strict';
const $=id=>document.getElementById(id),endpoint='https://rm2a7jg2tb.execute-api.ap-southeast-2.amazonaws.com/center/v1';
const floors=[["gate","GatewayFlow","API 게이트웨이","매장별 요청 제한과 장애 서버 차단"],["event","EventFlow","이벤트 서버실","주문과 이벤트의 원자적 저장, CDC와 중복 소비 방지"],["notify","NotifyFlow","알림 발송 센터","채널별 발송, 지수 백오프와 실패 메시지 복구"],["data","DataFlow","매출 분석실","Kafka Streams와 ClickHouse 기반 시간대별 매출 보정"],["observe","ObserveFlow","통합 관제실","분산 추적과 지연 구간 진단, p95·p99 경보"]];
const cases=[
  {normal:'정상',burst:'요청 폭주',trip:'서버 차단',probe:'5초 뒤 복구',deny:'키 오류',v1:'V1 호출'},
  {normal:'정상',pause:'발행 중지',lost:'확인 유실',replay:'재발행',duplicate:'중복 수신'},
  {normal:'정상',down:'SMS 실패',dead:'3회 실패',retry:'실패 큐 복구'},
  {normal:'정상',delay:'첫 주문 지연',correct:'늦은 주문 반영'},
  {normal:'정상',db:'DB 지연',queue:'Kafka 지연'}
];
const hints=[
  ['매장별로 따로 요청을 받습니다.','카페에 6건을 먼저 보내 4건 한도를 소진했습니다.','카페에서 3회 실패 후 추가 요청을 차단합니다.','3회 실패 뒤 5초를 기다려 카페 요청으로 복구를 확인합니다.','인증이 틀린 카페 요청은 원장에 도달하지 않습니다.','기존 V1 요청도 같은 주문 규칙을 거칩니다.'],
  ['주문과 함께 발행할 내용을 저장합니다.','발행 대기 중에는 분석과 알림이 멈춥니다.','발행 확인만 사라져 소비 건과 미확인 건이 겹칩니다.','확인 유실 후 같은 번호로 보냈습니다. 중복은 제외합니다.','두 번째 수신은 처리 이력으로 걸러냅니다.'],
  ['한 주문에서 알림톡·SMS·Push를 각각 한 번 모의 발송합니다.','SMS만 1초 뒤 재시도할 예정입니다.','1초와 2초를 기다려 재시도한 뒤 실패 큐에 보관했습니다.','실패 큐의 SMS만 다시 처리했습니다.'],
  ['수신 시각 대신 주문이 발생한 한국시간으로 집계합니다.','가장 이른 한 건을 보류했습니다.','보류한 주문을 마지막에 넣어 원래 시간대의 합계를 복구했습니다.'],
  ['합성 추적 20건 중 마지막 요청입니다. p95가 500ms를 넘으면 경보가 켜집니다.','DB 처리 구간에 지연을 주입했습니다.','브로커 처리 구간에 지연을 주입했습니다.']
];
const params=new URLSearchParams(location.search),originSite='https://ryucho7.github.io';
const embedded=parent!==window&&params.has('embed'),street=embedded&&params.has('street');
if(embedded)document.body.classList.add('embedded');
const sample=[[0,101,1767193190000,7000,2,0,0,0,0,0],[1,201,1767193300000,11500,1,0,0,0,0,0],[0,102,1767193410000,4200,0,1,0,0,0,0]];
let current=Math.max(0,floors.findIndex(f=>f[0]===location.hash.slice(1))),useSample=!street,orders=[],online=false,ready=!street;
let festivalActive=false,festivalPreset=false;
let mode=Array(5).fill('normal'),snapshot=null,seq=0,seen='',timer;
const fmt=n=>n.toLocaleString('ko-KR');
function element(parent,tag,text,cls){
  const node=document.createElement(tag);node.textContent=text;if(cls)node.className=cls;parent.append(node);return node;
}
function button(root,text,action,pressed){
  const b=element(root,'button',text);b.onclick=action;b.setAttribute('aria-pressed',pressed);return b;
}
const rows=()=>useSample?sample:orders;
function openFloor(i){
  current=i;
  if(embedded)parent.postMessage({type:'center-floor',floor:i},originSite);
  else history.replaceState(null,'','#'+floors[i][0]);
  [...$('floors').children].forEach((b,n)=>b.setAttribute('aria-pressed',i===n));
  const [slug,project,title,lead]=floors[i];
  $('name').textContent=(i+1)+'F   /   '+project;
  $('title').textContent=title;$('lead').textContent=lead;
  $('guide').href='guide.html#'+slug;$('qa').href='guide.html?view=qa#'+slug;
  $('git').href='https://github.com/Ryucho7/'+project.toLowerCase();
  $('choices').replaceChildren();
  for(const [key,label] of Object.entries(cases[i])){
    button($('choices'),label,()=>{if(i===0)festivalPreset=false;mode[i]=key;request();openFloor(i)},mode[i]===key);
  }
  render();
}
function render(){
  if(!snapshot)return;
  const {gate:g,event:e,notify:n,data:d,observe:o}=snapshot;
  const target=$('output');target.replaceChildren();
  const stats=element(target,'div','','stats');
  function metric(label,value){
    const cell=element(stats,'div','');element(cell,'small',label);element(cell,'b',value);
  }
  function line(label,value){
    const row=element(target,'div','','line');element(row,'span',label);element(row,'strong',value);
  }
  if(current===0){
    metric('접수 주문',g.accepted+'건');metric('카페 회로',g.state);
    for(const [status,count] of Object.entries(g.responses))line('HTTP '+status,count+'회');
  }else if(current===1){
    metric('실제 반영',e.applied+'건');metric('미확인',e.pending+'건');line('전송 시도',e.sent+'회');line('중복 제외',e.duplicates+'건');
  }else if(current===2){
    metric('완료',n.done+'건');metric('실패 큐',n.dead+'건');
    line('재시도 대기',n.pending+'건');line('총 시도',n.attempts+'회');
    line('알림톡 · SMS · Push',[e.applied,n.done-e.applied*2,e.applied].join(' · ')+'건');
  }else if(current===3){
    metric('매출 합계',fmt(d.total)+'원');metric('지연 도착',d.late+'건');
    for(const [name,value] of Object.entries(d.byShop))line(name,fmt(value)+'원');
    for(const [hour,value] of Object.entries(d.byHour).sort())line(hour+' KST',fmt(value)+'원');
    for(const [i,item] of d.popular.entries())line((i+1)+'위  '+item.name,item.qty+'개');
  }else{
    metric('p95',o.p95+'ms');metric('p99',o.p99+'ms');line('모의 경보 · 500ms',o.alarm?'지연 감지':'정상');
    const spans=o.spans.slice(-4),total=spans.at(-1).start+spans.at(-1).ms;
    for(const s of spans){
      line(s.service,s.ms+'ms');const track=element(target,'div','','track'),part=element(track,'div','');
      part.style.width=(s.ms/total*100)+'%';part.style.marginLeft=(s.start/total*100)+'%';
    }
  }
  if(!rows().length&&current!==4)element(target,'p','주문 창에서 메뉴를 주문하거나 예제를 선택하세요.');
  if(current>=2&&current<=3&&!e.applied&&rows().length)element(target,'p','1·2층에서 통과한 주문이 없습니다. 앞 단계 설정을 확인하세요.');
  element(target,'p',hints[current][Object.keys(cases[current]).indexOf(mode[current])]);
  $('flow').replaceChildren();
  [g.accepted+'건',e.applied+'건',n.done+'건',fmt(d.total)+'원',o.alarm?'경보':'정상'].forEach((val,i)=>{
    const b=button($('flow'),(i+1)+'F '+cases[i][mode[i]],()=>openFloor(i),i===current);element(b,'b',val);
  });
}
function request(force=false){
  $('sample').hidden=!street;
  $('sample').textContent=useSample?'내 주문 보기':'예제 사용';
  $('source').textContent=useSample?'예제 주문 3건':!ready?'장부 확인 중 · 예제 이용 가능':(online?'매장 주문 ':'갱신 확인 중 · 마지막 표본 ')+orders.length+'건';
  if(!ready&&!useSample)return;
  const body=JSON.stringify({rows:rows(),mode});
  if(!force&&body===seen)return;
  seen=body;snapshot=null;const id=++seq;
  $('flow').replaceChildren();$('again').hidden=true;$('output').textContent='주문 흐름을 계산하고 있습니다…';
  clearTimeout(timer);
  timer=setTimeout(async()=>{
    try{
      const res=await fetch(endpoint,{method:'POST',body,headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(24000)});
      if(!res.ok)throw Error();
      const result=await res.json();if(seq!==id)return;snapshot=result;render();
    }catch{
      if(seq!==id)return;snapshot=null;$('output').textContent='계산 결과를 받지 못했습니다. 잠시 뒤 다시 조회하세요.';$('again').hidden=false;
    }
  },180);
}
['입구','이벤트','알림','매출','관제'].forEach((label,i)=>{
  const b=button($('floors'),(i+1)+'F',()=>openFloor(i),i===current);element(b,'span',label);
});
$('sample').onclick=()=>{useSample=!useSample;request()};
$('reset').onclick=()=>{festivalPreset=false;mode.fill('normal');request();openFloor(current)};
$('again').onclick=()=>request(true);
if(embedded){
  window.addEventListener('keydown',e=>{if(e.key==='Escape')parent.postMessage({type:'center-close'},originSite)});
  window.addEventListener('message',e=>{
    if(!street||e.origin!==originSite||e.source!==parent||e.data?.type!=='center-rows')return;
    if(!Array.isArray(e.data.rows)||e.data.rows.length>100||!e.data.rows.every(r=>Array.isArray(r)&&r.length===10&&r.every(Number.isSafeInteger)))return;
    // 공연 시작 시 기존 정상 모드에만 폭주 표본을 추가한다. 직접 고른 장애는 유지한다.
    const liveShow=e.data.festival==='show';
    if(liveShow!==festivalActive){
      if(liveShow&&mode[0]==='normal'){mode[0]='burst';festivalPreset=true}
      else if(!liveShow&&festivalPreset){mode[0]='normal';festivalPreset=false}
      festivalActive=liveShow;
      if(current===0)[...$('choices').children].forEach((b,i)=>b.setAttribute('aria-pressed',Object.keys(cases[0])[i]===mode[0]));
    }
    orders=e.data.rows;online=e.data.online;ready=e.data.known;request();
  });
  parent.postMessage({type:'center-ready'},originSite);
}
openFloor(current);request();
