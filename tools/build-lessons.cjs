// 15~105단계 학습서. 빌드 시 외부 저장소에 접속하지 않고 검토한 공개 발췌문만 쓴다.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const notes=require('./note-controls.cjs');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8').replaceAll('\r\n','\n');
const {lessons,revisions}=JSON.parse(read('lessons/31~105단계_코드와_해설.json'));
Object.assign(lessons,JSON.parse(read('lessons/15~30단계_코드와_해설.json')));
const guides=JSON.parse(read('lessons/15~105단계_구현_이유와_실행_순서.json'));
const labs=JSON.parse(read('lessons/15~105단계_상황별_실습.json'));
// 학습 목차의 책갈피 아이콘은 1단계와 같은 원본을 사용한다.
const icon=read('order-study/01_Spring_Boot_프로젝트_시작.html').match(/<svg aria-hidden="true" viewBox="0 0 30 34".*?<\/svg>/)[0];
const css=read('lessons/read.css'), js=notes.script;
const dir=process.argv[2];
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const steps=Array.from({length:91},(_,i)=>15+i);
assert.deepEqual(Object.keys(guides),steps.map(String));
assert.deepEqual(Object.keys(labs),steps.map(String));
assert.deepEqual(Object.keys(lessons),steps.map(String));

// 목차의 제목과 체험·가이드·면접 링크를 공유한다. 원래 번호와 구현 제외 여부가 다르면 게시를 막는다.
const index=read('백엔드_전체_학습목차.html');
// 질문 은행의 번호를 그대로 사용해 제목과 난이도를 한 곳에서 관리한다.
const bank=JSON.parse(read('29단계_통합_기술면접_질문과_답변.html').match(/<script type="application\/json" id="bank">([\s\S]*?)<\/script>/)[1]);
const interviews={};
for(const [level,ids] of Object.entries(bank.levels)){
  for(const i of ids){
    const stage=bank.stages[i];
    if(!stage)continue;
    (interviews[stage]??=[]).push({i,level,question:bank.questions[i-1][2]});
  }
}
// 15~30단계는 원래의 개별 실습과 새 학습 노트가 같은 문항을 공유한다.
for(const {label,ids} of Object.values(bank.earlyPages)){
  const n=Number(label.match(/^(\d+)단계$/)?.[1]);
  if(!(n>=15&&n<=30))continue;
  interviews[n]=Object.entries(bank.levels).flatMap(([level,nums])=>
    nums.filter(i=>ids.includes(i)).map(i=>({i,level,question:bank.questions[i-1][2]})));
}
const titles={}, related={}, group={}, practice={};
for(const n of steps){
  const article=index.match(new RegExp(`<article id="s${n}".*?</article>`))?.[0];
  assert(article?.includes(`href="./lessons/${n}.html"`),String(n));
  assert.equal(article.includes('class="skip"'),[96,97,99].includes(n));
  assert.equal(Boolean(lessons[n].result),[96,97,99].includes(n));
  titles[n]=article.match(/<h3>([^<]+)/)[1].trim();
  group[n]=index.slice(0,index.indexOf(article)).split('<section data-section=').at(-1).match(/<\/span>([^<]+)<\/h2>/)[1];
  assert(!group[n].includes('<'));
  practice[n]=article.match(/<p>([^<]+)<\/p>/)?.[1];
  assert(lessons[n].result||practice[n]);
  if(n>=31)assert.equal(interviews[n].filter(q=>bank.collections['31-105'].includes(q.i)).length,1);
  if(n>=31)for(const {i} of interviews[n])assert(article.includes('href="./interview.html#q'+i+'"'));
  related[n]=[...article.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)]
    .filter(([,url])=>!url.startsWith('./lessons/')&&!url.startsWith('./interview.html#'))
    .map(([,url,name])=>{
      assert(/^(\.\/|https:\/\/github.com\/Ryucho7\/)/.test(url)||url==='https://ryucho7.github.io/ticketflow/guide.html#s'+n,url);
      return `<a href="${url.replace(/^\.\//,'../')}">${name}</a>`;
    }).join('');
}

// 원본 들여쓰기와 줄바꿈은 복사할 때도 유지하고, 긴 줄은 화면에서만 접는다.
function highlight(line){
  const tokens=/(#.*|\/\/.*|'[^']*'|"[^"]*"|\b(?:const|let|var|function|if|else|elif|return|for|in|of|new|def|try|except|raise|assert|with|class|public|static|void|private|async|await|from|import|and|or|not|None|True|False|true|false|null)\b)/g;
  return line.split(tokens).map((s,i)=>i%2
    ? `<span class="${/^(#|\/\/)/.test(s)?'comment':/^['"]/.test(s)?'literal':'keyword'}">${escape(s)}</span>` : escape(s)).join('');
}
// 실행 순서와 파일에 적힌 순서가 다른 장도 있다. 원고가 지정한 순서로
// 발췌 안의 실제 행을 가져와 표시하고, 줄이 범위를 벗어나면 게시를 멈춘다.
function sourceLines(lines, start){
  return lines.map((l,k)=>`<span class="line" data-number="${start+k}">${highlight(l)}</span>`).join('\n');
}
function walkthrough(n,parts){
  const {term,definition,reason,steps}=guides[n];
  assert(term&&definition&&reason&&steps.length>=4,n+'단계 해설 확인 필요');
  assert.deepEqual([...new Set(steps.map(s=>s.part))].sort(),[1,2]);
  const rows=steps.map(({title,part,fromLine,toLine,text},i)=>{
    const p=parts[part-1], lines=p.code.split('\n'), first=p.start||1;
    const id=`step-${i+1}`;
    assert(title&&text&&Number.isInteger(fromLine)&&Number.isInteger(toLine)&&
      first<=fromLine&&fromLine<=toLine&&toLine<first+lines.length, n+'단계 '+id);
    const chunk=lines.slice(fromLine-first,toLine-first+1);
    assert(chunk.join('').trim(), n+'단계 빈 코드 '+id);
    const label=p.path?path.basename(p.path):'보충 예제 '+part;
    const range=fromLine===toLine?fromLine:`${fromLine}~${toLine}`;
    return `<li id="${id}">
<h3><span class="ordinal" aria-hidden="true">${i+1}.</span>${escape(title)}</h3>
<p>${escape(text)}</p>
<details open><summary>${escape(label)} · ${range}행</summary>
<div class="code"><pre aria-label="${escape(title)} 관련 코드">${sourceLines(chunk,fromLine)}</pre></div>
</details></li>`;
  }).join('\n');
  return `<section id="flow" aria-labelledby="flow-title">
<h2 id="flow-title">왜 이렇게 구현했을까요?</h2>
<p>${escape(reason)}</p>
<dl class="term"><dt>${escape(term)}</dt><dd>${escape(definition)}</dd></dl>
<div class="flow-title"><h2>실행 순서 따라가기</h2><button id="toggleSteps" hidden type="button" aria-controls="steps">코드 모두 접기</button></div>
<ol id="steps">${rows}</ol>
<a class="to-source" href="#part1">두 코드의 전체 발췌문 보기 ↓</a>
</section>`;
}

function panel(p,i,extra,heading){
  assert(p.code && p.explanation);
  const lines=p.code.split('\n'),start=p.start||1,end=start+lines.length-1;
  let caption='JavaScript · 보충 예제';
  if(!extra){
    const revision=p.rev||revisions[p.repo];
    assert(/^[0-9a-f]{40}$/.test(revision) && /^[\w가-힣./-]+$/.test(p.path) && p.start>0);
    const url=`https://github.com/Ryucho7/${p.repo}/blob/${revision}/${p.path.split('/').map(encodeURIComponent).join('/')}#L${start}-L${end}`;
    caption=`<a href="${url}" target="_blank" rel="noopener" aria-label="${p.path} ${start}~${end}행 원본 새 창에서 보기">${path.basename(p.path)} · ${start}–${end}행 ↗</a>`;
  }
  const code=sourceLines(lines,start);
  return `<div class="explain" id="code${i+1}"><h3><span class="ordinal">${i+1}.</span>${escape(heading)}</h3>
    <p>${escape(p.explanation)}</p>
    <div class="code"><header>${caption}<button type="button" class="copy">코드 복사</button></header><pre><code>${code}</code></pre></div>
  </div>`;
}
// 같은 장의 두 상황과 인쇄용 해설을 정적 HTML에 모두 담는다.
function render(n){
  const {parts,goal,question,right,wrong,why,result}=lessons[n];
  const {title,cases,action,check,headings}=labs[n];
  assert(parts.length===2&&headings.length===2&&cases.length===2&&title&&action&&check);
  assert(goal && question && right && wrong && why && right!==wrong);
  const chapters=steps.filter(k=>group[k]===group[n]).map(k=>
    `<a href="${k}.html"${k===n?' aria-current="page"':''}><span>${k}</span>${titles[k]}</a>`).join('');
  const choice=n%2?[right,wrong]:[wrong,right];
  const answers=choice.map(s=>`<button type="button" data-answer="${s===right}">${escape(s)}</button>`).join('');
  const next=n<105?`<a class="primary" href="${n+1}.html">${n+1}단계 ${titles[n+1]}　→</a>`:'<a class="primary" href="../study.html">전체 진도 확인하기 →</a>';
  const sample=result?parts.map(p=>p.code).join('\n'):'';
  assert(!/<\/script/i.test(sample));
  const buttons=cases.map(({flow},k)=>`<button type="button" aria-pressed="${!k}">${escape(flow[0])}</button>`).join('');
  const results=cases.map(({flow,text})=>{
    assert(flow.length===3&&text);
    return `<div class="result"><div class="flow">${flow.slice(0,2).map(escape).join('<i>→</i>')}</div><p>${escape(text)}</p><strong>${escape(flow[2])}</strong></div>`;
  }).join('');
  const review=bank.questions[(interviews[n].find(q=>q.i>=181)?.i||interviews[n][0].i)-1];
  return `<!doctype html>
<html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${n}단계 · ${titles[n]} | 백엔드 학습</title>
<link rel="stylesheet" href="../order-study/study.css">
<script defer src="../order-study/practice.js"></script>
<style>${css}</style></head>
<body data-step="${n}">
<aside id="nav"><div class="brand">${icon}학습 노트<button class="menu" aria-label="목차 닫기">닫기</button></div>
<nav aria-label="학습 순서"><a href="../study.html"><span>☰</span>전체 목차 · 1~105단계</a>
${notes.picker(n)}
<div class="label navlabel">${group[n]}</div>${chapters}</nav>
<div class="toc"><div class="label">이 페이지에서</div>
<a href="#part0">실습 미리보기</a><a href="#flow">구현 이유와 실행 순서</a><a href="#part1">소스 따라가기</a>
<a href="#practice">직접 따라 하기</a><a href="#question">복습 문제</a><a href="#interviews">기술 면접 연습</a></div></aside>
<main><article>
<div class="toolbar"><button class="menu" aria-controls="nav" aria-expanded="false">☰ 목차</button>
<div class="crumb"><a href="../study.html#s${n}">백엔드 학습 노트</a>　/　${n}단계</div>
<div class="right"><a class="interview" href="#interviews">면접 연습</a><a href="../study.html" class="mobile">전체 과정</a><button class="print">인쇄 · PDF</button></div></div>
<header class="intro"><div class="chapter">${group[n]}　·　${n} / 105${result?' · 보충 예제':''}</div>
<h1>${titles[n]}</h1><p>${escape(goal)}</p></header>
${result?'<p class="evidence">이 장은 프로젝트 구현과 진도에서 제외한 보충 예제입니다. 예제 코드는 이 브라우저 안에서만 실행합니다.</p>':''}
<div class="compare"><div><b>먼저 살펴볼 것</b><p>${practice[n]||escape(headings[0])}</p></div>
<div><b>소스 따라가기</b><p><a href="#flow">구현 이유와 실행 순서</a><br><a href="#code1">1. ${escape(headings[0])}</a><br><a href="#code2">2. ${escape(headings[1])}</a></p></div></div>
<section id="part0"><div class="lab"><header><h2>${escape(title)}</h2>
<p class="hint">상황을 골라 처리 순서와 결과를 비교하세요. 실제 서버에는 요청을 보내지 않습니다.</p></header>
<div class="choices" role="group" aria-label="상황 선택">${buttons}</div><div aria-live="polite">${results}</div></div></section>
${walkthrough(n,parts)}
<section id="part1"><h2>소스 따라가기</h2>
${parts.map((p,i)=>panel(p,i,result,headings[i])).join('\n')}</section>
<section id="practice"><h2>직접 따라 하기</h2><p>${escape(action)}</p>
${result?'<div class="sample"><button type="button" id="run">예제 실행</button><output id="output"></output></div>':''}
<details><summary>결과 확인하기</summary><div>${escape(check)}</div></details>
<div class="study-links">${related[n]}</div></section>
<section class="quiz" aria-labelledby="question"><h2 id="question">복습 문제</h2>
<h3>${escape(question)}</h3><div class="answers">${answers}</div>
<div role="status"><b id="feedback"></b> <span id="reason" hidden>${escape(why)}</span></div>
<p class="solution">${escape(right)} · ${escape(why)}</p>
<h2>내 말로 설명해 보기</h2>
<details><summary>${escape(review[2])}</summary><div><p>${escape(review[3])}</p><ol><li>${escape(review[4])}</li><li>${escape(review[5])}</li></ol></div></details>
<details><summary>${escape(review[6])}</summary><div>${escape(review[7])}</div></details></section>
<section class="interviews" id="interviews"><h2>기술 면접 연습</h2>
${interviews[n].map(({i,level,question})=>`<a href="../interview.html#q${i}"><span>Q${i} · ${level}</span>${escape(question)}</a>`).join('')}
</section>
${notes.progress(n,result)}
<footer><a href="${n===15?'../order-study/14.html':(n-1)+'.html'}">← ${n-1}단계</a>${next}</footer>
</article></main>
<script>${js}
${result?`// 보충 예제의 입력과 결과를 같은 코드로 계산한다.
document.querySelector('#run').onclick=()=>{
${sample}
document.querySelector('#output').textContent='결과  '+JSON.stringify(result);
};`:''}</script>
</body></html>\n`;
}
fs.mkdirSync(dir,{recursive:true});
for(const n of steps)fs.writeFileSync(path.join(dir,n+'.html'),render(n));
