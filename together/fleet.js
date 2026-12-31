// AWS 상태만 조회한다. 개별 서비스 실행은 각 체험의 기존 권한과 예산 검사에 맡긴다.
'use strict';
window.setupFleet=({$,time,money,direct,current,screen,leave})=>{
 const api='https://t5uw1axnk6.execute-api.ap-southeast-2.amazonaws.com/fleet/v1';
 const settings={
   order:['카페 주문','ORDER','/orderflow/'],ticket:['공연 예매','TICKET','/ticketflow/'],
   six:['통합 실습','SIX','/studio.html?live=1#play'],square:['공동 매장 분석','STORE'],stream:['분산 처리','STREAM']
 };
 const words={ready:'사용 가능',starting:'시작 중',stopping:'종료 중',delay:'응답 지연',stopped:'정지',unknown:'미확인'};
 const colors={ready:'#61ffd1',starting:'#ffd156',stopping:'#ffc18b',delay:'#ff684e',stopped:'#81929c',unknown:'#c9bdcf'};
 let snapshot,busy=false,at=-Infinity;
 const active=()=>!$('fleet').hidden&&current().tab==='data';
 function paint(){
   if(!active()){screen();return}
   const {cafe}=current(),nodes=snapshot?.nodes;
   if(!nodes){cafe?.liveFloor('상태 확인 중');return}
   const count=nodes.filter(n=>n.state==='ready').length;
   cafe?.liveFloor('준비 완료  '+count+' / 5',null,nodes.map(n=>colors[n.state]||colors.unknown));
   $('sceneNote').textContent='EC2 5대 · '+time(snapshot.now)+' KST';
 }
 function choose(all){
   $('allNodes').setAttribute('aria-pressed',all);
   $('labSwitch').setAttribute('aria-pressed',!all);
   $('fleet').hidden=!all;$('labDetail').hidden=all;
   if(all){leave();update(true)}
   $('desk').scrollTop=0;
   if(current().tab==='data'&&current().cafe&&!directInit)paint();
 }
 function draw(){
   const {nodes,now,budget:b,guarded}=snapshot;
   $('watch').textContent=(guarded?'자동 종료 감시 중':'자동 종료 점검 필요')+' · '+time(now)+' KST';
   nodes.forEach(n=>{
     const row=$('host-'+n.id);
     row.dataset.status=n.state;
     row.querySelector('b').textContent=words[n.state]||words.unknown;
     row.querySelector('small').textContent=settings[n.id][1]+' · '+(n.until>now?
       (n.admin?'관리자 연장 ':'')+time(n.until)+' 종료 예정':n.state==='stopped'?'오늘 '+n.left+'회 남음':'종료 확인 중');
     row.querySelector('em').textContent=n.until<=now&&(!b.enabled||!b.room[n.id])?'예산 제한':
       n.until>now&&n.repairs?'복구 '+n.repairs+'회':n.checked>=n.start&&n.checked?(n.state==='ready'?'응답 확인 ':'최근 점검 ')+time(n.checked):'';
   });
   $('allowance').hidden=false;
   $('cost46').textContent=money(b.reserved)+' / '+money(b.limit);
   $('usage46').value=b.reserved;
   $('usage46').setAttribute('aria-label','월 예산 예약액');
   $('allowance').classList.toggle('warn',b.warning||!b.enabled);
   $('balance').textContent=(!b.enabled?'신규 기동 보류 · ':b.warning?'80% 이상 예약 · ':'')+'남은 예산 '+money(b.left)+' · 실제 청구액과 다를 수 있어요.';
   $('formula').textContent=b.month+' KST 기준으로 디스크 116GB '+money(b.fixed)+', 기타 비용 여유분 '+money(b.extra)+'과 다섯 서버의 실행 예약을 더합니다. 1달러를 1,700원으로 계산하며 일찍 꺼도 예약액을 돌려놓지 않습니다.';
   paint();
 }
 async function update(force=false){
   if(!active()||busy||document.hidden||(!force&&performance.now()-at<14500))return;
   busy=true;at=performance.now();$('recheck').disabled=true;
   try{
     const r=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:'{"op":"view"}',signal:AbortSignal.timeout(14000)});
     if(!r.ok)throw Error();
     snapshot=await r.json();
     if(active())draw();else at=-Infinity;
   }catch{
     snapshot=null;
     $('watch').textContent='상태를 확인할 수 없습니다. 잠시 뒤 새로고침하세요.';
     $('allowance').hidden=true;
     for(const row of $('nodeList').children){
       row.dataset.status='unknown';row.querySelector('b').textContent='미확인';
       row.querySelector('small').textContent='';row.querySelector('em').textContent='';
     }
     if(active())paint();
   }finally{busy=false;$('recheck').disabled=false}
 }
 for(const [id,[title,,href]] of Object.entries(settings)){
   const row=document.createElement(href?'a':'button');
   row.id='host-'+id;
   if(href){row.href=href;row.target='_blank';row.rel='noopener'}
   else row.onclick=()=>{
     choose(false);
     const target=$(id==='stream'?'pipeline':'machine');
     target.scrollIntoView({block:'start'});
     $(id==='stream'?'bootFlow':'start').focus({preventScroll:true});
   };
   row.innerHTML='<span><strong>'+title+'</strong><small></small></span><span><b>확인 중</b><em></em></span><span aria-hidden="true">'+(href?'↗':'›')+'</span>';
   $('nodeList').append(row);
 }
 $('allNodes').onclick=()=>choose(true);
 $('labSwitch').onclick=()=>choose(false);
 $('recheck').onclick=()=>update(true);
 let directInit=true;
 choose(direct);directInit=false;
 document.addEventListener('visibilitychange',()=>update(true));
 setInterval(()=>update(),15000);
 return {update,paint};
};
