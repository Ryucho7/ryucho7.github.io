// 산업단지에서 받은 최신 장부로 계산한 뒤 같은 버전에만 생산 이력을 추가한다.
'use strict';
const $=id=>document.getElementById(id),city='https://ryucho7.github.io',api='https://73lyawywlj.execute-api.ap-southeast-2.amazonaws.com/smart-factory/v1';
const projects=[["factory","생산","생산 지시","FactoryFlow"],["sensor","센서","센서 관제","SensorFlow"],["quality","검사","품질 검사","QualityFlow"],["maintenance","정비","예지보전","MaintenanceFlow"],["energy","전력","에너지 관리","EnergyFlow"]];
const steps={plan:'지시 대기',run:'가동 중',paused:'일시 정지',missing:'센서 누락',alarm:'이상 감지',repair:'정비 완료',check:'검사 대기',hold:'불량 격리',ready:'출고 대기'};
const names={start:'생산 시작',pause:'일시 정지',gap:'센서 끊김',recover:'누락 복구',fault:'과열·진동 발생',service:'정비 수행',resume:'재가동',backup:'예비 설비 전환',inspect:'검사로 이동',reject:'불량 표본 투입',replace:'격리 후 재생산',pass:'검사 통과·포장'};
const params=new URLSearchParams(location.search),embed=parent!==window&&params.has('embed'),street=embed&&params.has('street');
if(embed)document.body.classList.add('embedded');
const send=(type,data={})=>{if(embed)parent.postMessage({type:'industry-'+type,...data},city)};
const fmt=x=>x.toLocaleString('ko-KR'),g=x=>fmt(x)+'g',demo=[[0,11,9],[1,21,4],[0,12,6]];
let tab=Math.max(0,projects.findIndex(p=>p[0]===location.hash.slice(1))),sample=!street,packet=null,example=null;
// 공연 수요 전환은 아직 시작하지 않은 지시에만 적용한다.
let cityRush=false;
let playback=null;
let model=null,version=0,seq=0,line=0,hour=13,surge=false,busy=false,pending=false,timer;
const view=$('output'),actions=$('actions'),notice=t=>$('notice').textContent=t;
function el(p,tag,t='',cls=''){const a=document.createElement(tag);a.textContent=t;a.className=cls;p.append(a);return a}
function btn(p,t,fn,on){const b=el(p,'button',t);b.onclick=fn;if(on!==undefined)b.setAttribute('aria-pressed',on);return b}
function row(k,v){const r=el(view,'div','','line');el(r,'span',k);return el(r,'strong',v)}
const desc=s=>el(view,'p',s);
const job=()=>sample?example:packet?.job;
function choose(i){
  tab=i;
  const [slug,,title,n]=projects[i];
  if(!embed)history.replaceState(null,'','#'+slug);
  $('title').textContent=title;$('name').textContent='0'+(i+1)+' / '+n;
  $('guide').href='guide.html#'+slug;$('qa').href='guide.html?view=qa#'+slug;$('git').href='https://github.com/Ryucho7/'+n.toLowerCase();
  [...$('floors').children].forEach((b,k)=>b.setAttribute('aria-pressed',i===k));
  render();scrollTo(0,0);
}
function command(action){
  if(!model||pending||busy)return;
  if(!sample&&!packet?.online){notice('실시간 장부 연결을 먼저 확인하세요.');return}
  const j=model.job;
  const next={...j,events:[...j.events,action]};
  tab=({fault:3,service:3,backup:4,inspect:2,reject:2,replace:2,pass:0,gap:1,recover:1})[action]??0;
  choose(tab);request(next);
}
function rowsFor(){
  return {rows:sample?demo:packet.rows,receipts:sample?[]:packet.receipts,mode:[surge?'surge':'normal',...Array(4).fill('normal')]};
}
function dock(){
  if(embed)send('hall',{factory:false});
  else location.href='/?industry=live';
}
function drawGraph(points){
  const svg=el(view,'canvas','','graph');svg.width=560;svg.height=112;
  svg.setAttribute('aria-label','최근 표본의 온도와 진동 변화');svg.setAttribute('role','img');
  const ctx=svg.getContext('2d');
  for(const [i,color] of [[1,'#ffd67a'],[2,'#73efcb']]){
    ctx.lineWidth=3;ctx.strokeStyle=color;ctx.fillStyle=color;
    let last;
    for(const p of points){
      const x=10+(p[0]-1)*60,y=106-(i===1?p[i]-35:p[i]*8);
      if(last&&p[0]===last.n+1){ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(x,y);ctx.stroke()}
      ctx.beginPath();ctx.arc(x,y,5,0,2*Math.PI);ctx.fill();last={n:p[0],x,y};
    }
  }
}
function render(){
  clearInterval(playback);
  $('choices').replaceChildren();actions.replaceChildren();$('help').textContent='';
  $('reset').hidden=!sample;$('sample').hidden=!street;$('sample').textContent=sample?'내 주문 보기':'예제 사용';
  $('source').textContent=sample?'예제 · 본사 미반영':(packet?.online?'실시간':'연결 대기')+' · 주문 '+(packet?.rows?.length||0)+'건';
  $('shop').disabled=!!job()||busy||pending;
  if(!model)return;
  const {phase,parts,power,sensor,quality,risk,job:j}=model;
  line=j.line;hour=j.hour;$('shop').selectedIndex=line;
  const part=parts[line],load=j.loads[line],run=phase==='run';
  view.replaceChildren();
  send('scene',{phase,line});
  if(!j.events.length){
    for(const [value,t] of [[false,'기본 발주'],[true,'행사 발주']])btn($('choices'),t,()=>{surge=value;request()},surge===value);
    if(tab===4)for(const v of [8,13,22])btn($('choices'),v+'시',()=>{hour=v;request()},hour===v);
  }
  const strip=el(view,'div','','strip');el(strip,'span',j.batch+'차 · '+(line?'제면':'로스팅'));el(strip,'strong',steps[phase]);
  const stats=el(view,'div','','stats');
  for(const [t,v] of [['원두 생산 지시',g(j.loads[0])],['파스타면 생산 지시',g(j.loads[1])]]){
    const card=el(stats,'div');el(card,'small',t);el(card,'b',v);
  }
  if(tab===0){
    row('매장 잔량',g(model.stocks[line]));row('내일 예상 소요량',g(model.demand[line]));
    row('현재 발주 제안',g(model.suggested[line]));row(part.raw?'누적 투입':'투입 예정',g(part.raw||part.required));
    row('가공 감량 / 폐기',g(part.loss)+' / '+g(part.waste));row('양품 / 수율',g(part.good)+' / '+part.yieldPct+'%');
    if(phase==='ready')desc('양품을 물류센터에 넘겼습니다. 출고 검수와 배송을 마치고 입고를 확인하세요.');
    else if(phase==='plan')desc('두 품목을 함께 생산합니다. 위에서 장애·검사 실습 대상과 전력 탭의 시작 시각을 선택하세요.');
    else desc('시작한 지시량은 고정됩니다. 새 주문은 매장 잔량과 다음 발주 제안에 반영됩니다.');
  }else if(tab===1){
    const pts=sensor.points,p=pts.at(-1);drawGraph(pts);
    const temp=row('온도 · 노랑',p[1]+' °C'),vib=row('진동 · 민트',p[2]+' mm/s');
    const pair=row('습도 / 압력',p[3]+'% / '+p[4]+' kPa');
    // AWS에서 받은 관측 순서로 재생한다. 네트워크를 폴링하거나 실측을 가장하지 않는다.
    if(run&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const position=row('합성 구간 반복','10 / 10'),graph=view.querySelector('.graph');
      let index=0;
      playback=setInterval(()=>{
        if(document.hidden||!graph.isConnected)return;
        const [n,t,v,h,b]=pts[index++%pts.length];
        position.textContent=n+' / 10';temp.textContent=t+' °C';vib.textContent=v+' mm/s';
        pair.textContent=h+'% / '+b+' kPa';
        graph.style.setProperty('--pos',((10+(n-1)*60)/560*100)+'%');
      },1000);
    }
    row('누락 순번',sensor.missing.join(', ')||'없음');row('지연 / 중복',sensor.late+'건 / '+sensor.duplicates+'건');
    desc('최근 합성 표본 10개입니다. 누락 구간이 있으면 설비 판정을 보류합니다.');
  }else if(tab===2){
    const canvas=el(view,'canvas','','vision');canvas.width=canvas.height=24;
    const ctx=canvas.getContext('2d');
    quality.frame.forEach((r,y)=>r.forEach((p,x)=>{ctx.fillStyle='rgb('+p+','+p+','+p+')';ctx.fillRect(x,y,1,1)}));
    canvas.setAttribute('aria-label',(line?'파스타면':'원두')+' 합성 검사 영상');canvas.setAttribute('role','img');
    row('표본 판정',quality.cause);row('불량 점수',(quality.score*100).toFixed(1)+'%');
    row('격리량',g(part.held));row('누적 폐기',g(part.waste));
    desc('24×24 합성 영상의 밝기와 중앙 연결 정도를 분석합니다. 불량은 작업 전체 출하를 막습니다.');
  }else if(tab===3){
    row('이상 점수',risk?risk.score.toFixed(3):'판정 보류');row('정비 기준',model.threshold.toFixed(3));
    row('정비 일정',risk?.service||'센서 복구 후 재측정');
    if(model.before)row('이상 발생 시점',model.before.score.toFixed(3));
    row('설비',j.events.includes('backup')?'예비 라인':'기본 라인');
    desc('Isolation Forest 점수가 기준을 넘으면 정지합니다. 점수는 고장 확률을 뜻하지 않습니다.');
  }else{
    row('작업 시작 · 한국시간',hour+'시');
    row('원두 / 면',fmt(power.lines[0])+' / '+fmt(power.lines[1])+' Wh');
    row('전력량 / 최대 수요',fmt(power.wh)+' Wh / '+fmt(power.peak)+' W');
    row('예상 전력비',fmt(power.won)+'원');row('목표 양품 1kg당',power.perKg==null?'산정 대기':fmt(power.perKg)+'원');
    row('13시 / 22시 시작',fmt(power.day)+'원 / '+fmt(power.night)+'원');
    desc((power.alarm?'7kW 초과 · ':'')+'모의 단가 기준입니다. 재생산과 예비 라인 사용량을 포함합니다.');
  }
  if(model.limited)desc('장부 한도 또는 창고 수량을 확인하세요. 작업을 시작할 수 없습니다.');
  if(!load&&phase==='plan')desc(j.loads.some(Boolean)?'발주량이 있는 품목을 선택하세요.':'재고가 충분합니다. 행사 발주나 예제로 실습할 수 있습니다.');
  // 한 작업의 최대 이력에 도달하기 전 검사와 재가동에 필요한 여유를 남긴다.
  const options=j.events.length>=74?model.allowed.filter(k=>!['pause','fault','gap','reject'].includes(k)):model.allowed;
  const opts=[...options].sort((a,b)=>Number(['inspect','pass'].includes(b))-Number(['inspect','pass'].includes(a)));
  for(const key of opts){
    const b=btn(actions,names[key],()=>command(key));b.disabled=busy||pending||(!sample&&!packet?.online);
  }
  if(phase==='ready'&&!sample)btn(actions,'물류센터에서 출고',dock);
  if(phase==='ready'&&sample)desc('예제만 완료했습니다. 실제 체험 장부로 전환하려면 3D에서 내 주문을 선택하세요.');
  $('help').textContent=(sample?'예제는 매장과 별도로 진행합니다. ':'')+['생산 시작 후 검사로 이동해 제품을 포장하세요.','센서 끊김을 재현하고 늦게 도착한 표본을 복구하세요.','불량을 격리하고 재생산한 뒤 통과시켜 보세요.','이상 발생 후 정비하거나 예비 설비로 전환하세요.','작업 시작 전에 시간대를 바꿔 요금을 비교하세요.'][tab];
}
async function request(next=null){
  const id=++seq;busy=true;model=null;render();clearTimeout(timer);
  $('retry').hidden=true;notice('');
  if(!sample&&(!packet?.known||packet.invalid||!packet.receipts)){
    view.textContent=packet?.known?'이 브라우저의 생산·입고 이력을 읽을 수 없습니다.':'장부를 연결하고 있습니다.';busy=false;return;
  }
  view.textContent='발주와 공정 이력을 대조하고 있습니다…';
  const current=next||job();
  try{
    const get=async j=>{
      const r=await fetch(api,{method:'POST',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(15000),
        body:JSON.stringify({view:'plant',supply:rowsFor(),job:j})});
      if(!r.ok)throw Error();return r.json();
    };
    let data=await get(current);
    if(id!==seq)return;
    if(!current&&(hour!==data.job.hour||line!==data.job.line)&&!data.limited){
      data=await get({...data.job,hour,line});
      if(id!==seq)return;
    }
    if(next&&!sample){
      pending=true;view.textContent='장부 버전을 확인하고 있습니다…';
      send('advance',{version,record:{job:next,phase:data.phase,held:data.quality.held,won:data.power.won}});
      timer=setTimeout(()=>{if(pending){pending=false;send('ready');notice('저장 결과를 다시 조회합니다.')}},4500);
      return;
    }
    if(next)example=next;
    model=data;busy=false;render();
  }catch{if(id===seq){busy=false;view.textContent='계산을 확인하지 못했습니다. 현재 장부를 다시 조회하세요.';$('retry').hidden=false}}
}
projects.forEach((p,i)=>el(btn($('floors'),'0'+(i+1),()=>choose(i),tab===i),'span',p[1]));
$('retry').onclick=()=>request();
$('dock').onclick=dock;
$('shop').onchange=()=>{line=$('shop').selectedIndex;request()};
$('reset').onclick=()=>{if(sample){example=null;surge=false;line=0;hour=13;request();choose(0)}};
$('sample').onclick=()=>{if(!pending){sample=!sample;request();choose(0)}};
if(embed){
  window.onkeydown=e=>{if(e.key==='Escape')send('close')};
  window.onmessage=e=>{
    if(e.origin!==city||e.source!==parent)return;
    const d=e.data;
    if(d?.type==='industry-stop'){clearInterval(playback);return}
    if(d?.type==='industry-open'){send('ready');render()}
    if(d?.type==='industry-saved'){pending=!d.ok}
    if(street&&d?.type==='industry-rows'){
      if(cityRush!==!!d.rush){cityRush=!!d.rush;if(!example&&!sample)surge=cityRush}
      const conflict=pending;pending=false;packet=d;version=d.version;
      if(!sample){request();if(conflict)notice('장부가 변경되어 결과를 다시 불러왔습니다.')}
    }
  };
  send('ready');
}
choose(tab);request();
