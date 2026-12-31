// 기존 상권의 주문과 증거를 읽는 운영 센터. 모든 실습에 가상 데이터를 사용한다.
'use strict';
window.OpsViews=(()=>{
 const labels={partner:'업체 연동',lab:'성능과 복구',trace:'주문 추적',cash:'계좌와 구독',team:'상담과 결재',cloud:'예산과 보안',twin:'3D 재생'};
 const kinds={link:'계좌 동의 변경',subscribe:'구독',unsubscribe:'해지',renew:'자동 승인',transfer:'이체',rotate:'키 발급',partner:'업체 주문',schema:'계약 검사',shift:'경로 변경',resend:'재전송',openRoom:'상담 개설',join:'참여',chat:'메시지',invite:'초대',request:'기안',decide:'결재',leave:'상담 종료'};
 const statuses={invalid:'서명 불일치',timeout:'응답 지연 실험',isolated:'업체 일시 차단',reserved:'재고 예약',duplicate:'중복 확인',received:'수신 확인',unknown:'응답 미확정'};
 const status=x=>statuses[x]||x;
 const accounts=['가상 한강','가상 서울','June Pay'];
 const formats={json:'JSON',xml:'XML',fixed:'고정 길이'};
 const modes={optional:'선택 필드 추가',required:'매장 필수화',remove:'상태 삭제',string:'금액을 문자로',default:'기본 매장 변경',code:'HTTP 201로 변경',v2:'V2 경로 분리'};
 const x=(id,name,primary=false,off=false)=>`<button data-x="${esc(id)}" class="${primary?'primary':''}" ${off?'disabled':''}>${name}</button>`;
 const pair=(a,b)=>`<div class="pair">${a+b}</div>`;
 const small=t=>'<small>'+t+'</small>';
 const traces=()=>w.traces.filter(r=>r.stock);
 const moment=t=>new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false});
 function shell(tab){
  return `<section class="ops"><div id="opNote" hidden role="status"></div><div class="opbar">${Object.entries(labels).map(([k,t])=>`<a href="#ops-${k}" ${tab===k?'aria-current="page"':''}>${t}</a>`).join('')}</div><div id="opBody" class="stack" aria-live="polite"><p>운영 기록을 조회하고 있습니다.</p></div></section>`
 }
 function partner(d,s){
  const c=d.contract,h=d.shadow;
  return pair(panel('업체 주문 보내기',`<p>연동 키를 발급하고 전문을 전송하면 공동 주문판에 재고가 5분간 예약됩니다. 결제는 주문판에서 직접 확정합니다.</p>
  <div class="row">${tag(d.secret?'서명 키 준비됨':'키 없음')+x('rotate',d.secret?'키 교체':'연동 키 발급',!d.secret)}</div>
  <div class="actions">${select('fmt',formats,s.fmt,'전문 형식')+select('ver',{v1:'V1',v2:'V2'},s.ver,'규격 버전')}</div>
  <label>외부 거래 번호<input id="ext" value="${esc(s.ext)}" maxlength="24"></label>
  <label>주문 전문<textarea id="payload" rows="2" maxlength="512">${esc(s.payload)}</textarea></label>
  ${small('상품 0~9 · 수량 1~6 · 고정 길이는 V1 상품 3자리, 수량 2자리')}
  ${actions(x('partner','서명 후 예약',true,!d.secret),x('fresh','새 거래 번호'),'<a href="#orders">주문판 ↗</a>')}
  <details><summary>장애와 중복 확인</summary><p>같은 거래 번호로 다시 보내거나 연속 3회 지연시켜 해당 형식만 30초간 차단해 보세요.</p>${actions(x('invalid','잘못된 서명'),x('timeout','지연 주입'),x('lost','예약 후 ACK 유실'))}</details>
  ${Object.entries(d.vendors).map(([k,v])=>small(formats[k]+' · 지연 '+v.failures+'회 '+(v.until>now()?time(v.until)+'까지 차단':''))).join('')}`),
  panel('기존 앱과 업체 호환성',metrics([['검사',c.rows.length+'곳'],['영향',c.blocked+'곳'],['신규 조회',d.phase+'%']])+`<p>앱 10개와 업체 20개의 합성 요청을 재생합니다. 필드 타입과 기본값, 응답 코드가 달라지면 전환을 차단합니다.</p>
  ${actions(select('contract',modes,c.mode,'변경할 규격'),x('schema','계약 검사',true))}
  <details><summary>호출별 결과와 응답 비교</summary>${table(['호출자','영향','입출력'],c.rows.map((r,i)=>[r.name,r.issues.join(', ')||'일치',x('sample:'+i,'비교')]))}</details>
  <h3>조회 경로 전환</h3><p>공동 주문을 두 방식으로 읽고 가상 조회 100건의 비율을 바꿉니다. 차이가 나면 즉시 0%로 복귀합니다.</p>
  <div class="rail">${[0,5,20,50,100].map(i=>'<b class="'+(i===d.phase?'active':'')+'">'+i+'%</b>').join('')}</div>
  ${actions(x('shift','다음 비율',true,!!c.blocked||d.phase===100),x('fault','100원 차이 주입',false,!!c.blocked),x('reset','0% 복귀'))}
  ${h?small((h.sample?'예제':'공동 주문')+' '+h.observed+'건 · '+(h.rollback?'자동 복귀':'일치')+' · 불일치 '+h.diffs.length+'건')+(h.diffs.length?table(['주문','기존','신규'],h.diffs):''):''}`))+
  panel('웹훅 수신 확인',d.hooks.length?table(['예약','전문','외부 거래','시각','고정 수신처'],d.hooks.map(r=>['#'+r.no,formats[r.fmt],esc(r.mask),time(r.at),x('delivery:'+r.event,'수신 조회')+' '+x('resend:'+r.event,'같은 알림 재전송')])):'<p>예약 후 같은 알림을 다시 보내 수신처에서 중복을 걸러내는지 확인해 보세요.</p>')
 }
 // 100ms 단위 이산 시간 모델이다. 실제 서버로 부하를 보내지 않는다.
 function simulate(rate,guard){
  const q=[],window=[],latency=[],series=[];
  let tokens=48,drop=0,fail=0,paid=0,cache=0,peak=0,until=0,breaks=0;
  for(let t=0;t<120;t++){
   tokens=Math.min(48,tokens+12);
   while(window.length&&window[0]<=t-10)window.shift();
   const bad=t>=30&&t<60;
   for(let j=0;j<(t<100?rate/10:0);j++){
    const priority=j%5===0;
    if(guard&&(!tokens||window.length>=130||q.length>=80)&&!priority){drop++;continue}
    if(guard&&!priority){tokens--;window.push(t)}
    if(q.length>=(guard?100:500)){drop++;continue}
    q.push({priority,t})
   }
   if(guard)q.sort((a,b)=>b.priority-a.priority);
   peak=Math.max(peak,q.length);
   // 결제에 독립 슬롯을 배정하고 조회 의존성이 실패하면 일정 시간 캐시 결과를 사용한다.
   let slots=guard?12:bad?4:12;
   let browse=guard?8:slots;
   for(let k=0;k<slots&&q.length;k++){
    if(!q[0].priority&&!browse)break;
    const job=q.shift();
    if(!job.priority)browse--;
    if(job.priority)paid++;
    else if(guard&&t<until)cache++;
    else if(bad){fail++;if(guard&&fail%3===0){until=t+10;breaks++}}
    latency.push((t-job.t+1)*100)
   }
   if(t%3===0)series.push(q.length)
  }
  latency.sort((a,b)=>a-b);
  return {peak,paid,fail,drop,cache,breaks,p95:latency[Math.ceil(latency.length*.95)-1],remaining:q.length,series}
 }
 function traffic(rate){
  const a=simulate(rate,false),b=simulate(rate,true);
  const line=(r,color)=>`<polyline fill="none" stroke="${color}" stroke-width="3" points="${r.series.map((v,i)=>i*10+','+(106-v/5)).join(' ')}"/>`;
  return `<p>10초 유입 중 3~6초에 조회 지연을 넣고 2초 더 관찰합니다. 외부 요청 없는 브라우저 실험입니다.</p>
  ${select('rate',{80:'초당 80건',200:'초당 200건',400:'초당 400건'},rate,'유입량')}
  <svg viewBox="0 0 390 115" role="img" aria-label="대기열 변화, 주황은 기본, 초록은 보호 적용"><rect x="100" width="100" height="110" fill="#fff1d7"/>${line(a,'#b65a16')+line(b,'#097663')}</svg>
  ${table(['대기열과 결과','기본 🟠','보호 🟢'],Object.entries({peak:'최대 대기',paid:'처리한 결제',fail:'조회 실패',drop:'진입 거절',remaining:'남은 대기',cache:'캐시 대체',breaks:'회로 차단',p95:'p95 (ms)'}).map(([k,t])=>[t,a[k],b[k]]))}
  ${small('토큰 버킷과 1초 이동 창으로 유입을 제한하고, 결제 우선순위와 전용 슬롯을 둡니다. 조회 3회 실패 시 1초간 캐시로 전환합니다.')}`
 }
 function lab(m,s){
  const dr=m.recovery;
  return panel('같은 조건으로 읽기 성능 비교',`<p>${esc(m.at.slice(0,10))} · 로컬 합성 데이터 실측 · 한 연결에서 순차 실행한 쿼리 지연(ms)과 초당 작업 수입니다. 실행 계획은 행 이름을 누르세요.</p>
  ${select('size',{10000000:'1천만 건',1000000:'100만 건',100000:'10만 건 · DB 및 Java 비교',100:'100건 쓰기'},s.size,'합성 행 수')}
  ${table(['실험','p50','p95','p99','처리/초','블록 / 읽기','결과값','횟수'],m.results.map((r,i)=>r.rows===s.size?[r.plan?x('plan:'+i,r.name):r.name,...r.ms,Math.round(r.tps),r.blocks!=null?r.blocks+' / '+r.reads:'—',r.value,r.n]:null).filter(Boolean))}
  ${small('기본 엔진은 PostgreSQL입니다. 집계는 매장 23의 후반부 금액 합계, 페이지 조회는 90% 다음 번호입니다. 100건 쓰기는 한 트랜잭션 기준입니다. 동일 행 잠금 대기 '+m.lockMs+'ms 뒤 타임아웃과 잠금 해제 후 성공을 확인했습니다.')}`)+
  pair(panel('유입량과 대기열',traffic(s.rate)),panel('삭제 직전으로 복구',`<p>PostgreSQL 전체 백업을 검증하고 WAL을 다른 인스턴스에서 삭제 직전까지 재생했습니다. 아래에서는 이 기록을 단계별로 확인합니다.</p>
  ${metrics([['실측 복구',dr.rto+'초'],['누락',dr.diff+'건'],['검증',dr.verified?'일치':'확인 필요']])}
  ${actions(x('dr:0','삭제 전',s.dr===0),x('dr:1','삭제 후',s.dr===1),x('dr:2','시점 복구',s.dr===2))}
  ${table(['거래','합계'],[dr.before,dr.lost,dr.recovered][s.dr].map(([i,v])=>['#'+i,won(v)]))}
  ${small('복구 목표 시점 대비 누락 0건 · 이 실험의 소요 시간이며 운영 복구 보장값은 아닙니다.')}
  <details><summary>복구 데이터 SHA-256</summary><code>${dr.digest}</code></details>`))
 }
 function cash(d){
  const sub=d.sub;
  return pair(panel('가상 계좌 연결',`<p>체험용 두 계좌와 현재 브라우저의 June Pay 지갑만 사용합니다. 외부 금융기관과 연결되지 않습니다.</p>
  ${d.accounts.map((v,i)=>`<div class="opline"><b>${accounts[i]}</b>${won(v)}${x('link:'+i,d.linked[i]?'동의 철회':'연결 동의',!d.linked[i])}</div>`).join('')}
  <div class="opline"><b>June Pay</b>${won(d.cash)}<a href="/june-pay/">원장 ↗</a></div>
  <div class="actions"><label>출금 ${select('src',accounts,0,'출금')}</label><label>입금 ${select('dst',accounts,2,'입금')}</label></div>
  <label>이체 금액 (원)<input id="amount" type="number" min="1" max="50000" value="5000"></label>${actions(x('transfer','가상 이체 확인',true))}`),
  panel('1분 간격 가상 구독',`<p>회당 1,000원씩 최대 2회 June Pay에서 출금합니다. 창을 닫아도 AWS에서 진행됩니다. 승인 실패 시 1분 뒤 한 번만 재시도합니다.</p>
  ${metrics([['최근 상태',sub.status||'시작 전'],['결제 횟수',(sub.count||0)+' / 2'],['다음 승인',sub.due?time(sub.due):'—']])}
  ${sub.due?'<p>'+moment(sub.due)+' KST</p>':''}
  ${actions(sub.active?x('unsubscribe','구독 해지'):x('subscribe','2회 결제 동의',true),sub.active?'':x('decline','동의 후 첫 거절 실험'),x('refresh','새로고침'))}
  ${table(['시각','처리','상태'],d.logs.filter(l=>['subscribe','unsubscribe','renew'].includes(l.task)).slice(0,6).map(l=>[time(l.at),kinds[l.task],status(l.outcome)]))}`))+
  panel('이체 전후 대사',d.moves.length?table(['시각','거래 끝자리','경로','금액','합계 차이'],d.moves.map(m=>[time(m.at),m.ref,accounts[m.src]+' → '+accounts[m.dst],won(m.amount),won(m.after.reduce((v,n,i)=>v+n-m.before[i],0))])):small('계좌를 연결한 뒤 이체하면 세 잔액 합계의 변화를 확인할 수 있습니다.'))
 }
 function team(d,s){
  const r=d.thread,owner=r.role==='기안자',doc=r.doc||{};
  if(!d.room)return pair(panel('두 사람이 함께하는 상담',`<p>상담방을 만든 뒤 다른 브라우저나 휴대폰에 QR을 공유하세요. 일회 초대는 10분간 유효합니다. 상담방은 24시간 뒤 닫힙니다.</p>
   ${actions(x('openRoom','상담방 열고 초대',true))}`),panel('검토자로 참여',`<p>초대 링크를 열거나 아래에 붙여 넣어 참여하세요. 체험 전용이므로 개인 정보는 입력하지 마세요.</p>
   <label>초대 링크<input id="invite" autocomplete="off" value="${esc(s.invite)}"></label>${actions(x('join','초대 수락',true))}`));
  return pair(panel('비공개 상담 · '+r.count+'명',`<div class="bar">${tag(r.role)}<small id="socket">알림 연결 중</small></div>
   ${r.count<2?actions(x('invite','새 초대 QR 생성')):''}
   <div class="talk" id="talk">${r.talk.map(t=>`<div class="${t.role===r.role?'self':''}">${small(t.role+' · '+time(t.at))}${esc(t.text)}</div>`).join('')||'<p>상대방이 들어오면 메시지를 주고받을 수 있습니다.</p>'}</div>
   <label>메시지 · 개인 정보 입력 금지<textarea id="chat" maxlength="140" rows="2"></textarea></label>
   ${actions(x('chat','보내기',true),x('leave','양쪽 상담 종료'))}${small('종료 예정 '+moment(r.until)+' KST · 최근 30개 표시')}`),
   panel('복구 요청과 결재',`<p>기안자와 검토자는 서로 다른 지갑이어야 합니다. 결재 결과만 기록되며 주문 변경이나 서버 조작은 실행되지 않습니다.</p>
    ${doc.state?tag('제'+doc.version+'안 · '+doc.state)+'<p>'+esc(doc.text)+'</p>':''}
    ${owner&&doc.state!=='대기'?`<label>기안 내용<textarea id="draft" maxlength="140" rows="3">${esc(s.draft||'미확정 거래의 원장과 수신 확인 기록을 먼저 대조해 주세요.')}</textarea></label>${actions(x('request','검토 요청',true))}`:!owner&&doc.state==='대기'?actions(x('approve','승인',true),x('reject','반려')):small(owner?'검토자의 결재를 기다리고 있습니다.':'기안자의 검토 요청을 기다리고 있습니다.')}
    ${r.history.length?table(['시각','문서','처리자','결과'],r.history.map(h=>[time(h.time),x('history:'+r.history.indexOf(h),h.version+'안'),h.role,h.state])):''}`))
 }
 function cloud(d,f,policy){
  const alerts=d.logs.filter(l=>l.alert),b=f?.budget;
  const match=b&&policy.limit===b.limit&&f.guarded===policy.guarded&&b.enabled&&f.nodes.map(n=>n.id).sort().join()===policy.nodes.join();
  return pair(panel('AWS 공동 예산',b?`<div class="bar">${tag(b.month+' KST')}${tag(match?'Terraform 계획 일치':'구성 확인 필요')}</div><p>모든 체험 서버의 고정비와 기동 예약 추정치입니다. AWS 실제 청구액과 다를 수 있습니다.</p>
   ${metrics([['월 목표',won(b.limit)],['예약 추정',won(b.reserved)],['남은 예산',won(b.left)]])}
   <progress value="${b.reserved}" max="${b.limit}" aria-label="월 예산 사용 추정"></progress>
   ${table(['서버','확인 상태','오늘 남은 기동','예약 분'],f.nodes.map(n=>[esc(n.id),esc(n.state),n.left,b.minutes[n.id]||0]))}
   ${small('고정비 '+won(b.fixed)+' · 여유분 '+won(b.extra)+' · 환산 기준 '+won(policy.fx)+'/USD')}
   ${actions('<a href="/together/?fleet=1">서버 운영 화면</a>','<a href="https://github.com/Ryucho7/orderflow/actions/workflows/june-city.yml">GitHub 검증 ↗</a>',x('refresh','다시 조회'))}
   <details><summary>Git 기준 계획 · 서버 수, 월 한도, 기동 보호 대조</summary>${obj(policy)}</details>`:'<p>예산 확인 불가</p>'+x('refresh','다시 조회')),
   panel('내 보안 및 운영 기록',`<p>최근 36건에서 서명 오류, 반복 지연, 호환 중단, 승인 실패를 찾습니다. 요청 전문과 비밀 키는 기록하지 않습니다.</p>
   ${tag('주의 '+alerts.length+'건')} ${alerts.length?'<b class="warn">'+status(alerts[0].outcome)+'</b>':''}
   ${table(['시각','역할','작업','결과'],d.logs.map(l=>[time(l.at),l.role,kinds[l.task],'<span class="'+(l.alert?'warn':'')+'">'+status(l.outcome)+'</span>']))}`))
 }
 function picked(s){return traces().find(r=>r.seq===s.seq)||traces()[0]}
 function evidence(d,s){
  const t=picked(s),alert=d.logs.find(l=>l.alert);
  return ['[A] '+(t?'기록 '+t.seq+' · 주문 '+(t.order||'없음')+' · '+(stages[t.stage]||t.stage)+' · 매출 증감 '+won(t.amount):'최근 상세 기록 없음'),
   '[B] '+(alert?'운영 주의 · '+time(alert.at)+' '+status(alert.outcome):'최근 내 운영 경보 없음'),
   '[C] '+(live?'분산 처리 연결됨':'분산 처리 실시간 상태 미확인')+' · 마지막 처리 순번 '+(pipe.processed??'미확인'),
   '[D] 원장과 수신 확인을 대조하고, 미확정 거래는 실행 전 담당자 검토가 필요합니다.'].join('\n')+'\n'
 }
 function trace(d,s){
  const ts=traces(),t=picked(s);
  return panel('공동 주문의 처리 경로',t?`<div class="bar">${select('traceId',Object.fromEntries(ts.map(r=>['r'+r.seq,'순번 '+r.seq+' · '+(r.order?'#'+r.order:'도시')+' · '+(stages[r.stage]||r.stage)+' · '+time(r.at)])),'r'+t.seq,'기록 선택')}${x('latest','최신 기록')}</div>
  <div class="path">${x('code:'+(t.adapter?'adapter':'order'),(channels[t.channel]||'도시')+' → Lambda')}<b>→</b>${x('code:trace','DynamoDB · '+t.seq)}<b>→</b>${tag('Kafka '+(pipe.sent>=t.seq?'발행':'미확인'))}<b>→</b>${tag('Flink '+(pipe.processed>=t.seq?'반영':'미확인'))}</div>
  ${small('경로를 눌러 배포된 Python 코드를 확인하세요. SQL 실행 계획은 별도 합성 DB 실험에서 확인할 수 있습니다.')}
  ${actions(x('code:wallet','분개 함수'),x('event','이벤트 원문'),'<a href="#ops-lab">SQL 실행 계획</a>','<a href="#ops-twin">3D 재생</a>')}
  <code>${t.id}</code> · 서버 커밋 전 계산 ${t.compute}ms
  ${table(['항목','커밋 전','커밋 후'],[['상태',stages[t.prev]||'—',stages[t.stage]||t.stage],['공동 순매출',...t.net.map(won)],...t.stock.flatMap((n,i)=>n===t.prior[i]?[]:[[menu[i][0],t.prior[i],n]])])}`:'<p>새 주문의 처리 이력을 확인하려면 먼저 상품을 주문해 주세요. <a href="#city">도시에서 주문하기</a></p>')+
  panel('장애 분석과 검토',`<label>확인할 증상<textarea id="question" rows="2" maxlength="180">${esc(queryText||'주문 처리와 원장 반영이 일치하나요?')}</textarea></label>
  ${actions(x('guide','근거 찾기',true),x('ai','기기 내 AI 분석'),x('pdf','분석 PDF'),x('handoff','검토 기안 작성'))}
  ${small('AI는 처음 사용할 때 모델을 다운로드합니다. WebGPU 미지원 시 기록과 검색 근거를 제공합니다. 결재는 다른 참여자가 확인합니다.')}
  <pre id="opsAnswer">${esc(evidence(d,s))}</pre>`)
 }
 function twin(s){
  const list=traces().reverse(),t=picked(s),i=list.findIndex(a=>a.seq===t?.seq);
  return panel('3D 상점가 시간 이동',t?`<div class="bar"><h3>${time(t.at)} · ${t.order?'#'+t.order:'도시'} ${stages[t.stage]||t.stage}</h3>${tag(s.seq?'과거 기록':'현재 기록')}</div>
  <input aria-label="주문 순번" id="scrub" type="range" min="0" max="${list.length-1}" value="${i}">
  ${metrics([['공동 순매출',won(t.net[1])],['진행 중',t.active+'건'],['커피 재고',t.stock[0]+'개']])}
  ${actions(x('play',s.play?'일시 정지':'순서대로 재생',true),x('latest','실시간 복귀'),x('spin','방향 전환'),'<a href="#ops-trace">처리 경로</a>')}
  ${small('최근 '+list.length+'개 커밋 시점의 재고와 주문 수입니다. 물류는 전체 재고, 카페는 커피 재고입니다. 차량과 주방은 선택한 이벤트를 따릅니다.')}`:'<p>주문을 생성하면 재생 기록이 쌓입니다. <a href="#city">주문하기</a></p>')
 }
 return {shell,partner,lab,cash,team,cloud,trace,twin,evidence,labels,kinds,status,accounts,picked,traces,x}
})();
