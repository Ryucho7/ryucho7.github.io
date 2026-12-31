// 각 단계의 설정은 현재 표본에만 적용한다. 매장 결제와 배송 API 호출은 없다.
'use strict';
const $=id=>document.getElementById(id),originSite='https://ryucho7.github.io',api='https://uy1l6sz89k.execute-api.ap-southeast-2.amazonaws.com/delivery/v1';
const projects=[["identity","IdentityFlow","회원","회원과 권한","체험 회원 로그인과 세션 만료, 역할별 접근 제어"],["recommend","RecommendFlow","추천","맞춤 메뉴","주문 이력으로 학습하는 메뉴 추천과 콜드 스타트"],["fraud","FraudFlow","심사","이상 주문 심사","시간 창과 금액 규칙, 중복 제거와 검토 보류"],["kitchen","KitchenFlow","주방","조리 일정","조리대별 작업 분배와 마감 우선순위 계산"],["dispatch","DispatchFlow","배달","배차와 배송","거리·시간 기반 배차와 재배차, 묶음 배송 경로 최적화"]];
const menus=[['아메리카노','카페라테','말차라테','딸기우유','버터 크루아상','딸기 케이크'],['토마토 파스타','버섯 크림 파스타','오므라이스','가든 샐러드','레몬에이드','딸기 케이크']];
const options=[
 {member:'회원 로그인',guest:'로그아웃',expired:'만료',rider:'기사',manager:'관리자'},
 {auto:'내 주문',cold:'첫 방문',sold:'1위 품절'},
 {normal:'정상',large:'고액 주문',burst:'연속 주문',duplicate:'중복 도착'},
 {deadline:'마감 우선',fifo:'접수순',short:'짧은 조리',offline:'조리대 고장'},
 {normal:'자동 배차',reject:'거절',timeout:'응답 만료',empty:'기사 부족',bundle:'묶음 배송'}
];
const demo=[[0,101,0,3500,1,0,0,0,0,0],[1,201,1000,11500,1,0,0,0,0,0],[0,102,2000,8400,0,2,0,0,0,0],
 [1,202,3000,12500,0,1,0,0,0,0],[0,103,4000,4800,0,0,1,0,0,0],[1,203,5000,4000,0,0,0,0,1,0]];
const params=new URLSearchParams(location.search),embed=parent!==window&&params.has('embed'),street=embed&&params.has('street');
if(embed)document.body.classList.add('embedded');
const send=(type,extra={})=>{if(embed)parent.postMessage({type:'route-'+type,...extra},originSite)};
let tab=Math.max(0,projects.findIndex(p=>p[0]===location.hash.slice(1))),orders=[],known=false,online=false;
let sample=!street,chosen=false,shop=0,home=2,mode=options.map(o=>Object.keys(o)[0]),snapshot,seen,seq=0,timer,animation;
const add=(root,tag,text,cls)=>{const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;root.append(el);return el};
function btn(root,text,click,on){
 const b=add(root,'button',text);b.onclick=click;if(on!==undefined)b.setAttribute('aria-pressed',on);return b;
}
const display=$('output'),actions=$('actions');
const line=(key,value)=>{const r=add(display,'div','','line');add(r,'span',key);add(r,'strong',value)};
const note=text=>add(display,'p',text);
const won=v=>v.toLocaleString('ko-KR')+'원';
const next=(i,text)=>btn(actions,text,()=>select(i));
function resetRide(){
 cancelAnimationFrame(animation);send('position',{m:null});
}
// 단계별 픽업과 이동을 재생한다. 저동작 모드에서는 버튼으로만 다음 위치로 이동한다.
function showRoute(d){
 const stops=[d.x,d.store,...d.route],names=['기사 출발','매장 픽업',...d.route.map(m=>([1460,1830,2170].indexOf(m)+101)+'동 도착')];
 const label=add(display,'p','배달센터에서 대기 중'),bar=add(add(display,'div','','track'),'div','');
 bar.parentElement.id='progress';
 let index=0,active=false;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function step(i){
   index=i;send('position',{m:stops[i]});bar.style.width=(100*i/(stops.length-1))+'%';
   label.textContent=names[i]+(i===stops.length-1?' · 배송 완료':'');
 }
 const play=btn(actions,reduced?'기사 위치 보기':'배송 시작',()=>{
    if(reduced){step(!active?0:(index+1)%stops.length);active=true;play.textContent=index===stops.length-1?'처음 위치':'다음 위치';return}
    if(active){cancelAnimationFrame(animation);active=false;play.textContent='처음부터 재생';return}
    active=true;play.textContent='재생 멈춤';step(0);
    let started=performance.now()+650,prev=0;
    function tick(now){
      if(now>=started&&now-prev>=33){
        prev=now;
        const a=stops[index],b=stops[index+1],t=Math.min(1,(now-started)/(1400+Math.abs(b-a)*2.25));
        const u=t*t*(3-2*t);
        send('position',{m:a+(b-a)*u});bar.style.width=(100*(index+u)/(stops.length-1))+'%';
        label.textContent=index===0?'매장으로 이동 중':'배송지로 이동 중';
        if(t>=1){
          step(index+1);started=now+900;
          if(index===stops.length-1){active=false;play.textContent='다시 배달';return}
        }
      }
      animation=requestAnimationFrame(tick);
    }
    animation=requestAnimationFrame(tick);
 });
 if(!reduced)btn(actions,'도착 보기',()=>{cancelAnimationFrame(animation);active=false;step(stops.length-1);play.textContent='다시 배달'});
 if(!embed){const link=add(actions,'a','3D 거리에서 보기 ↗');link.href='/?delivery=live'}
}
function render(){
 if(!snapshot)return;
 const {auth,rec,fraud,jobs,delivery:d}=snapshot;
 actions.replaceChildren();display.replaceChildren();
 if(tab===0){
    line('체험 상태',options[0][mode[0]]);
    for(const [key,title] of Object.entries({recommend:'개인 추천',track:'배송 조회',accept:'배차 수락',review:'주문 검토'}))
      line(title,auth[key]===200?'허용':auth[key]===401?'401 · 로그인 필요':'403 · 권한 없음');
    note('역할별 접근 규칙을 비교합니다. 실제 계정 가입과 패스키 등록은 로컬에서 실습합니다.');
    next(1,'추천 메뉴 보기');
 }else if(tab===1){
    line('추천 기준',rec.kind==='popular'?'인기 순위':'함께 주문한 메뉴');
    rec.items.forEach(([id,score],i)=>{
      line((i+1)+'위  '+menus[shop][id],score+'점');
      if(street)btn(display,'메뉴 담기 · '+menus[shop][id],()=>send('cart',{shop,item:id}));
    });
    note('합성 장바구니의 등장 빈도 또는 유사도 점수입니다. 추천을 담으면 기존 주문 화면에서 직접 확인합니다.');
    next(2,'주문 심사 확인');
 }else if(tab===2){
    const list=fraud.decisions.filter(v=>v.shop===shop),held=list.filter(v=>v.reasons.length);
    line('해당 매장 검토 보류',held.length+'건');line('전체 중복 제외',fraud.duplicates+'건');
    for(const sale of list)line((sale.number>=1000000?'실습':sale.number+'번')+' · '+won(sale.amount),sale.reasons.join(' / ')||'통과');
    note('같은 매장에서 60초 안에 네 번째부터, 또는 5만 원 이상이면 보류합니다. 보류한 주문은 주방으로 보내지 않습니다.');
    next(3,'조리 일정 보기');
 }else if(tab===3){
    const list=jobs.filter(v=>v.shop===shop),end=Math.max(1,...list.map(v=>v.end));
    line('조리대',mode[3]==='offline'?'1대':'2대');line('주문 대기 합계',list.reduce((a,b)=>a+b.wait,0)+'초');
    for(const job of list){
      line(job.number+'번 · '+job.worker+'번 조리대',job.start+'~'+job.end+'초');
      const part=add(add(display,'div','','clock'),'div','');
      part.style.marginLeft=job.start/end*100+'%';part.style.width=(job.end-job.start)/end*100+'%';
      if(job.late)note('목표보다 '+job.late+'초 늦음');
    }
    note(list.length?'심사를 통과한 첫 주문을 0초로 잡고 조리 시간이 겹치는 구간을 표시합니다.':'통과한 주문이 없습니다. 매장이나 심사 결과를 확인하세요.');
    next(4,'기사 배차하기');
 }else{
    const box=add(display,'div','','pick');
    for(let i=0;i<3;i++)btn(box,(101+i)+'동',()=>{home=i;request()},i===home);
    if(!d){
      note(auth.track!==200?'회원으로 로그인하면 배송을 조회할 수 있습니다.':'이 매장에 배차할 주문이 없습니다. 주문 창에서 주문하거나 예제를 사용하세요.');
      if(auth.track!==200)next(0,'회원 선택');
      else next(2,'심사 확인');
    }else if(!d.winner){note('반경 100m에 배차 가능한 기사가 없습니다.');btn(actions,'반경 넓히기',()=>choose('normal'))}
    else{
      line('배정 기사',d.winner+' · '+d.orders.length+'건');
      if(d.delay||mode[4]==='reject')line('첫 제안',d.pool[0].name+(d.delay?' · 15초 만료':' · 거절'));
      line('픽업 후 거리',d.meters+'m');line('예상 완료',d.eta+'초 후');
      if(mode[4]==='bundle')line('경로 단축',d.saved+'m');
      line('배송 순서',d.route.map(m=>[1460,1830,2170].indexOf(m)+101+'동').join(' → '));
      showRoute(d);
      note('픽업 예상 시간 순 · '+d.pool.map(r=>r.name+' '+Math.ceil(r.eta)+'초').join(' / '));
      note('조리 완료와 기사 도착 중 늦은 시점에 출발합니다. 거리 이동은 체험용으로 압축 재생합니다.');
    }
 }
}
function choose(value){mode[tab]=value;request();select(tab)}
function select(i){
 resetRide();tab=i;
 const [slug,name,,title,lead]=projects[i];
 if(!embed)history.replaceState(null,'','#'+slug);
 $('name').textContent='0'+(i+1)+' / '+name;$('title').textContent=title;$('lead').textContent=lead;
 $('guide').href='guide.html#'+slug;$('qa').href='guide.html?view=qa#'+slug;
 $('git').href='https://github.com/Ryucho7/'+name.toLowerCase();
 [...$('floors').children].forEach((b,n)=>b.setAttribute('aria-pressed',n===i));
 $('choices').replaceChildren();
 for(const [value,text] of Object.entries(options[i]))btn($('choices'),text,()=>choose(value),mode[i]===value);
 render();scrollTo(0,0);
}
function request(force=false){
 $('sample').hidden=!street;$('sample').textContent=sample?'내 주문 보기':'예제 사용';
 $('source').textContent=sample?'예제 주문 6건':!known?'장부 확인 중':(online?'매장 주문 ':'마지막 조회 · ')+orders.length+'건';
 $('shop').selectedIndex=shop;
 if(!sample&&!known)return;
 const body=JSON.stringify({rows:sample?demo:orders,mode,shop,home});
 if(!force&&seen===body)return;
 seen=body;snapshot=null;resetRide();actions.replaceChildren();$('again').hidden=true;
 display.textContent='주문과 경로를 계산하고 있습니다…';
 const n=++seq;clearTimeout(timer);
 timer=setTimeout(async()=>{
   try{
     const response=await fetch(api,{method:'POST',headers:{'content-type':'application/json'},body,signal:AbortSignal.timeout(18000)});
     if(!response.ok)throw Error();
     const result=await response.json();if(n!==seq)return;snapshot=result;render();
   }catch{if(n!==seq)return;display.textContent='결과를 확인하지 못했습니다. 잠시 후 다시 조회하세요.';$('again').hidden=false}
 },180);
}
projects.forEach((p,i)=>add(btn($('floors'),'0'+(i+1),()=>select(i),tab===i),'span',p[2]));
$('shop').onchange=()=>{chosen=true;shop=$('shop').selectedIndex;request()};
$('sample').onclick=()=>{sample=!sample;request()};
$('reset').onclick=()=>{home=2;mode=options.map(o=>Object.keys(o)[0]);request();select(0)};
$('again').onclick=()=>request(true);
if(embed){
 window.onkeydown=e=>{if(e.key==='Escape')send('close')};
 window.onmessage=e=>{
   if(e.origin!==originSite||e.source!==parent)return;
   const d=e.data;
   if(d?.type==='route-stop'){resetRide();return}
   if(d?.type==='route-open'){render();send('ready');return}
   if(!street||d?.type!=='route-rows'||!Array.isArray(d.rows)||d.rows.length>24||!d.rows.every(r=>Array.isArray(r)&&r.length===10&&r.every(Number.isSafeInteger)))return;
   orders=d.rows;known=d.known;online=d.online;
   if(!chosen)shop=d.shop;
   request();
 };
 send('ready');
}
select(tab);request();
