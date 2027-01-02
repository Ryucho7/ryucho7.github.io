// 블로그 원문과 면접 은행을 연결한다. 게시본은 네트워크나 자바스크립트 없이도 읽을 수 있다.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const catalog=require('./blog-catalog.cjs');
const trials=require('../blog/replay.js');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8').replaceAll('\r','');
const {questions}=JSON.parse(read('29단계_통합_기술면접_질문과_답변.html').match(/id="bank">([\s\S]*?)<\/script>/)[1]);
const lines=read('blog/replay.js').split('\n');
const git='https://github.com/Ryucho7/';
const site=git+'ryucho7.github.io/blob/main/';
const order=git+'orderflow/blob/49d48051e3c4caad05e73690a660109115e0bafa/';
const test=order+'src/test/java/io/github/ryucho7/orderflow/OrderFlowTest.java#L';
const ticket=git+'ticketflow/blob/6c0be9847fa90a8d28909b45f38f0209a615c12d/';
const observe=git+'observeflow/blob/fe28f6bf2c5d71c5a7b83f11ca2068c9933c4649/src/';
const impl={
  ack:test+552,seats:ticket+'src/main/java/io/github/ryucho7/ticketflow/Reservations.java#L35',
  duplicates:order+'ledger/src/test/java/io/github/ryucho7/ledger/ApprovalConsumerTest.java#L44',
  outbox:order+'src/main/java/io/github/ryucho7/orderflow/adapter/scheduling/ApprovalPublisher.java',
  lease:test+818,prices:test+385,'api-versions':test+403,midnight:test+755,
  'index-plan':ticket+'ops/reliability/plan.py',compensation:site+'june-city/desk.js#L118',
  balance:git+'walletflow/blob/b229443cd7b5b993fca0fc741f59e266f3de76e0/src/wallet.py',
  health:observe+'main/java/flow/ObserveFlow.java',traces:observe+'lab/java/flow/ObserveLab.java',
  cdc:site+'june-city/desk.js#L121',load:ticket+'ops/load22/seats.js',
  waves:site+'june-city/desk.js#L121',latency:ticket+'ops/reliability/plan.py',
  bundles:git+'syncflow/blob/669e14abb042a8ee60904a7fc032e4c7739743cb/src/main/java/flow/SyncFlow.java',
  hold:test+831,libraries:order+'labs/fleetflow/release.py',evidence:order+'scripts/monitor.mjs'
};
function collect(original,source){
  const files=fs.readdirSync(path.join(__dirname,'기술글'));
  assert.equal(files.length,24);
  assert.equal(new Set(catalog.map(p=>p.slug)).size,32);
  return catalog.map(p=>{
    const {i,slug,q}=p;
    assert(trials[slug]&&questions[q-1]&&p.lab&&p.related.every(n=>catalog[n]&&n!==i),slug);
    const start=lines.findIndex(s=>s.startsWith('  '+slug+':[')||s.startsWith("  '"+slug+"':["));
    assert(start>0,slug);
    const replay=site+'blog/replay.js#L'+(start+1);
    const info={...p,replay,question:questions[q-1][2]};
    if(i<original.length){
      const old=original[i];
      assert.equal(old.slug,slug);
      return {...info,...old,original:source(old.file,old.ref)};
    }
    const matches=files.filter(f=>f.startsWith(String(i+1).padStart(2,'0')+'_')&&f.endsWith('.md'));
    assert.equal(matches.length,1,slug);
    const file='tools/기술글/'+matches[0],raw=read(file).trim();
    const [title,...body]=raw.split('\n');
    assert(title.startsWith('# ')&&body.filter(s=>s.startsWith('## ')).length>=3,slug);
    return {...info,file,title:title.slice(2),headline:title.slice(2),raw:body.join('\n').trim(),original:site+encodeURI(file)};
  });
}
// 막대마다 값과 단위를 직접 붙인다. 같은 지표와 조건 안에서만 기준을 공유한다.
const figures={
  pages:['교차 측정 10회 · 중앙값','행 단위','페이지 단위',['저장','ms',4.886,2.612],['조립 포함','ms',4.886,67.687]],
  migration:['합성 전표 5만 건 · 적재 중앙값','묶음 INSERT','COPY',['적재 시간','ms',158.502,103.245]],
  'index-plan':['합성 예약 30만 건 · 같은 100건 조회','기존','부분 인덱스',['시간 중앙값','ms',7.009,0.050],['버퍼 접근','회',3353,3]],
  load:['로컬 k6 · 1,000 VU · 두 회차 평균','기존','변경 후',['처리량','건/초',5425.4,5929.3],['p95','ms',58.74,49.51],['p99','ms',105.51,71.43],['HTTP 실패율','%',0,0]],
  latency:['가상 계산 · SQL 실행 시간만 절반으로 줄일 때','기존','변경 가정',['SQL','ms',300,150],['화면 전체','ms',4000,3850]],
  exports:['가상 계산 · 오류 로그 집계 전후','행마다 기록','유형별 집계',['최고 사용량','MiB',1100,624]],
  health:['가상 주문 10건 · 늦은 두 건도 상태 점검에는 드러나지 않는다','상태 점검','주문 접수',['기준 미달률','%',0,20]]
};
function plot(slug){
  if(!figures[slug])return '';
  const [caption,a,b,...pairs]=figures[slug];
  return `<figure class="chart"><figcaption>${caption}</figcaption>${pairs.map(([name,unit,x,y])=>
    `<div class="measure"><strong>${name}</strong>${[x,y].map((n,i)=>
      `<div><span>${i?b:a}</span><svg aria-hidden="true" width="100%" height="12"><rect width="${100*n/(Math.max(x,y)||1)}%" height="12" rx="2"/></svg><b>${n.toLocaleString('ko-KR',{minimumFractionDigits:n===0.05?3:0})}${unit}</b></div>`).join('')}</div>`
  ).join('')}</figure>`;
}
function features(posts,esc,arrow){
  const tags=[...new Set(posts.flatMap(p=>p.tags))].sort((a,b)=>a.localeCompare(b,'ko'));
  const categories=[...new Set(posts.map(p=>p.category))];
  const tagLinks=(p,base)=>p.tags.map(t=>`<a href="${base}?tag=${encodeURIComponent(t)}">#${esc(t)}</a>`).join('');
  function home(){
    return `<section class="intro"><h1>운영에서 배운 백엔드</h1>
<p>주문 한 건이 사라졌을 때 어디부터 확인할까? 현장의 질문을 코드와 실험으로 풀어 봤습니다.</p></section>
<section id="browse" hidden aria-label="글 찾기">
<div class="filters"><label class="search"><svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input type="search" aria-label="글 검색" placeholder="제목, 요약, 기술 검색" maxlength="120" autocomplete="off"></label>
<select aria-label="기술 태그"><option value="">모든 기술</option>${tags.map(t=>`<option>${esc(t)}</option>`).join('')}</select><button type="button" id="clear">초기화</button></div>
<div role="group" aria-label="분야" id="topics">${['',...categories].map(c=>`<button type="button" aria-pressed="${!c}" value="${c}">${c||'전체'}</button>`).join('')}</div></section>
<div class="counter"><div id="count" role="status">전체 ${posts.length}편</div><button id="recent" aria-pressed="false" hidden>새 글 24편만 보기</button></div>
<p id="empty" hidden>일치하는 글이 없습니다. 검색어를 줄이거나 필터를 초기화해 보세요.</p>
<ul class="entries">${[posts.at(-1),...posts.slice(0,-1)].map(p=>`<li data-new="${p.i>=8}" data-category="${p.category}" data-tags="${p.tags.join(',')}"><a class="story" href="./${p.slug}/"><span class="topic">${p.topic}</span><div><h2>${esc(p.headline)}</h2><p>${esc(p.summary)}</p></div>${arrow}</a><div class="tags">${tagLinks(p,'./')}</div></li>`).join('\n')}</ul>`;
  }
  function extra(p,body){
    const [prompt,left,right,run]=trials[p.slug];
    const code=impl[p.slug]||body.match(/href="(https:\/\/github.com\/Ryucho7\/[^"]+\.(?:java|sql|py|sh|mjs)(?:#[^"]+)?)"/)?.[1];
    const [label,route]=p.lab;
    // 두 독립 프로젝트는 Pages 배포 묶음 외부에 있다.
    const href=(/^(orderflow|ticketflow)\//.test(route)?'https://ryucho7.github.io/':'../../')+route;
    const cases=['이관','내보내기','지연','세트','이미지','복구','배포','조사'];
    const example=p.i>=23&&p.i<31?read('tools/blog-cases.cjs').split('\n').findIndex(line=>line.startsWith('  // '+cases[p.i-23] + ':'))+1:0;
    assert(p.i<23||p.i===31||example>0,p.slug);

    return `<section class="practice"><h2 id="practice">조건을 바꿔 보기</h2>
<div class="trial" data-trial="${p.slug}"><p>${prompt}</p><p class="note">본문을 바탕으로 한 모의 실습입니다. 실제 요청은 보내지 않습니다.</p>
<div role="group" aria-label="실험 조건" hidden><button type="button" aria-pressed="true">${left}</button><button type="button" aria-pressed="false">${right}</button></div>
<noscript>${left}</noscript><ol aria-live="polite" aria-atomic="true">${run(false).map(s=>`<li>${esc(s)}</li>`).join('')}</ol></div>
${plot(p.slug)}
<nav class="more" aria-label="연습과 코드"><a href="${href}"><small>관련 실습</small>${label}</a>
<a href="../../interview.html#q${p.q}"><small>면접 Q${p.q}</small>${esc(p.question)}</a>
<a href="${p.replay}"><small>GitHub</small>이 글의 모의 실습 코드</a>
${example?`<a href="${site}tools/blog-cases.cjs#L${example}"><small>검증 코드</small>Node.js로 가상 사례 재현하기</a>`:''}
${code?`<a href="${code}"><small>관련 소스</small>${code.split('/').pop().split('#')[0]}</a>`:''}</nav></section>
<section class="further"><h2 id="related">함께 읽기</h2><nav class="more" aria-label="관련 글">${p.related.map(n=>`<a href="../${posts[n].slug}/"><small>${posts[n].topic}</small>${esc(posts[n].headline)}</a>`).join('')}</nav><div class="tags">${tagLinks(p,'../')}</div></section>`;
  }
  return {home,extra};
}
module.exports={collect,features};
