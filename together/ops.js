// 54~61단계 공동 매장 운영 실습. 원장 조회, 방문자별 모의 결제, 공용 분산 실험을 분리한다.
'use strict';
window.setupOps=({$,html,money,time,stage,request,refresh,ready,show,move,select,lab,now,initialTopic,current})=>{
 const picker=$('topic'),panel=$('opPanel'),params=new URLSearchParams(location.search);
 const topics=[...picker.options].map(x=>x.value);
 let topic=topics.includes(initialTopic)?initialTopic:'trace',selected=0,doc=null,busy=false,reading=false;
 let archived=false,timing={},lastWatch=0,watchBusy=false,fleet,action='',size=10,record=false,play=null,score={},round=0;
 let seat=/^[A-F][1-8]$/.test(params.get('seat'))?params.get('seat'):'A1';
 let cups=[1,2,3,4,5,6].includes(+params.get('cups'))?+params.get('cups'):2;
 let fail='delivery',pendingRun=null,lastFetch=0,changes=[],loadBefore;
 const src='https://github.com/Ryucho7/orderflow/blob/main/street/SharedFlow/';
 const API='https://t5uw1axnk6.execute-api.ap-southeast-2.amazonaws.com/fleet/v1';
 const labels={seat:'좌석 예약',coffee:'카페 주문',pay:'모의 결제',delivery:'배달 배정',finish:'최종 결과',retry:'Temporal 활동',kafka:'Kafka 소비'};
 const outcomes={ok:'승인',declined:'거절',undo:'보상 완료',done:'완료',compensated:'원상 복구',failed:'실패',recovered:'재시도 성공',paused:'소비 대기',drained:'소비 완료'};
 const faults={duplicate:'중복 주문',ack:'응답 유실',slow:'DB 지연',stock:'재고 경합',kafka:'Kafka 지연',retry:'Temporal 실패',mismatch:'정산 불일치'};
 const names={order:'카페 주문',ticket:'공연 예매',six:'통합 실습',square:'매장 분석',stream:'분산 처리',fleet:'전원 관리'};
 const status={ready:'사용 가능',stopped:'정지',starting:'기동 중',delay:'응답 지연',stopping:'종료 중'};
 const bill={ok:'일치',unknown:'승인 미확정',double:'중복 승인',held:'정산 보류',mismatch:'금액 불일치',missing:'승인 없음'};
 const button=(op,title,primary=false,disabled=false)=>`<button data-op="${op}" ${primary?'class="primary"':''} ${disabled?'disabled':''}>${title}</button>`;
 const note=t=>`<p class="note">${t}</p>`,line=(a,b)=>`<div class="metric"><span>${a}</span><strong>${b}</strong></div>`;
 const option=(v,t,k)=>`<option value="${v}" ${v===k?'selected':''}>${t}</option>`;
 const source=(url,title)=>`<a target="_blank" rel="noopener" href="${src+url}">${title} ↗</a>`;
 const links=()=>`<div class="opLinks">${source('edge.py','API')}${source('runtime/StreamLab.java','Java')}${source('runtime/schema.sql','SQL')}</div>`;
 const ms=n=>n==null?'미측정':n.toLocaleString('ko-KR')+' ms';
 const age=t=>Math.max(0,Math.ceil((t-now())/1000));
 const active=()=>current().tab==='ops';
 const practice=()=>current().w?.lab||{};
 const sample=()=>practice().sample||{};
 function setInfo(message){$('opInfo').textContent=message}
 function navigate(next){
   topic=next;archived=false;picker.value=topic;record=false;play=null;action='';setInfo('');
   const u=new URL(location.href);u.searchParams.set('ops',topic);u.searchParams.delete('fleet');
   history.replaceState(null,'',u);
   $('desk').scrollTop=0;render();paint();
 }
 function trace(no){selected=no;select('ops');navigate('trace')}
 function gate(){
   return current().me.role==='dev'?'':button('developer','개발자 역할로 전환',true);
 }
 function streamControls(){
   const l=practice(),running=l.state==='running';
   if(!l.state)return note('서버 상태 확인 중');
   return `<div class="opRun">${line('분산 처리',running?'실행 중':l.state==='starting'?'준비 중':l.state==='stopping'?'종료 중':'꺼짐')}
    ${l.until>now()?note('종료 예정 '+time(l.until)+' KST · 최대 '+time(l.hard)):note(l.left?'오늘 '+l.left+'회 남음 · 기동 시 32분 예산 예약':'오늘 기동 한도 도달 · 자정(KST)까지 기록 재생을 이용하세요.')}
    ${gate()||(lab.joined()?button('leave','참여 종료'):button('boot',running?'참여 시간 갱신 시작':l.state==='starting'?'기동 중':'분산 처리 시작',false,!running&&(l.state!=='idle'||!l.left||l.minutes+32>l.limit||now()-l.until<60000)))}</div>`;
 }
 // 조회 실패나 응답 유실 시 저장 명령을 다시 보내지 않는다.
 async function read(){
   if(reading||busy||!active())return;
   reading=true;lastFetch=performance.now();
   try{doc=await request('ops',{task:'get'});render();paint()}
   catch{setInfo('실습 기록을 읽지 못했습니다. 다시 조회하세요.')}
   finally{reading=false}
 }
 async function execute(task,params={}){
   if(busy||!ready()||!doc||reading){setInfo('실습 연결을 확인한 뒤 다시 시도하세요.');return}
   busy=true;setInfo('처리 중…');render();
   try{
     const x=await request('ops',{task,rev:doc.rev,...params});
     if(task==='journey'){pendingRun=x.accepted;play=null;setInfo('실습을 접수했습니다. 실제 처리 이력을 기다립니다.')}
     else{doc=x;record=false;setInfo(task==='reset'?'새 모의 장부를 열었습니다.':'실습 결과를 반영했습니다.')}
   }catch(e){setInfo(e.known?e.message:'결과 미확정 · 다시 조회로 확인하세요.')}
   finally{busy=false;refresh();render();paint()}
 }
 async function watch(){
   if(watchBusy||document.hidden||!active())return;
   watchBusy=true;lastWatch=performance.now();
   try{
     const r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:'{"op":"view"}',signal:AbortSignal.timeout(11500)});
     if(!r.ok)throw Error();
     const x=await r.json();
     if(fleet)for(const n of x.nodes){
       const prev=fleet.nodes.find(a=>a.id===n.id);
       if(prev&&prev.state!==n.state)changes.unshift(time(x.now)+' · '+names[n.id]+' '+status[n.state]);
     }
     changes=changes.slice(0,8);fleet=x;
   }catch{fleet=null}finally{watchBusy=false;render();paint()}
 }
 function order(){
   const orders=current().w.orders;
   return orders.find(o=>o.no===selected)||orders.find(o=>o.mine)||orders[0];
 }
 // 시드니에서 직접 만든 검증 주문의 숫자만 보존한다. 연결 키·닉네임과 실제 사용자 데이터는 포함하지 않는다.
 const archivedRows=[
  ['placed',20,1798710313806,1798710372729,1798710373417,1798710374653],
  ['accepted',21,1798710328806,1798710372917,1798710373420,1798710374730],
  ['cooking',22,1798710337806,1798710372925,1798710373421,1798710374808],
  ['ready',23,1798710349806,1798710372930,1798710373423,1798710374881],
  ['done',24,1798710358806,1798710372934,1798710373425,1798710374959]
 ];
 function archive(){
   return button('archive','공동 주문으로 돌아가기')+'<h2>검증 주문 #104 · 시드니 실측</h2>'+
    note('2026-12-31 KST · 기록 보기 · 분산 서버가 꺼져 있을 때 접수한 커피 1잔의 처리 과정입니다.')+
    line('영수증 조회','2.60 ms')+line('DynamoDB 트랜잭션','19.78 ms')+line('접수부터 저장 확인까지','26.38 ms')+
    '<ol class="trail">'+archivedRows.map(([s,n,at,sent,stored,end])=>'<li><b>'+stage[s]+' · '+time(at)+'</b>'+
     note('발행 대기 '+ms(sent-at)+' · Kafka #'+n)+note('Flink 저장까지 '+ms(stored-sent)+' · Temporal 완료 '+time(end))+'</li>').join('')+'</ol>'+links();
 }
 function tracking(){
   if(archived)return archive();
   const orders=current().w.orders,o=order();
   if(!o)return button('archive','시드니 검증 주문 #104 보기')+note('주문판에 남은 주문이 없습니다.')+button('shop','첫 주문 만들기',true);
   selected=o.no;
   const t=o.trace;
   if(t&&!(t.id in timing)){
     timing[t.id]=null;
     request('ops',{task:'trace',no:o.no}).then(x=>{timing[t.id]=x;render()}).catch(()=>{delete timing[t.id]});
   }
   const more=t&&timing[t.id];
   const events=sample().events?.filter(e=>e.no===o.no)||[];
   const segments=[['멱등 영수증 조회',t?.lookup],['입력·원장 준비',t?Math.max(0,+(t.prepare-t.lookup).toFixed(2)):null],['DynamoDB 트랜잭션',more?.write]];
   const peak=Math.max(...segments.map(x=>x[1]||0));
   return `<label>공동 주문<select id="traceOrder">${orders.map(q=>option(q.no,'#'+q.no+' · '+Town.stores[q.shop]+' · '+money(q.sum),o.no)).join('')}</select></label>
    ${button('archive','시드니 검증 주문 #104 보기')}
    <div class="traceCode">${t?'Trace ID '+t.id:'추적 도입 전 주문'} · ${stage[o.stage]}</div>
    ${segments.map(([s,n])=>line(s,(n===peak&&n>0?'최장 · ':'')+ms(n))).join('')}
    ${line('접수부터 저장 확인까지',ms(more?.total))}${note('서버 내부 측정 · 저장 충돌 '+(t?.conflicts??'미측정')+'회 · 단계별 반올림과 준비 시간 포함')}
    <h3>주문과 이벤트</h3><ol class="trail">${o.history.map(([at,s,actor])=>{
      const e=events.find(x=>x.stage===s);
      return `<li><b>${stage[s]} · ${time(at)}</b>${note(actor+' · '+(e?'Kafka #'+e.offset:'분산 처리 표본 없음'))}
      ${e?note('발행 요청 '+(e.sentAt?time(e.sentAt):'미측정')+' · Flink 저장까지 '+ms(e.sentAt?Math.max(0,e.stored-e.sentAt):e.ms))+note('Temporal '+(e.finished?time(e.finished)+' · '+e.attempt+'회차 완료':'처리 대기')):''}</li>`
    }).join('')}</ol>
    ${note('단계 시간은 KST입니다. 분산 처리 서버가 제공한 최근 16개 이벤트만 대조합니다. 예전 표본은 원장 발생부터 저장까지 표시합니다.')}
    ${button('copy','이 금액을 새 모의 장부로 복사')}${links()}${streamControls()}`;
 }
 function matching(){
   if(!doc)return note('모의 PG 원장을 읽고 있습니다.');
   const b=doc.book;
   return `<h2>결제 대사 · ${b.day}</h2>${note('방문자별 모의 승인 내역입니다. 실제 결제와 공동 장부에 영향이 없습니다. 기록은 마지막 변경 후 24시간 동안 열 수 있습니다.')}
   ${b.rows.map(r=>{
      const cmd={unknown:['lookup','원거래 조회'],double:['void','두 번째 승인 취소'],mismatch:['hold','금액 차이 보류'],missing:['hold','누락 보류']}[r.state];
      return `<div class="bill"><div class="row"><b>${r.source?'복사본 #'+r.source:'#'+r.no}</b><b class="${cmd?'risk':'safe'}">${bill[r.state]}</b></div>
      ${note('주문 '+money(r.amount)+' · 승인 순액 '+(r.visible?money(r.paid):'미확정'))}
      ${r.pg.map(p=>note(p.id+' · '+(p.kind==='void'?'취소 '+p.origin:'승인')+' '+money(p.amount))).join('')}
      ${r.history.map(h=>note(time(h.at)+' '+({lookup:'조회 완료',void:'중복 승인 취소',hold:'보류 처리'})[h.action])).join('')}
      ${cmd?button('fix-'+cmd[0]+'-'+r.no,cmd[1]):''}</div>`
   }).join('')}
   <h3>${b.closed?'마감 완료 · '+time(b.closedAt):'마감 전 검토'}</h3>
   ${line('확정 매출',money(b.gross))}${line('보류 금액',money(b.held))}${line('수수료 3% 차감 후',money(b.net))}
   ${b.closed?button('export','마감 보고서 저장',true):button('close',b.open?'미해결 '+b.open+'건':'일 마감 확정',true,!!b.open)}
   ${button('reset','새 모의 장부 열기')}${source('operations.py','대사 처리 소스')}`;
 }

 // 2026-12-31 시드니 Lambda에서 측정한 100건을 서버 실행 없이 다시 볼 수 있다.
 const captured={at:1798709949962,base:{n:100,ms:78.82,tps:1269,errors:0,gross:473000,avg:36.45,p95:61.81,p99:78.47},index:{n:100,ms:1.36,tps:73529,errors:0,gross:473000,avg:.89,p95:1.21,p99:1.24}};
 // 1,000건은 로컬에서 같은 함수를 실행한 기록으로만 제공한다.
 const thousand={at:Date.parse('2026-12-31T18:43:28+09:00'),base:{n:1000,ms:68.83,tps:14529,errors:0,gross:4748000,avg:34.35,p95:64.55,p99:67.7},index:{n:1000,ms:6.39,tps:156495,errors:0,gross:4748000,avg:3.74,p95:5.77,p99:5.94}};
 function load(){
   const data=record===1000?thousand:record?captured:doc?.bench;
   return `<h2>같은 주문, 다른 조회 방식</h2>
    ${note('Lambda 안의 SQLite에 동시 요청을 모아 순차 처리합니다. 주문 API의 네트워크 성능은 포함하지 않습니다. 전체 참여자 합산 분당 2회까지 실행합니다.')}
    <div class="opChoices">${[10,50,100].map(n=>`<button data-op="size-${n}" aria-pressed="${size===n}">${n}건</button>`).join('')}</div>
    ${gate()||button('bench',size+'건 실행',true)}
    ${button('record',record===100?'내 측정으로 돌아가기':'시드니 실측 재생 · 100건')+button('thousand',record===1000?'내 측정으로 돌아가기':'로컬 실측 재생 · 1,000건')}
    ${data?`<h3>${record===1000?'로컬 실측':record?'시드니 실측':'내 측정'} · ${data.base.n}건</h3>
     ${note(new Intl.DateTimeFormat('ko-KR',{dateStyle:'short',timeStyle:'medium',timeZone:'Asia/Seoul'}).format(data.at)+' KST')}
     <table><thead><tr><th>지표</th><th>순차 탐색</th><th>인덱스</th></tr></thead><tbody>
     ${Object.entries({tps:'TPS',avg:'평균',p95:'P95',p99:'P99',ms:'전체',errors:'오류율',gross:'합계'}).map(([k,v])=>`<tr><th>${v}</th>${[data.base,data.index].map(r=>`<td>${k==='errors'?r.errors*100/r.n+'%':k==='gross'?money(r.gross):k==='tps'?r.tps.toLocaleString('ko-KR'):ms(r[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>
     ${note('같은 4,000개 상품 · 인덱스 생성 시간 제외 · 내부 큐 대기 포함')}
     ${!record&&loadBefore?line('별도 분산 서버 · 시작 → 현재',loadBefore+' → '+pressure()):''}`:''}
    ${note('분산 서버의 부하와 Kafka 적체는 별도 관측값입니다. 이 시험에서 공동 주문을 발행하지 않습니다.')}${source('operations.py','시험 코드')}`;
 }
 function pressure(){
   const s=sample();
   return s.flink==='RUNNING'?s.cpu+'% CPU · '+s.mem+'% RAM · '+Math.max(0,s.published-s.consumed)+'건':'미수집';
 }
 // 시드니 Temporal·Kafka 검증에서 기록한 순서다. 실시간과 재생 화면의 출처를 구별한다.
 const replay={
   delivery:[['seat','ok'],['coffee','ok'],['pay','ok'],['delivery','declined'],['pay','undo'],['coffee','undo'],['seat','undo'],['finish','compensated']],
   kafka:[['kafka','paused',10],['kafka','drained',0],['finish','done']],
   retry:[['retry','failed'],['retry','recovered'],['finish','done']]
 };
 // 실시간 공용 실습이 바뀌어도 각 화면은 해당 종류의 최근 실행만 표시한다.
 const runTimes={
   delivery:[1798710376575,1798710377803,1798710379012,1798710380219,1798710381420,1798710382628,1798710383825,1798710383892],
   kafka:[1798710407254,1798710413772,1798710413890],retry:[1798710437448,1798710441487,1798710441559]
 };
 function latestRun(){
   const l=practice(),rows=sample().practice||[];
   const matches=mode=>topic==='fault'?mode===action:topic==='saga'?!['kafka','retry'].includes(mode):true;
   const latest=pendingRun?.id>(l.practice?.id||0)&&pendingRun.id>=l.start?pendingRun:l.practice;
   if(latest&&matches(latest.mode))return latest;
   for(const id of [...new Set(rows.map(e=>e.id))].sort((a,b)=>b-a)){
     const group=rows.filter(e=>e.id===id);
     const first=group[0];
     const mode=['kafka','retry'].includes(first.step)?first.step:group.find(e=>e.outcome==='declined')?.step||'none';
     if(matches(mode))return {id,mode,seat:first.seat,cups:first.cups};
   }
   return null;
 }
 function historyRows(){
   if(play)return replay[play.mode].slice(0,play.n).map(([step,outcome,lag],i)=>({step,outcome,lag,at:runTimes[play.mode][i],attempt:outcome==='recovered'?2:1}));
   const id=latestRun()?.id;
   return (sample().practice||[]).filter(x=>x.id===id);
 }
 function journey(){
   const l=practice(),s=sample(),r=latestRun(),rows=historyRows(),last=rows.at(-1);
   const wait=l.practice?age(l.practice.id+30000):0;
   const can=s.version===61&&l.state==='running'&&age(l.until)>60;
   const id=r?.id;
   const controls=topic==='saga'?`<div class="choose"><label>좌석<select id="opSeat">${Array.from({length:48},(_,i)=>String.fromCharCode(65+Math.floor(i/8))+(1+i%8)).map(k=>option(k,k,seat)).join('')}</select></label>
      <label>커피<select id="opCups">${[1,2,3,4,5,6].map(n=>option(n,n+'잔',cups)).join('')}</select></label></div>
      <label>실패 단계<select id="opFail">${['seat','coffee','pay','delivery','none'].map(v=>option(v,labels[v]||'정상 완료',fail)).join('')}</select></label>
      ${line('실습 승인 예정액',money(45000+3500*cups))}${note('좌석과 잔 수만 가져와 별도 PostgreSQL 원장에서 실습합니다. 다른 체험의 실제 기록은 변경하지 않습니다.')}
      ${button('run-'+fail,wait?wait+'초 후 실행':'Temporal 실행',true,!can||!!wait||!!gate())}`:
      button('run-'+action,wait?wait+'초 후 실행':faults[action]+' 실행',true,!can||!!wait||!!gate());
   const mode=topic==='saga'?'delivery':action;
   return controls+button('play-'+mode,play?'실시간으로 돌아가기':(mode==='delivery'?'배달 실패':faults[mode])+' 기록 재생')+
    (play?note('시드니 실측 재생 · 2026-12-31 KST · 간격 축소'+(play.mode==='delivery'?' · B2 · 커피 3잔':'')):id?note('공동 실행 '+time(id)+' KST · '+(labels[r?.mode]||faults[r?.mode]||'정상 경로')+(r&&!['kafka','retry'].includes(r.mode)?' · '+r.seat+' · '+r.cups+'잔':'')):note('실시간 실행은 아래에서 개발자 역할로 분산 처리 서버를 시작하세요.'))+
    (rows.length?`<ol class="trail">${rows.map(e=>`<li><b>${labels[e.step]}</b><span class="${['failed','declined','paused'].includes(e.outcome)?'risk':'safe'}">${outcomes[e.outcome]}</span>${note((e.at?time(e.at)+' · '+e.attempt+'회차':'기록 재생')+(e.step==='kafka'?' · 적체 '+e.lag+'건':''))}</li>`).join('')}</ol>`:id?note('실행 결과 확인 중 · 자동 재전송하지 않습니다.'):'')+
    (last?.step==='finish'&&!play?(s.assets||[]).filter(e=>e.id===id).map(e=>line(labels[e.step]+' 잔여',e.step==='pay'?money(e.qty):e.qty+'건')).join(''):'')+
    streamControls()+source('runtime/StreamLab.java','워크플로와 보상 소스');
 }
 function failure(){
   const f=doc?.fault;
   return `<label>장애 유형<select id="opFault">${Object.keys(faults).map(k=>option(k,faults[k],action)).join('')}</select></label>`+
     (['retry','kafka'].includes(action)?journey():action==='mismatch'?note('결제 대사의 105번에서 주문과 승인 원금의 차이를 확인하세요.')+button('match','모의 장부 열기',true):
     note('방문자별 임시 DB에서 실행합니다. 공동 매장 재고와 매출에는 영향이 없습니다.')+(gate()||button('incident','장애 재현',true))+
     (f?`<h3>${faults[f.mode]} · ${time(f.at)}</h3><ol class="trail">${f.events.map(e=>'<li>'+e+'</li>').join('')}</ol>`+
        line('저장된 주문',f.count+'건 · '+money(f.gross))+line('처리 시간',ms(f.ms)):'')+source('operations.py','격리 실험 소스'));
 }
 function metrics(){
   const {w,latency}=current(),s=sample(),m=w.machine?.sample;
   const recent=fleet?.metrics?.at>now()-660000?fleet.metrics:null;
   let out=`<h2>시드니 · 통합 관제</h2>${line('공동 접속 / 주문 누계',w.people.length+'명 / '+w.counts.orders+'건')}
    ${line('상태 API 왕복 / Lambda',ms(latency)+' / '+ms(w.lambdaMs))}
    ${line('분산 처리',pressure())}${s.at?line('Kafka 소비 / 초',s.rate+'건')+line('Flink 고유 / 중복',s.distinct+' / '+s.duplicates)+line('Temporal 실행 / 완료 작업',s.flows+' / '+s.activities):''}`;
   if(!fleet)return out+note('서버 관측값을 기다리고 있습니다.');
   out+=line('월 예약액 / 목표',money(fleet.budget.reserved)+' / '+money(fleet.budget.limit))+note('예약액은 실제 청구액과 다릅니다. 디스크와 기타 여유분을 포함합니다.');
   out+='<h3>호스트 사용률</h3>'+note('상태 '+time(fleet.now)+' KST · CloudWatch CPU는 부팅 구간을 포함한 5분 평균, 분산 서버는 최근 표본입니다. 수집 전과 정지 중에는 수치를 비워 둡니다.');
   for(const n of fleet.nodes){
     const h=recent?.hosts?.[n.id],live=n.state==='ready',from=h&&recent.at>=n.start?h:{};
     // CloudWatch의 시각은 5분 집계의 시작점이다. 기동과 겹친 첫 구간도 관측값으로 보존한다.
     const cpu=n.id==='stream'?s.cpu:from.cpuAt+300000>n.start?from.cpu:null;
     const mem=n.id==='stream'?s.mem:n.id==='square'?m?.memory:from.mem;
     out+=line(names[n.id]+' · '+status[n.state],live?'CPU '+(cpu==null?'—':cpu+'%')+' · RAM '+(mem==null?'—':mem+'%'):'—');
   }
   out+='<h3>API Gateway · 5분 집계</h3>'+note(recent?'수집 '+time(recent.at)+' KST · HTTP 4xx와 5xx 합산 · 집계 지연 가능':'수집 대기 · 최대 5분 간격');
   for(const [id,row] of Object.entries(recent?.api||{})){
     const n=row.Count;
     out+=line(names[id]||id,n?n+'건 · '+ms(row.Latency)+' · 오류 '+(((row['4xx']||0)+(row['5xx']||0))*100/n).toFixed(1)+'%':'표본 없음');
   }
   return out+'<h3>장애와 복구 이력</h3>'+note('이 화면에서 관찰한 변화와 최근 실습입니다.')+
     [...changes,...(s.practice||[]).filter(e=>e.outcome!=='ok').reverse().map(e=>time(e.at)+' · '+labels[e.step]+' '+outcomes[e.outcome]),
       ...fleet.nodes.filter(n=>n.repairs).map(n=>names[n.id]+' 자동 복구 요청 '+n.repairs+'회')].map(note).join('')+source('observer.py','관측 코드');
 }

 const missions=[
   ['결제했는데 주문이 없어요','102번 주문은 6,000원입니다. 승인 요청 이후 응답이 끊겼습니다.',['새 번호로 다시 승인','원거래부터 조회','매출을 수동으로 추가'],1,'응답 유실과 승인 거절은 다릅니다. 원승인 번호로 대조한 뒤 장부를 확정합니다.','미확정 결제의 재시도 기준을 어떻게 정할까요?','lookup',102],
   ['한 주문에 승인이 두 건이에요','103번 주문은 3,500원입니다. 모의 PG에는 같은 금액의 승인 두 건이 있습니다.',['두 번째 원승인만 취소','승인 두 건 모두 삭제','첫 번째 주문도 재전송'],0,'취소 대상과 원거래를 연결하면 취소 이력을 보존하면서 중복 환불을 막을 수 있습니다.','취소 응답이 유실되면 어떤 순서로 확인하나요?','void',103],
   ['마감 금액이 맞지 않아요','105번의 주문은 5,000원, 승인은 4,500원입니다.',['차액을 자동 결제','승인액을 덮어쓰기','정산을 보류하고 근거 확인'],2,'불일치 거래를 분리하면 나머지 매출을 마감하고 원본을 다시 대조할 수 있습니다.','승인일과 정산일이 다르면 어떤 키로 대조할까요?','hold',105]
 ];
 function mission(){
   const [title,story,answers,key,why,question,cmd,no]=missions[round],answer=score[round];
   const row=doc?.book.rows.find(r=>r.no===no);
   const total=missions.filter((m,i)=>score[i]===m[3]).length;
   return `<div class="row"><strong>사건 ${round+1} / 3</strong><b>${total*10} / 30점</b></div>
    <h2>${title}</h2><p>${story}</p>
    ${row?line('모의 장부 #'+no,bill[row.state]+' · '+(row.visible?money(row.paid):'확인 필요')):''}
    ${answers.map((a,i)=>button('answer-'+i,(i+1)+'. '+a,answer===i,answer!==undefined)).join('')}
    ${answer!==undefined?`<h3>${answer===key?'정답 · 10점':'다시 생각해 보세요'}</h3><p>${why}</p>
    ${answer!==key?button('again','다시 도전'):row&&!row.history.length?button('fix-'+cmd+'-'+no,'모의 장부에 복구 적용',true):note('처리 내역을 확인했습니다.')}
    <h3>면접 질문</h3><p>${question}</p>${source('operations.py','복구 코드 열기')}
    ${answer===key?button('advance',round<2?'다음 사건 →':'미션 처음부터'):''}`:''}
    ${button('match','전체 대사 장부 보기')}`;
 }
 function room(){
   return '<h2>컨베이어 위의 주문</h2>'+note('상자는 이벤트, 빨간 경광등은 장애, 정비 로봇은 복구, 금화는 정산을 나타냅니다. 적체는 최대 여덟 상자로 표시합니다.')+
    line('공동 주문',current().w.counts.orders+'건')+line('분산 처리',pressure())+
    button('play-kafka',play?'실시간으로 돌아가기':'적체와 복구 기록 재생',true)+
    (play?note('격리 토픽 재생 · '+historyRows().map(r=>outcomes[r.outcome]).join(' → ')):note('새 주문과 분산 처리 변화가 생기면 장면이 갱신됩니다.'))+
    button('shop','주문하러 가기')+button('saga','실시간 보상 체험')+button('watch','통합 관제 보기');
 }
 function paint(){
   if(!active())return;
   const {cafe,w}=current();if(!cafe||!w)return;
   const s=sample(),o=order(),event=(['saga','room'].includes(topic)||topic==='fault'&&['kafka','retry'].includes(action))?historyRows().at(-1):null;
   const fault=topic==='fault'&&doc?.fault?.mode===action;
   const missionNo=missions[round][7],answer=doc?.book.rows.find(r=>r.no===missionNo);
   const lag=event?.step==='kafka'?event.lag:Math.max(0,(s.published||0)-(s.consumed||0));
   const bad=topic==='mission'?!answer?.history.length:['failed','declined','paused'].includes(event?.outcome)||lag>0;
   const fix=topic==='mission'?!!answer?.history.length:['recovered','undo','compensated','drained'].includes(event?.outcome)||!!fault;
   const paid=archived|| (topic==='match'?doc?.book.closed:topic==='mission'?answer?.state==='ok':event?event.outcome==='done'&&!['kafka','retry'].includes(latestRun()?.mode)&&!play:o?.stage==='done'&&!bad);
   const msg=archived?'#104 · 저장 기록':topic==='mission'?'#'+missionNo+' · '+(answer?bill[answer.state]:'조회 중'):lag?'적체 '+lag+'건':event?outcomes[event.outcome]:topic==='match'&&doc?'대사 '+doc.book.open+'건 남음':o?'#'+o.no+' · '+stage[o.stage]:'주문 대기';
   const colors={ready:'#70ffd9',starting:'#ffce5b',delay:'#ff6d40',stopped:'#8899a3',stopping:'#edb484'};
   cafe.liveFloor(msg,null,fleet?.nodes.map(n=>colors[n.state]||'#8899a3'));
   cafe.operations({key:[topic,o?.no,o?.stage,doc?.rev,s.published,lag,event?.id,event?.step,event?.outcome].join('/'),
     count:Math.min(8,lag||(o||event||answer?1:0)),paid:!!paid,bad,fix});
   $('sceneNote').textContent=(play||archived?'기록 재생':topic==='mission'?'복구 미션':'데이터센터')+' · '+msg;
 }
 function render(){
   if(!active()||!current().me)return;
   if(!doc&&!reading&&!lastFetch)read();
   if(!lastWatch)watch();
   if(topic==='fault'&&!action)action='duplicate';
   picker.value=topic;
   $('nextOp').textContent=topic==='mission'?'처음으로':'다음 →';
   const text=({trace:tracking,fault:failure,bench:load,match:matching,saga:journey,watch:metrics,room,mission})[topic]();
   // 자동 관측 중 선택 상태와 키보드 초점을 보존한다.
   const focus=document.activeElement;
   if(panel.dataset.view!==topic||text!==lastText){
     const op=focus?.dataset.op,id=focus?.id,restore=panel.contains(focus)&&panel.dataset.view===topic;
     panel.dataset.view=topic;panel.innerHTML=text;lastText=text;
     if(restore)(id?$(id):panel.querySelector('[data-op="'+op+'"]'))?.focus({preventScroll:true});
   }
   panel.inert=busy;
 }
 let lastText='';
 picker.onchange=()=>navigate(picker.value);
 $('nextOp').onclick=()=>navigate(topics[(topics.indexOf(topic)+1)%topics.length]);
 $('reloadOps').onclick=()=>{setInfo('');timing={};read();watch();refresh()};
 panel.onchange=e=>{
   const v=e.target.value;
   if(e.target.id==='traceOrder')selected=+v;
   if(e.target.id==='opSeat')seat=v;
   if(e.target.id==='opCups')cups=+v;
   if(e.target.id==='opFail')fail=v;
   if(e.target.id==='opFault'){action=v;play=null}
   render();paint();
 };
 panel.onclick=async e=>{
   const b=e.target.closest('[data-op]');if(!b||b.disabled||busy)return;
   const [op,v,no]=b.dataset.op.split('-'),{me}=current();
   setInfo('');
   if(topics.includes(op)&&op!=='bench'){navigate(op);return}
   if(op==='archive'){archived=!archived;$('desk').scrollTop=0}
   if(op==='developer'){move(me.shop,'dev',me.pos);return}
   if(op==='shop'){selected=0;select('shop');return}
   if(op==='boot'){await lab.boot();refresh()}
   if(op==='leave'){lab.leave();setInfo('사용 시간 연장을 중지했습니다.')}
   if(op==='incident')await execute('fault',{mode:action});
   if(op==='fix')await execute('fix',{action:v,no:+no});
   if(op==='close')await execute('fix',{action:'close'});
   if(op==='reset'||op==='copy'){
     if(!confirm('현재 모의 장부를 새 실습으로 교체할까요? 공동 주문은 그대로 유지됩니다.'))return;
     const before=doc?.rev;await execute('reset',op==='copy'?{no:order().no}:{});
     if(doc?.rev!==before){round=0;score={};navigate('match')}
   }
   if(op==='size')size=+v;
   if(op==='record')record=record===100?false:100;
   if(op==='thousand')record=record===1000?false:1000;
   if(op==='bench'){loadBefore=pressure();await execute('bench',{size})}
   if(op==='run')await execute('journey',{mode:v,seat,cups,previous:practice().practice?.id||0});
   if(op==='play')play=play?null:{mode:v,n:1};
   if(op==='answer'&&score[round]===undefined)score[round]=+v;
   if(op==='again')delete score[round];
   if(op==='advance'){round=(round+1)%missions.length;if(!round)score={};$('desk').scrollTop=0}
   if(op==='export'&&doc?.book.closed){
     const link=document.createElement('a');
     link.href=URL.createObjectURL(new Blob([JSON.stringify(doc.book,null,2)],{type:'application/json'}));
     link.download='모의정산_마감_'+doc.book.day+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
   }
   render();paint();
 };
 setInterval(()=>{
   if(!active()||document.hidden||!current().me)return;
   if(play&&play.n<replay[play.mode].length){play.n++;paint();render()}
   if(performance.now()-lastWatch>20000)watch();
   if(performance.now()-lastFetch>150000)read();
   if(topic==='saga'||topic==='fault')render();
 },1000);
 return {render,trace,paint};
};
