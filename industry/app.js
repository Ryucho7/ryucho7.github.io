// 다섯 저장소의 계산 결과를 단계별로 표시한다. 새 장부를 받으면 이전 출고 승인을 재사용하지 않는다.
'use strict';
const $=id=>document.getElementById(id),originSite='https://ryucho7.github.io',api='https://s26azeaq5d.execute-api.ap-southeast-2.amazonaws.com/industry/v1';
const projects=[["forecast","ForecastFlow","예측","수요 예측","다음 날 예상 판매와 식자재 필요량, 요일별 검증"],["purchase","PurchaseFlow","발주","자동 발주","안전 재고와 발주 단위, 공급사 지연과 보상"],["warehouse","WarehouseFlow","창고","물류센터","유통기한 우선 출고와 바코드 검수, 동시 피킹"],["route","RouteFlow","운송","차량 경로","차량 용량과 묶음 배송, 차량 고장과 재배차"],["trace","TraceFlow","추적","LOT 추적","생산부터 매장·주문까지 추적과 리콜 범위 확인"]];
const options=[
 {normal:'기본 수요',surge:'행사 수요'},
 {normal:'정상',delayed:'납품 지연',unknown:'응답 유실',reroute:'취소 확인 후 대체'},
 {normal:'FEFO',wrong:'오스캔',short:'재고 부족',double:'출고 재시도'},
 {normal:'1호차',broken:'차량 고장',spare:'예비차'},
 {normal:'유통 이력',recall:'리콜 실습'}
];
const demo=[[0,101,8],[1,201,5],[0,102,4],[1,202,6],[0,103,5]];
const params=new URLSearchParams(location.search),embed=parent!==window&&params.has('embed'),street=embed&&params.has('street');
if(embed)document.body.classList.add('embedded');
const send=(type,extra={})=>{if(embed)parent.postMessage({type:'industry-'+type,...extra},originSite)};
let tab=Math.max(0,projects.findIndex(p=>p[0]===location.hash.slice(1))),shop=0,mode=options.map(o=>Object.keys(o)[0]);
let sample=!street,rows=[],receipts=[],examples=[],online=false,known=false,version=0,snapshot=null,seq=0,timer,animation,verified=false,arrived=false,pending=false,selectedLot=0;
const add=(root,tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;root.append(e);return e};
function btn(root,text,click,on){
 const b=add(root,'button',text);b.onclick=click;if(on!==undefined)b.setAttribute('aria-pressed',on);return b;
}
// 공장 작업이 있을 때만 확정된 생산량을 조회한다. 예제와 일반 발주는 기존 API를 유지한다.
let cityRush=false,plantJob=null,plantPhase='',invalidPlant=false;
const plantAPI='https://73lyawywlj.execute-api.ap-southeast-2.amazonaws.com/smart-factory/v1';
$('factory').onclick=()=>{if(embed)send('hall',{factory:true});else location.href='/?factory=live'};
const display=$('output'),actions=$('actions'),note=text=>add(display,'p',text);
const line=(key,value)=>{const r=add(display,'div','','line');add(r,'span',key);add(r,'strong',value)};
const grams=n=>n.toLocaleString('ko-KR')+'g',names=['카페','식당'],materials=['원두','파스타면'];
const action=(label,fn)=>btn(actions,label,fn);
const message=text=>$('notice').textContent=text;
const point=x=>send('position',{x});
function stop(){cancelAnimationFrame(animation);animation=0}
function refreshPosition(){
 stop();
 if(tab===0||tab===1)point(shop===0?-77:-62);
 else point(null);
}
function confirm(){
 if(!snapshot?.receipt||!arrived||pending||!verified)return;
 if(sample){
   examples.push(snapshot.receipt);message('예제에만 입고했습니다.');tab=4;request();select(tab);return;
 }
 if(!online||!known){message('매장 연결을 확인한 뒤 다시 시도하세요.');return}
 pending=true;message('입고 기록을 확인하고 있습니다.');render();
 send('confirm',{version,receipt:snapshot.receipt});
}
function transport(data){
 const {route,receipt}=data;
 line('운송 차량',route.truck+' · '+grams(route.capacity));
 line('창고 복귀 포함',route.meters.toLocaleString('ko-KR')+'m');
 for(const [i,t] of route.trips.entries())line((i+1)+'회 · '+grams(t.load[0]+t.load[1]),t.stops.map(k=>names[k-1]).join(' → '));
 if(mode[3]==='broken'){
   note('차량이 멈춰 입고할 수 없습니다.');action('예비차 배정',()=>choose('spare'));return;
 }
 if(!receipt){
   note(data.batch>40?'이 장부의 실습 한도 40회에 도달했습니다.':mode[4]==='recall'?'리콜 실습 중에는 입고를 보류합니다.':'출고할 수량이 없습니다. 발주와 검수 결과를 확인하세요.');
   action('발주 확인',()=>select(1));return;
 }
 if(!verified){note('창고에서 두 매장 출고품을 먼저 검수하세요.');action('피킹 목록 보기',()=>select(2));return}
 const stops=[0,...route.trips.flatMap(t=>[...t.stops,0])],pos=[-48,0,12.8],labels=['물류센터','고양이 카페','토끼 식당'];
 const status=add(display,'p',arrived?'배송 완료 · 입고 대기':'검수 완료 · 출발 대기');
 if(arrived){
   const b=action(pending?'확인 중':'입고 확인',confirm);b.disabled=pending||(!sample&&!online);
   note('카페 +'+grams(receipt[3])+' · 식당 +'+grams(receipt[4])+(sample?' · 예제 전용':' · 본사에 반영'));return;
 }
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let index=0;
 const next=()=>{
   index++;point(pos[stops[index]]);status.textContent=labels[stops[index]]+' 도착';
   if(index===stops.length-1){arrived=true;stop();render();return true}
   return false;
 };
 const start=action(reduced?'다음 정차지':'배송 시작',()=>{
   if(reduced){next();return}
   if(animation){stop();point(null);start.textContent='처음부터 재생';status.textContent='재생 멈춤';return}
   index=0;let began=performance.now(),prev=0;start.textContent='재생 멈춤';
   function frame(now){
     if(now>=began&&now-prev>32){
       prev=now;
       const a=pos[stops[index]],b=pos[stops[index+1]],t=Math.min(1,(now-began)/(1150+Math.abs(b-a)*34));
       status.textContent=labels[stops[index+1]]+' 이동 중';
       point(a+(b-a)*t*t*(3-2*t));
       if(t>=1){if(next())return;began=now+850}
     }
     animation=requestAnimationFrame(frame);
   }
   animation=requestAnimationFrame(frame);
 });
 if(!reduced)action('배송 끝까지 보기',()=>{stop();index=stops.length-2;next()});
 if(!embed){const link=add(actions,'a','3D로 보기 ↗');link.href='/?industry=live'}
}
function render(){
 if(!snapshot)return;
 stop();actions.replaceChildren();display.replaceChildren();
 const data=snapshot,s=data.shops[shop],f=s.estimate,o=s.order;
 const stats=add(display,'div','','stats');
 for(const [key,val] of [['현재 '+materials[shop],grams(s.left)],['누적 입고',grams(s.added)]]){
   const a=add(stats,'div','');add(a,'small',key);add(a,'b',val);
 }
 if(tab===0){
   line('예측일 · 한국시간',data.date);line('예상 판매',f.count+(shop?'인분':'잔'));line('필요량',grams(f.grams));
   line('대상 메뉴 예상 매출',f.revenue.toLocaleString('ko-KR')+'원');
   note('합성 판매 140일로 학습한 XGBoost 예측입니다. 이후 28일의 평균 절대 오차는 '+f.mae+'개, 전주 같은 요일 기준은 '+f.baseline+'개입니다.');
   action('자동 발주 보기',()=>select(1));
 }else if(tab===1){
   line('안전 재고',grams(o.safety));line('이틀 목표량',grams(o.target));line('포장 단위',grams(o.pack));line('발주량',grams(o.quantity));
   line('공급사',o.supplier);line('모의 처리',o.status);
   note('내일 수요를 이틀간 적용하고 안전 재고를 더합니다. 미확정 건은 취소 확인 전까지 다른 업체로 넘기지 않습니다.');
   action('물류센터로 이동',()=>select(2));
 }else if(tab===2){
   line('출고 배치',data.batch+'차');
   for(const [i,part] of data.shops.entries()){
     for(const lot of part.picks)line(materials[i]+' · '+lot.code+' · D−'+(lot.expires-(data.receipt?.[2]||Math.round(Date.parse(data.today)/86400000)+719163)),grams(lot.qty));
   }
   if(data.errors.length)note(data.errors[0]+' · 출고 전체를 보류했습니다.');
   else if(!data.shops.some(r=>r.picks.length))note('발주할 필요가 없거나 공급사 확인 중입니다.');
   else{
     note('유통기한이 가까운 LOT부터 배정합니다. 만료된 X 배치는 출고하지 않습니다.'+(mode[2]==='double'?' 같은 번호를 재확인해도 한 번만 출고됩니다.':''));
     action('바코드 검수·포장',()=>{verified=true;arrived=false;select(3)});
   }
   action('자동 발주 확인',()=>select(1));
 }else if(tab===3)transport(data);
 else{
   const lots=s.report.lots;
   if(!lots[selectedLot])selectedLot=0;
   const lot=lots[selectedLot],tabs=add(display,'div','','pick');
   lots.forEach((entry,i)=>btn(tabs,entry.code,()=>{selectedLot=i;render()},i===selectedLot));
   line('공급처',lot.supplier);line('해당 매장',names[shop]);line('최초 수량',grams(lot.qty));
   line(mode[4]==='recall'?'격리 후보':'LOT 잔량',grams(lot.remaining));
   line(mode[4]==='recall'?'회수 대상 주문':'사용 주문',lot.orders.length+'건');
   for(const [no,qty] of lot.orders)line(no+'번',grams(qty));
   if(s.report.unknown.length)note('출처 미확인 '+s.report.unknown.length+'건 · 입고 이전 부족분은 새 LOT에 연결하지 않습니다.');
   note('영수증 순서로 계산한 모의 이력입니다. 리콜은 실제 판매 중지나 고객 통보를 실행하지 않습니다.');
   action('수요 다시 보기',()=>select(0));
 }
 if(!sample&&tab!==4)action('입고·LOT 이력',()=>select(4));
}
function choose(value){
 if(pending)return;
 mode[tab]=value;message('');request();select(tab);
}
function select(i){
 tab=i;refreshPosition();if(!embed)history.replaceState(null,'','#'+projects[i][0]);
 const [slug,name,,title,lead]=projects[i];$('name').textContent='0'+(i+1)+' / '+name;$('title').textContent=title;$('lead').textContent=lead;
 $('guide').href='guide.html#'+slug;$('qa').href='guide.html?view=qa#'+slug;$('git').href='https://github.com/Ryucho7/'+name.toLowerCase();
 [...$('floors').children].forEach((b,n)=>b.setAttribute('aria-pressed',n===i));
 $('choices').replaceChildren();
 for(const [key,label] of Object.entries(options[tab]))btn($('choices'),label,()=>choose(key),mode[tab]===key);
 render();scrollTo(0,0);
}
function request(){
 const id=++seq;stop();clearTimeout(timer);snapshot=null;verified=false;arrived=false;
 actions.replaceChildren();$('again').hidden=true;
 $('sample').hidden=!street;$('sample').textContent=sample?'내 주문 보기':'예제 사용';
 $('source').textContent=sample?'예제 주문 5건':!known?'장부 확인 중':(online?'매장 주문 ':'갱신 확인 중 · ')+rows.length+'건';
 const active=!sample&&plantJob;
 $('plantInfo').textContent=active?(plantPhase==='ready'?'공장 검사 통과 · '+plantJob.batch+'차 출고 가능':'공장 생산 진행 중 · 합격 전까지 출고 보류'):'공장의 생산 과정을 직접 진행할 수 있습니다.';
 if(!sample&&(invalidPlant||!known||!receipts||rows.length>500)){
   display.textContent=!known?'장부를 연결하고 있습니다.':'장부 이력 또는 500건 한도를 확인하세요.';return;
 }
 const supply={rows:sample?demo:rows,receipts:sample?examples:receipts,mode};
 const body=JSON.stringify(active?{supply,job:plantJob,view:'dock'}:supply);
 display.textContent='수요와 재고를 대조하고 있습니다…';
 timer=setTimeout(async()=>{
   try{
     const r=await fetch(active?plantAPI:api,{method:'POST',body,headers:{'content-type':'application/json'},signal:AbortSignal.timeout(18000)});
     if(!r.ok)throw Error();
     const result=await r.json();if(id!==seq)return;snapshot=result;render();
   }catch{if(id===seq){display.textContent='계산 결과를 확인하지 못했습니다.';$('again').hidden=false}}
 },180);
}
projects.forEach((p,i)=>add(btn($('floors'),'0'+(i+1),()=>select(i),tab===i),'span',p[2]));
$('shop').onchange=()=>{shop=$('shop').selectedIndex;selectedLot=0;select(tab)};
$('sample').onclick=()=>{if(!pending){sample=!sample;if(!sample&&cityRush)mode[0]='surge';selectedLot=0;message('');request();select(tab)}};
$('again').onclick=request;
$('reset').onclick=()=>{if(!pending){mode.fill('normal');message('조건만 초기화했습니다. 입고 이력은 유지됩니다.');request();select(0)}};
if(embed){
 window.onkeydown=e=>{if(e.key==='Escape')send('close')};
 window.onmessage=e=>{
   if(e.origin!==originSite||e.source!==parent)return;
   const d=e.data;
   if(d?.type==='industry-stop'){stop();return}
   if(d?.type==='industry-open'){pending=false;refreshPosition();send('ready');return}
   if(d?.type==='industry-result'){
     pending=false;message(d.ok?'입고 완료 · 본사 재고에 반영했습니다.':'장부가 바뀌었거나 저장할 수 없습니다. 입고 이력을 확인하세요.');
     if(d.ok){selectedLot=0;select(4)}
     return;
   }
   if(!street||d?.type!=='industry-rows'||!Array.isArray(d.rows))return;
   const changed=version&&version!==d.version;
   // 공연 수요를 새 발주 제안에만 연결한다. 생산량은 바꾸지 않는다.
   if(cityRush!==!!d.rush){
     cityRush=!!d.rush;
     if(!sample){
       mode[0]=cityRush?'surge':'normal';
       if(tab===0)[...$('choices').children].forEach((button,i)=>button.setAttribute('aria-pressed',Object.keys(options[0])[i]===mode[0]));
     }
   }
   plantJob=d.job;plantPhase=d.phase;invalidPlant=d.invalid;
   version=d.version;rows=d.rows;receipts=d.receipts;known=d.known;online=d.online;
   if(!sample){
     if(changed&&(verified||arrived)&&!pending&&tab===3)message('주문 또는 연결 상태가 바뀌어 재검수가 필요합니다.');
     request();
   }
 };
 send('ready');
}
select(tab);request();
