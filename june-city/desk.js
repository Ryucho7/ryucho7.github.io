// 업무별 화면과 격리 실습. 참여자 개인용 실험과 공개 집계의 근거를 구별한다.
'use strict';
let modelData,seed=0,rain=false,engine,answer='',queryText='',storePage=0,filterArea=0,aiBusy=false;
const initial=s=>[...s].map(ch=>'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'[Math.floor((ch.charCodeAt(0)-44032)/588)]||ch).join('');
function searchItems(text){
 // 상품명·분류·초성의 부분 문자열을 역색인해 여러 검색어의 교집합을 구한다.
 if(!searchIndex){
  searchIndex=new Map();
  menu.forEach(([name,price,desc],i)=>{
   for(const value of [name,desc,initial(name)].map(s=>s.replaceAll(' ',''))){
    for(let n=0;n<value.length;n++)for(let m=n+1;m<=value.length;m++){
     const k=value.slice(n,m);if(!searchIndex.has(k))searchIndex.set(k,new Set());searchIndex.get(k).add(i)
    }
   }
  })
 }
 return text.trim().split(/\s+/).reduce((xs,k)=>!k?xs:xs.filter(i=>searchIndex.get(k)?.has(i)),menu.map((_,i)=>i))
}
function desk(which){
 if(['infra','game','hq'].includes(which)&&!lab)return panel('담당자 실습','<p>서버 연결 후 다시 조회하세요.</p>'+btn('sync','재연결'));
 return ({hq:office,data:analytics,member:club,game:incident,infra:hardware})[which]()
}
function office(){
 const h=lab.hq;
 const labels=['정상','주문 누락','중복 승인','장부 금액 차이','취소 불일치'];
 const liveRows=actual.length?table(['주문','POS','PG','주문 서버','회계','판정'],actual.map(r=>[...r,new Set(r.slice(1)).size===1?'일치':'차이'])):'<p>내 지갑으로 결제한 도시 주문이 없습니다.</p>';
 return panel('내 단말 대사 · 최근 8건','<p>오늘의 공개 합계와 별개로 본인의 보관 중인 주문을 PG·영수증·분개장과 비교합니다.</p>'+liveRows+actions(btn('refresh','다시 조회'),btn('close','마감 전 확인'),btn('export','Excel 저장'),btn('pdf','PDF 저장')))+
 panel('불일치 복구 · 격리 실습',`<p>다른 담당자의 결재가 필요한 건은 검토 링크를 전달하세요. 개인 장부에는 반영되지 않습니다.</p>
 ${table(['번호','POS','PG','주문','장부','판정','처리'],lab.recon.map((r,i)=>{
  const same=new Set(r).size===1;
  return [1001+i,...r.map(won),same?'일치':labels[i],same?'완료':lab.pending.includes(i)?btn('request','검토 링크'):lab.checks.includes(i)?btn('repair',[2,4].includes(i)?'취소 요청':'복구',i):btn('checkRow','원거래 조회',i)]
 }))}
 ${actions(btn('reconClose',lab.closed?'마감 완료':'대사 마감','','primary',lab.closed),btn('refresh','승인 확인'))}
 <details><summary>원거래 조회 및 복구 이력</summary>${obj({확인:lab.checks.map(i=>1001+i),수정:lab.history})}</details>`)+
 panel('가맹점 1,000곳 · 합성 배포',`<p>5 → 20 → 100 → 500 → 1,000곳 순으로 확대합니다. 오류율 2% 초과 시 이전 정책으로 자동 복귀합니다.</p>
 ${metrics([['안정 버전','V'+h.version],['진행',h.count+'곳'],['오류',h.errors+'곳']])}
 <progress max="1000" value="${h.count}"></progress>
 ${h.state==='rollback'?'<p class="warn">'+h.failedAt+'곳 단계에서 자동 복구했습니다.</p>':''}
 <div class="row">${select('hqRegion',{0:'전체 지역',...regions},h.candidate?.region||0,'지역')}${select('price',{3500:'커피 3,500원',3900:'커피 3,900원',4200:'커피 4,200원'},h.candidate?.price||3500,'가격')}${select('promo',{0:'할인 없음',500:'500원 할인'},h.candidate?.promo||0,'할인')}${select('stock',{10:'재고 10개',30:'재고 30개',60:'재고 60개'},h.candidate?.stock||30,'재고')}</div>
 ${actions(primary('pilot',h.state==='running'?'다음 단계':'배포 시작'),btn('bad','오류 주입'))}
 <div class="bar"><h3>배포 대상</h3>${select('storeFilter',{0:'전체',...regions},filterArea,'지역 필터')}</div><div id="branches">${branches()}</div>`)
}
function branches(){
 const h=lab.hq,rows=[];
 for(let n=1;n<=1000;n++){
  const area=(n-1)%4+1;
  if(filterArea&&area!==filterArea)continue;
  const staged=h.state==='running'&&n<=h.count&&(h.candidate.region===0||h.candidate.region===area);
  const rule=staged?h.candidate:h.areas?.[area]||h;
  rows.push([regions[area]+' '+n+'호',n%3?'가맹':'직영',won(rule.price-rule.promo),rule.stock,'V'+(staged?h.version+1:rule.version),n%41===0?'연결 지연':'수신'])
 }
 return table(['매장','구분','적용가','재고','정책','단말'],rows.slice(storePage*10,storePage*10+10))+actions(btn('before','이전','', '',!storePage),(storePage+1)+' / '+Math.ceil(rows.length/10),btn('after','다음','','',(storePage+1)*10>=rows.length))
}
function showStores(){filterArea=number('storeFilter');storePage=0;html('branches',branches())}
function analytics(){
 const durations=w.durations,avg=durations.reduce((s,x)=>s+x,0)/Math.max(1,durations.length)/1000;
 return panel('오늘 매출 · '+w.day,metrics([['순매출',won(w.net)],['평균 준비',avg.toFixed(1)+'초'],['취소율',(100*w.void/Math.max(1,w.count)).toFixed(1)+'%']])+
 `<div class="pair"><div>${table(['채널','순매출'],Object.entries(channels).map(([k,v])=>[v,won(w.channels[k]||0)]))}</div><div>${table(['지역','순매출'],Object.entries(regions).map(([k,v])=>[v,won(w.stores[k]||0)]))}</div></div>
 <details><summary>시간대 매출과 지역 편중</summary>${table(['한국시간','순매출'],Object.entries(w.hours||{}).map(([h,v])=>[h+'시',won(v)]))}
 ${Object.entries(w.stores).filter(([k,v])=>w.count>=5&&w.net>0&&v>w.net*.7).map(([k])=>'<b class="warn">'+regions[k]+' 지역 매출이 전체의 70%를 넘었습니다.</b>').join('')||'편중 경보 없음'}</details>
 <h3>판매 순위 · 재고 위험</h3>${table(['순위','메뉴','순수량','남은 재고','예상 소진'],menu.map(([name],i)=>[name,w.sold[i],w.stock[i]]).sort((a,b)=>b[1]-a[1]).map(([name,n,q],i)=>[i+1,name,n,q,n>0?Math.ceil(q/n)+'일':'표본 부족']))}
 <small>예상 일수는 오늘 현재까지의 판매량이 매일 반복된다는 가정입니다. 취소율이 20% 이상이면 경보를 표시합니다.</small>
 ${w.count&&w.void/w.count>=.2?'<b class="warn">취소율 주의 · 원거래 대사를 확인하세요.</b>':''}`)+
 panel('수요 예측과 동반 구매 추천',`<p>합성 이력 35일 중 28일로 학습하고 7일로 검증합니다. 오늘 판매량을 반영한 수요 이틀분과 안전 재고 3개를 기준으로 발주합니다.</p><div class="row">${select('seed',menu.map(x=>x[0]),seed,'기준 상품')}<label><input type="checkbox" id="rain" ${rain?'checked':''}>비 예보</label>${primary('predict','예측 실행')}</div><div id="forecast">${forecast()}</div>`)+
 panel('실시간 이벤트 분석','<div id="stream"></div>')
}
function forecast(){
 if(!modelData)return '';
 const {model:m,recommend:r}=modelData;
 return `<h3>${menu[seed][0]} · 합성 판매 추이</h3><div class="series">${m.values.map(n=>`<i title="${n}개" style="height:${n*100/Math.max(...m.values)}%"></i>`).join('')}</div>
 ${metrics([['수요',m.demand+'개'],['평균 절대 오차',m.mae+'개'],['권장 발주',m.reorder+'개']])}
 ${actions(btn('supply','권장량 입고','','primary',!m.reorder),btn('restock','10개 수동 입고'))}
 <h3>함께 구매한 상품</h3><p>기본 바구니와 공동 주문의 코사인 유사도에 내 구매 이력을 반영합니다.</p>
 ${actions(...r.map(([i,s])=>btn('pick',menu[i][0]+' · '+s,i)))}`
}
function club(){
 const used=profile.day===w.day;
 return panel('통합 멤버십',`<p>이 브라우저의 가상 지갑으로 POS와 모바일 채널에 함께 로그인합니다. 실명이나 비밀번호는 필요하지 않습니다.</p>
 ${member?'<b class="tall">회원 '+member.member+'</b><p>POS · 모바일 연결됨 · '+time(member.expires)+' 만료</p>'+btn('logout','이 브라우저에서 로그아웃'):primary('login','가상 멤버십 연결')}
 <details><summary>인가 과정</summary>명시적 동의 → 일회용 인가 코드 → PKCE 검증 → 30분 JWT 발급. 회원 키로 쿠폰을 확인하고 다른 고객의 토큰은 거절합니다.</details>`)+
 panel('오늘의 선착순 쿠폰',`<p>하루 1,000장 · 한 지갑에 한 장씩 1,000원을 할인합니다. 즉시 결제에 사용하며 취소 후 재발급되지 않습니다.</p>
 <progress value="${w.claims}" max="1000"></progress><h3>${1000-w.claims}장 남음</h3>
 ${used?'<p>'+profile.rank+'번째 발급 · '+(profile.used?'사용 완료':'결제 시 할인 선택 가능')+'</p>':''}
 ${actions(btn('claim','쿠폰 받기','','primary',used||!member),btn('tab','주문하러 가기','city'))}
 <small>원장은 DynamoDB에서 동시 발급을 제한합니다. 분산 서버가 실행되면 Kafka 이벤트를 Redis Lua로 중복 제거합니다.</small>
 <div id="drawInfo"></div><p><a href="/flow-city/#traffic">50명 단위 경쟁 실험 ↗</a></p>`)
}
const missions=['매장 주문 누락','승인 후 누락','키오스크 중복','소비 지연','재고 불일치','DB 잠금','배포 오류','복합 장애'];
function incident(){
 const m=lab.mission;
 return panel('장애 대응 훈련',`<p>합성 장애입니다. 단서를 확인하고 복구 순서를 선택하세요. 오답은 15점, 15초마다 1점씩 차감합니다.</p>
 <div class="row">${select('case',missions,m.i||0,'장애 유형')}${primary('mission','훈련 시작')}</div>
 ${m.start?`<h3>${esc(m.title)} · <span id="elapsed"></span></h3>
 ${actions(btn('clue','로그','log'),btn('clue','SQL 조회','sql'),btn('clue','추적','trace'))}
 ${m.evidence.map(s=>'<pre>'+esc(s)+'</pre>').join('')}
 ${m.done?'<p class="tall">'+m.score+'점 · '+m.seconds+'초</p>'+btn('incidentReport','장애 보고서 저장'):`<p>잘못된 복구 ${m.wrong}회</p><div class="tiles">${m.choices.map((s,i)=>btn('answer',esc(s),i)).join('')}</div>`}`:''}`)+
 panel('공동 순위 · 상위 10명','<p>내 평균 복구 시간 '+(lab.scores.length?Math.round(lab.scores.reduce((s,r)=>s+r.seconds,0)/lab.scores.length)+'초':'기록 없음')+'</p>'+table(['담당자','장애','초','점수'],w.ranks.map(r=>[r.name,missions[r.i],r.seconds,r.score])))
}
setInterval(()=>{if($('elapsed')&&lab?.mission.start)$('elapsed').textContent=Math.floor(((lab.mission.done||now())-lab.mission.start)/1000)+'초'},500);
function monitor(){
 if($('drawInfo')){
  const d=pipe.draw;
  html('drawInfo',actions(btn('draw','Redis 1,600건 경쟁 실험','','primary',!live))+
   (d?'서버 #'+d.seq+' · '+(d.failed?'실험 실패':d.issued+'장 발급 · 중복 '+d.duplicates+'건 · 마감 '+d.closed+'건'):'<small>분산 서버가 실행 중이면 별도 가상 사용자 1,300명이 총 1,600건을 신청합니다. 실제 지갑에는 영향이 없습니다.</small>')+
   '<small>로컬 검증 · 1,600건 중 발급 1,000건, 중복 300건, 마감 300건</small>')
 }
 if($('stream'))html('stream',`<p>${live?'분산 서버 연결됨':'분산 서버 정지 또는 수신 대기'} · <a href="/together/?ops=saga" target="_blank" rel="noopener">공동 매장에서 참여하기 ↗</a></p>
 ${metrics([['아웃박스',w.rev],['Kafka',pipe.sent??'—'],['Flink 반영',pipe.processed??'—']])}
 ${pipe.processed?`<p>워터마크 ${time(pipe.watermark)} · 지연 ${pipe.late}건 · 최근 5분 ${won(pipe.sliding)}</p>${table(['1분 고정 창','순액'],pipe.windows.map(([t,n])=>[time(t),won(n)]))}`:'<p>첫 처리 대기 중입니다. 아래는 AWS 원장의 수신 기록입니다.</p>'}
 ${table(['순번','발생','수신','작업','증감'],w.events.slice(0,10).map(e=>[e.seq,time(e.occurred),time(e.at),stages[e.state],won(e.amount)]))}`);
 if($('traces')){
 const times=measured.map(x=>x.ms).sort((a,b)=>a-b),pct=p=>times[Math.ceil(times.length*p)-1]||0;
 html('traces',metrics([['브라우저 요청',times.length],['P95',pct(.95)+'ms'],['P99',pct(.99)+'ms']])+table(['순번','작업','서버 확정 전','추적 ID'],w.traces.slice(0,8).map(t=>[t.seq,t.task,t.compute+'ms',t.id.slice(0,12)]))+'<small>최근 60회 브라우저 왕복 시간과 서버 내부 준비 시간을 구분합니다.</small>')
 }
}
function hardware(){
 const d=lab.move,k=lab.pods;
 return panel('83 · 재고 예약과 보상',`<p>메뉴를 담고 재고만 예약한 다음 주문판에서 결제 또는 취소합니다. 5분 뒤 미확정 수량은 해제됩니다. 조리 전 승인 취소 시 재고와 결제 역분개를 함께 반영합니다.</p>
 ${actions(btn('tab','예약하러 가기','city'),btn('tab','주문판 보기','orders'))}<a href="/together/?ops=saga">Temporal 보상 실습 ↗</a>`)+
 panel('84 · 무중단 전환 연습',`<p>격리 장부에서 스냅숏, 판매 추가, 변경 반영, 전환 순으로 실행하세요. 금액이 다르면 전환을 차단합니다.</p>
 ${metrics([['조회 경로',d.active],['남은 변경',d.lag],['원본 건수',Object.keys(d.src).length]])}
 ${actions(...Object.entries({init:'초기화',snapshot:'스냅숏',write:'판매 변경',sync:'변경 반영',switch:'V2 전환',rollback:'V1 복귀'}).map(([k,v])=>btn('migrate',v,k)))}
 ${table(['번호','V1','V2'],Object.entries(d.src).map(([k,v])=>[k,won(v),d.dst[k]?won(d.dst[k].won):'대기']))}
 <details><summary>로컬 Debezium 검증 기록</summary><p>2026. 12. 31. PostgreSQL → Debezium → Kafka → 신규 테이블. 스냅숏 2건, 수정 1건, 추가 1건을 반영한 뒤 양쪽 합계 14,000원과 차집합 0건을 확인했습니다.</p></details>`)+
 panel('85 · Kubernetes 배포 모의실험',`<p>공개 화면은 격리된 상태 모델로 동작합니다. 장애를 발생시킨 뒤 복구 또는 롤백을 선택하세요.</p>${metrics([['목표',k.desired],['준비',k.ready],['안정 버전','V'+k.version]])}
 <p>${k.failed?'후보 준비 실패 · 기존 버전 유지':k.candidate?'후보 준비 확인 대기':'후보 없음'}</p>
 ${actions(...Object.entries({scale:'확장·축소',kill:'Pod 종료',reconcile:'상태 조정',upgrade:'업데이트',bad:'잘못된 배포',rollback:'롤백'}).map(([id,label])=>btn('cluster',label,id)))}
 <small>로컬 kind에서 예측 API를 2개에서 3개로 확장하고 Pod 교체와 새 버전 준비 실패 후 3/3 복귀를 검증했습니다.</small>
 <p><a href="https://github.com/Ryucho7/orderflow/actions/workflows/june-city.yml">GitHub 실행 기록 ↗</a> · <a href="https://github.com/Ryucho7/orderflow/tree/main/street/SharedFlow/cityops">실제 실행 구성과 검증 코드 ↗</a></p>`)+
 panel('86 · 응답 시간과 추적','<div id="traces"></div><p>로컬 검증은 OpenTelemetry의 네 구간을 Grafana LGTM의 Tempo에서 재조회했습니다.</p><a href="/data-center/#observe">관제 장애 실습 ↗</a>')+
 panel('87 · 운영 도우미',`<p>최근 가상 로그와 운영 절차를 검색합니다. 생성형 답변은 WebGPU 기기에서만 사용하며 최초 실행 시 수백 MB의 모델 파일을 요청합니다. 주문·지갑·권한은 변경하지 않습니다.</p>
 <textarea id="question" rows="2" maxlength="180" placeholder="예시 · 결제는 됐는데 주문이 없어요">${esc(queryText)}</textarea>
 ${actions(btn('rag','근거 검색'),btn('llm','내 기기에서 AI 답변'))}<div id="opsAnswer" style="white-space:pre-wrap">${esc(answer)}</div>`)
}
// LLM에는 공개된 집계값과 선택된 절차만 전달한다. 자동 조치나 외부 API 도구는 연결하지 않는다.
const guide=[
 ['주문 승인 결제 응답 유실 누락 중복 ACK','단말 대기함의 ACK를 먼저 조회하고 PG와 주문을 대사하세요. 미확정 상태에서는 새 승인 번호를 만들지 마세요.'],
 ['재고 발주 품절 가격 충돌','매출 · AI에서 상품별 재고와 권장 발주량을 확인하세요. 거절 주문을 정리하고 수량을 수정합니다.'],
 ['분산 서버 Kafka Flink 지연 워터마크','원장 순번과 Kafka 발행, Flink 반영을 비교하세요. 서버 정지 중에는 다음 실행까지 변경이 대기합니다.'],
 ['배포 오류 Pod 장애 버전','후보의 준비 검사가 실패하면 확대를 멈추고 마지막 안정 버전으로 복귀하세요.'],
 ['환불 취소 장부 대사 정산','원승인을 조회한 뒤 승인·취소·회계 순액을 대조하고 다른 담당자의 검토를 요청하세요.'],
 ['매출 데이터 이행 스냅숏 CDC','변경 로그의 잔량과 원본·신규 금액 차이를 모두 확인한 뒤 조회 경로를 전환하세요.'],
 ['로그 추적 시간 응답 지연','추적 ID와 처리 순번을 기준으로 서버 준비 시간과 브라우저 왕복 시간을 분리하세요.']
];
async function consult(generate,context=''){
 if(aiBusy)return;
 queryText=val('question').trim()||'주문 승인 누락';
 const grams=s=>new Set(s.toLowerCase().replace(/\s/g,'').split('').map((c,i,x)=>c+(x[i+1]||'')));
 const q=grams(queryText);
 const refs=guide.map(([title,body],i)=>({body,i,score:[...grams(title+body)].filter(s=>q.has(s)).length})).sort((a,b)=>b.score-a.score).slice(0,2);
 const info='원장 '+w.rev+' · 발행 '+(pipe.sent??'미확인')+' · 단말 대기 '+queue.length+' · 현재 주문 '+w.orders.length+'건';
 const logs=w.events.slice(0,4).map(e=>'#'+e.seq+' '+stages[e.state]+' '+time(e.at)).join(' / ');
 const text=context+info+'\n'+logs+'\n'+refs.map(r=>'['+(r.i+1)+'] '+r.body).join('\n');
 function show(s){answer=s;if($('opsAnswer'))$('opsAnswer').textContent=s}
 show(text);if(!generate)return;
 aiBusy=true;
 try{
  if(!navigator.gpu||!await navigator.gpu.requestAdapter())throw Error();
  if(!engine){
   const ml=await import('./engine.js');
   engine=await ml.CreateMLCEngine('Qwen2.5-0.5B-Instruct-q4f16_1-MLC',{initProgressCallback:x=>show('모델 준비 '+Math.floor(x.progress*100)+'%\n'+text)})
  }
  const r=await engine.chat.completions.create({messages:[{role:'system',content:'한국어로, 제공된 근거 번호를 인용하고 읽기 전용 확인 절차만 두 문장으로 설명하세요. 미확정 거래 실행을 권하지 마세요.'},{role:'user',content:queryText+'\n근거\n'+text}],temperature:.1,max_tokens:180});
  show('기기 내 AI 답변 · 원문과 대조하세요.\n'+r.choices[0].message.content+'\n\n'+text)
 }catch{show('모델 또는 WebGPU를 사용할 수 없어 검색 근거만 표시합니다.\n'+text)}
 finally{aiBusy=false}
}
async function login(){
 const verifier=rng(32);
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
 const challenge=btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
 const app={client:channel==='mobile'?'mobile':'pos',redirect:base};
 const grant=await call({task:'authorize',...app,challenge,consent:true});
 const auth=await call({task:'token',...app,code:grant.code,verifier});
 access=localStorage.cityAccess=auth.access_token;member=await call({task:'member',access});
 hide();draw();message('POS와 모바일 채널에 멤버십을 연결했습니다.')
}
function report(){
 const headers=['원거래','POS','PG','주문','회계','검토'];
 return [headers,...actual.map(r=>['도시 '+r[0],...r.slice(1),new Set(r.slice(1)).size===1?'일치':'확인 필요']),...lab.recon.map((r,i)=>['실습 '+(1001+i),...r,new Set(r).size===1?'일치':'확인 필요'])]
}
const practice=(action,data={})=>send('practice',{action,labRev:lab.rev,...data});
async function handleDesk(a,id){
 if(a==='refresh'){await getLab();await sync(true);return draw()}
 if(a==='close')return send('close');
 if(a==='checkRow'||a==='repair')return practice(a==='checkRow'?'check':'repair',{i:Number(id)});
 if(a==='reconClose')return practice('close');
 if(a==='request')return practice('request');
 if(a==='allow'){const ok=await send('practice',review);if(ok)review=null;return}
 if(a==='pilot'||a==='bad')return practice('pilot',{fault:a==='bad',region:number('hqRegion'),price:number('price'),promo:number('promo'),stock:number('stock')});
 if(a==='before'||a==='after'){storePage+=a==='before'?-1:1;html('branches',branches());return}
 if(a==='export'||a==='pdf')return payReport(a==='export'?'xlsx':'pdf',report(),w.day,'도시대사');
 if(a==='predict'){
  seed=number('seed');rain=checked('rain');modelData=await call({task:'forecast',index:seed,rain});
  if($('forecast'))html('forecast',forecast());return
 }
 if(a==='supply'||a==='restock'){
  const m=modelData.model;if(w.stock[seed]!==m.stock)throw Error('재고가 바뀌었습니다. 다시 예측하세요.');
  const res=await send('supply',{index:seed,qty:a==='supply'?m.reorder:10,rev:w.rev});if(res){modelData=null;draw()}return
 }
 if(a==='pick'){await act('add',id);return go('city')}
 if(a==='login')return popup('멤버십 연결 동의','<p>이 기기의 June Pay 지갑에 가상 회원 번호를 연결합니다. 쿠폰 발급과 사용 이력을 공유합니다.</p>'+primary('consent','동의하고 연결'));
 if(a==='consent')return login();
 if(a==='logout'){localStorage.removeItem('cityAccess');access='';member=null;draw();return}
 if(a==='claim'||a==='draw')return send(a);
 if(a==='mission')return practice('start',{i:number('case')});
 if(a==='clue')return practice('clue',{clue:id});
 if(a==='answer')return practice('answer',{answer:lab.mission.choices[id]});
 if(a==='incidentReport'){
  const m=lab.mission,link=document.createElement('a');
  const text=['June City 가상 사고 보고서',w.day+' KST',m.title,'시작 '+time(m.start),'종료 '+time(m.done),'복구 '+m.seconds+'초','오답 '+m.wrong+'회',...m.evidence,'복구 방법 '+m.solution,'점수 '+m.score].join('\n');
  link.href=URL.createObjectURL(new Blob(['\uFEFF',text],{type:'text/plain'}));link.download='가상장애보고서_'+w.day+'.txt';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);return
 }
 if(a==='cluster'||a==='migrate')return practice(a,{step:id});
 if(a==='rag'||a==='llm')return consult(a==='llm')
}
