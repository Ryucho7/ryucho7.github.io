// 세 실습에서 공동 사용한다. 자동 기동은 공개 체험의 첫 방문에 한정하고 거래는 보관하거나 재전송하지 않는다.
'use strict';
window.startExperience=function(app){
 const endpoint='https://t5uw1axnk6.execute-api.ap-southeast-2.amazonaws.com/fleet/v1';
 let busy=false,until=0,active=0,ready=false,resolve,started=false;
 const connected=new Promise(r=>{resolve=r});
 const name={order:'카페 주문',ticket:'공연 예매',six:'통합 실습'}[app];
 const css=document.createElement('link');
 css.rel='stylesheet';css.href='/together/fleet.css';document.head.append(css);
 const box=document.createElement('dialog');
 box.id='boot46';box.setAttribute('aria-labelledby','bootName');
 box.innerHTML='<small>SYDNEY · AWS</small><h2 id="bootName"></h2><progress max="3"></progress><p role="status"></p><div><a href="/together/?fleet=1" target="_blank" rel="noopener">서버 5대 보기 ↗</a><button type="button">다시 확인</button></div>';
 document.body.append(box);
 const title=box.querySelector('h2'),bar=box.querySelector('progress'),msg=box.querySelector('p'),retry=box.querySelector('button');
 function tell(label,detail,step,button){
   title.textContent=name+' · '+label;msg.textContent=detail;bar.value=step;
   retry.hidden=!button;retry.textContent=button||'';
   if(!box.open)box.showModal();
 }
 async function query(op){
   const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,app}),
     signal:AbortSignal.timeout(14500),credentials:'omit',cache:'no-store',redirect:'error'});
   const data=await res.json();
   // 동시 접속에서 다른 방문자가 먼저 시작했다면 조회만 다시 한다.
   if(res.status===409&&op==='wake')return query('view');
   if(!res.ok)throw Error(data.error||'잠시 후 상태를 확인해 주세요.');
   return {node:data.nodes[0],now:data.now};
 }
 async function boot(wake){
   if(busy)return;
   started=busy=true;ready=false;
   const t=performance.now();
   tell('연결 중','다른 방문자가 사용 중인 서버가 있는지 확인하고 있어요.',0);
   try{
     let op=wake?'wake':'view';
     while(performance.now()-t<300000){
       const {node,now}=await query(op);
       op='view';
       if(node.state==='ready'&&node.until>now+3000){
         bar.value=3;ready=true;until=performance.now()+node.until-now;
         active=performance.now();box.close();resolve();return;
       }
       if(node.state==='stopped'||node.state==='stopping'||node.until<=now+3000){
         tell('대기 중',node.state==='stopping'?'서버 종료 후 다시 시작할 수 있어요.':'필요할 때 서버를 다시 켜세요.',0,'다시 시작');return;
       }
       const seconds=Math.max(0,Math.floor((now-node.start)/1000));
       tell(node.checked?'앱 확인 중':'서버 시작 중','첫 연결에는 몇 분 걸릴 수 있어요. 준비되면 자동으로 열립니다. · '+seconds+'초 경과',node.checked?2:1);
       await new Promise(r=>setTimeout(r,7000));
     }
     tell('준비 지연','서버가 응답하면 체험할 수 있어요.',2,'상태 조회');
   }catch(e){tell('연결 확인',e.message||'잠시 후 다시 확인하세요.',0,'상태 조회')}
   finally{busy=false}
 }
 retry.onclick=()=>boot(retry.textContent==='다시 시작');
 box.addEventListener('cancel',e=>e.preventDefault());
 function valid(){
   if(ready&&performance.now()<until-3000)return true;
   if(ready){ready=false;tell('사용 시간 종료','다시 연결한 뒤 주문이나 예매 내역부터 확인하세요.',0,'다시 시작')}
   return false;
 }
 function visible(){
   if(document.hidden)return;
   if(!started)boot(true);else valid();
 }
 document.addEventListener('visibilitychange',visible);
 for(const event of ['pointerdown','keydown','scroll'])addEventListener(event,()=>{active=performance.now()},{passive:true});
 // 백그라운드 탭과 단순 폴링은 사용 시간을 늘리지 않는다. 만료 후 자동 기동하지 않는다.
 setInterval(async()=>{
   if(document.hidden||busy||!valid()||performance.now()-active>55000)return;
   try{
     const {node,now}=await query('pulse');
     until=performance.now()+node.until-now;
     if(node.state!=='ready')boot(false);
   }catch{valid()}
 },40000);
 visible();
 return {connected,valid};
};
