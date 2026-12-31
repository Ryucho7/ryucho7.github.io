// 38~45단계 서버 관측 화면. 응답에 없는 값은 가공하지 않고 다음 측정을 기다린다.
'use strict';
window.setupPipeline=({$,html,money,time,line,stage,request,refresh,ready,show,move,current})=>{
 let selected='kafka',busy=false,participating=false;
 const labels={idle:'정지됨',starting:'준비 중',running:'실행 중',stopping:'종료 확인 중'};
 const buttons=[...document.querySelectorAll('[data-engine]')];
 const stateLine=(label,value)=>line(label,'<strong>'+value+'</strong>');
 const duration=seconds=>Math.floor(seconds/3600)+'시간 '+Math.floor(seconds/60%60)+'분';
 const lag=ms=>ms>=60000?Math.floor(ms/60000)+'분 '+Math.floor(ms/1000%60)+'초':ms>999?(ms/1000).toFixed(1)+'초':ms+' ms';
 function screen(){
   const {w,tab,cafe}=current();
   if(!cafe||tab!=='data')return;
   const s=w.lab?.sample,live=s?.at&&s.flink==='RUNNING';
   const label=live?({kafka:'Kafka · '+s.published+'건',flink:'Flink · '+s.distinct+'건',
     temporal:'Temporal · '+s.flows+'건'})[selected]:w.people.length+'명 · '+w.orders.filter(o=>o.due).length+'건 진행';
   cafe.liveFloor(label,s?.host?[s.cpu,s.mem]:null);
   $('sceneNote').textContent=s?.host?'CPU '+s.cpu+'%  ·  메모리 '+s.mem+'%  ·  '+time(s.host):'데이터센터 · '+(labels[w.lab?.state]||'연결 중');
 }
 function observation(w,s,shop){
   if(!s?.at||s.flink!=='RUNNING'){
     const hint={
       kafka:'공동 주문의 각 단계를 메시지로 보냅니다. 서버가 쉬는 동안 쌓인 주문도 다음 실행에서 읽습니다.',
       flink:'중복된 주문 단계를 걸러내고 전달 완료 시각을 기준으로 매출과 인기 메뉴를 집계합니다.',
       temporal:'주문별로 접수부터 전달까지 작업 이력을 남깁니다. 실패한 작업은 자동으로 재시도합니다.'
     }[selected];
     return '<p class="note">'+hint+'</p>';
   }
   const sale=s.sales[shop],events=s.events;
   if(selected==='flink'){
     const ranking=sale.items.map((n,i)=>[Town.menus[shop][i][0],n]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]);
     const diff=sale.gross-w.days[w.day][shop].gross;
     const latest=events.find(e=>e.shop===shop&&e.stage==='done'&&e.at>=Date.parse(w.day+'T00:00:00+09:00'));
     return stateLine('고유 이벤트 / 중복 제외',s.distinct+' / '+s.duplicates+'건')+
       stateLine(Town.stores[shop]+' · 오늘 '+sale.count+'건',money(sale.gross))+
       stateLine('정산액',money(sale.net))+stateLine('공동 장부와 차이',money(diff))+
       (latest?stateLine(time(latest.at).slice(0,5)+'부터 1분간 매출',money(latest.minute)):'')+
       '<p class="note">오늘 판매량 · 한국시간 기준</p>'+
       (ranking.map(([name,n])=>`<div class="rank"><span>${name}</span><meter min="0" max="${ranking[0][1]}" value="${n}"></meter><b>${n}개</b></div>`).join('')||'<small>전달 완료된 주문이 없습니다.</small>');
   }
   if(selected==='temporal'){
     const orders=[...new Set(events.map(e=>e.no))].slice(0,4);
     return stateLine('주문 워크플로 / 완료 작업',s.flows+'건 / '+s.activities+'건')+
      orders.map(n=>`<div class="trace"><b>order-${n}</b> · ${Town.stores[events.find(e=>e.no===n).shop]}
       ${events.filter(e=>e.no===n).reverse().map(e=>`<small>${time(e.at)}　${stage[e.stage]} · ${e.finished?e.attempt+'회차 성공':'작업 대기'}</small>`).join('')}</div>`).join('')+
       '<p class="note">최근 16개 이벤트 중 최대 4개 주문을 표시합니다. 주문 상태는 공동 장부가 확정합니다.</p>';
   }
   return stateLine('발행 / 소비 위치',s.published+' / '+s.consumed)+
     stateLine('남은 메시지 / 소비 속도',Math.max(0,s.published-s.consumed)+'건 / '+s.rate+'건/초')+
     stateLine('서버로 옮긴 주문 묶음',s.sequence+' / '+w.lab.sequence)+
     '<p class="note">orders-v1 · 파티션 0<br>주문 단계별 저장 시간에 서버가 꺼져 있던 시간도 포함됩니다.</p>'+
     events.slice(0,5).map(e=>line('offset '+e.offset+'　#'+e.no+' '+stage[e.stage],lag(e.ms))).join('');
 }
 function render(){
   const {w,me}=current(),l=w.lab;
   $('pipeline').hidden=!l;
   if(!l)return;
   const dev=me.role==='dev',active=l.until>w.now,s=l.sample,live=l.state==='running';
   if(!dev||!active)participating=false;
   const canStart=l.state==='idle'&&l.left>0&&l.minutes+32<=l.limit&&w.now-l.until>60000;
   $('runState').textContent=labels[l.state];$('runState').classList.toggle('on',live);
   $('flowHint').textContent=live?'다른 탭에서 주문하고 각 단계의 처리 결과를 확인하세요.':
     active?'Kafka, Flink, Temporal의 준비 상태를 확인하고 있습니다.':
     '한 서버에서 Kafka, Flink, Temporal을 함께 실행합니다. 모든 방문자가 같은 주문을 봅니다.';
   $('bootFlow').hidden=participating;$('leaveFlow').hidden=!participating;
   $('bootFlow').disabled=busy||!ready()||(dev&&!active&&!canStart);
   $('bootFlow').textContent=busy?'요청 확인 중':!dev?'개발자 역할로 전환':active?'실행 중인 체험에 참여':
     l.minutes+32>l.limit?'이번 달 한도 도달':!l.left?'오늘 기동 한도 도달':!canStart?'다음 기동 준비 중':'분산 처리 시작';
   $('flowTime').textContent=active?'종료 예정 '+time(l.until)+' · 최대 '+time(l.hard)+' KST'+(s.at?' · 측정 '+time(s.at):''):
     '미사용 15분 후 자동 정지 · 한 번에 최대 30분 · 오늘 '+l.left+'회 남음';
   buttons.forEach(b=>b.setAttribute('aria-pressed',b.dataset.engine===selected));
   html('observations',observation(w,s,me.shop));
   const d=s.drill?.id===l.drill?s.drill:null,waiting=active&&l.drill&&l.drill!==d?.id;
   $('drill').disabled=!dev||!live||busy||!ready()||w.now-l.drill<=45000||l.until-w.now<=30000;
   $('attempt').textContent=waiting?'메시지 재전송과 첫 시도 확인 중':d?
     (d.recovered?'복구 완료 · '+d.attempt+'회차 성공':'첫 시도 실패 · Temporal 재시도 대기')+' · 중복 '+s.duplicates+'건 제외'+
       (w.now-l.drill<=45000?' · '+Math.ceil((45000-w.now+l.drill)/1000)+'초 뒤 재실습':''):
     !dev?'개발자 역할에서 실행할 수 있습니다.':live?'실행 간격 45초':'서버가 준비되면 실행할 수 있습니다.';
   $('estimate').textContent=money(l.estimate)+' 예상';
   html('spending',`<progress aria-label="월 예상 비용" value="${l.estimate}" max="${l.budget}"></progress>`+
     line('월 목표 / 예약 포함',money(l.budget)+' / '+money(l.reserved))+
     line('디스크 월액 / 시간당 비용',money(l.base)+' / 약 '+money(Math.round(l.hourly)))+
     line('가동 추정 시간',duration(l.used))+line('실행 예약',l.minutes+' / '+l.limit+'분')+
     line('AWS 크레딧 확인',l.credit==='ok'?'기동 기준 충족':'확인 필요')+
     '<p class="note">최근 확인 '+(l.checked?new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'short',timeStyle:'short'}).format(l.checked):'대기')+
     ' KST · 한 번에 32분씩 미리 확보합니다. 남은 계정 금액은 운영자만 조회합니다.</p>');
 }
 function leave(){participating=false}
 async function send(action){
   const {me,tab}=current();
   if(!['data','ops'].includes(tab)||!ready()||busy||document.hidden)return;
   if(me.role!=='dev'){if(action==='boot')move(me.shop,'dev',me.pos);return}
   busy=true;
   if(action!=='pulse')render();
   try{
     const l=await request('stream',{action});
     if(action==='boot'&&['data','ops'].includes(current().tab))participating=l.state==='running'||l.state==='starting';
     if(action==='drill'){selected='temporal';show('장애 재현 요청을 보냈습니다.')}
   }catch(e){
     if(action!=='drill')leave();
     show(e.known?e.message:'서버 응답이 늦어 상태를 다시 조회합니다.');
   }finally{busy=false;refresh()}
 }
 buttons.forEach(b=>b.onclick=()=>{selected=b.dataset.engine;render();screen()});
 $('bootFlow').onclick=()=>send('boot');
 $('leaveFlow').onclick=()=>{leave();render();show('기한 연장을 중지했습니다. 다른 참여자가 없으면 자동 정지합니다.')};
 $('drill').onclick=()=>send('drill');
 addEventListener('pagehide',leave);
 setInterval(()=>{if(participating)send('pulse')},35000);
 return {screen,render,leave,boot:()=>send('boot'),joined:()=>participating};
};
