// 31~105단계 학습서. 빌드 시 외부 저장소에 접속하지 않고 검토한 공개 발췌문만 쓴다.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8').replaceAll('\r\n','\n');
const {lessons,revisions}=JSON.parse(read('lessons/31~105단계_코드와_해설.json'));
const css=read('lessons/read.css'), js=read('lessons/read.js');
const dir=process.argv[2];
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const steps=Array.from({length:75},(_,i)=>31+i);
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
  assert.equal(interviews[n].filter(q=>bank.collections['31-105'].includes(q.i)).length,1);
  for(const {i} of interviews[n])assert(article.includes('href="./interview.html#q'+i+'"'));
  related[n]=[...article.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)]
    .filter(([,url])=>!url.startsWith('./lessons/')&&!url.startsWith('./interview.html#'))
    .map(([,url,name])=>{
      assert(/^(\.\/|https:\/\/github.com\/Ryucho7\/)/.test(url),url);
      return `<a href="${url.replace(/^\.\//,'../')}">${name}</a>`;
    }).join('');
}

// 원본 들여쓰기와 줄바꿈은 복사할 때도 유지하고, 긴 줄은 화면에서만 접는다.
function highlight(line){
  const tokens=/(#.*|\/\/.*|'[^']*'|"[^"]*"|\b(?:const|let|var|function|if|else|elif|return|for|in|of|new|def|try|except|raise|assert|with|class|public|static|void|private|async|await|from|import|and|or|not|None|True|False|true|false|null)\b)/g;
  return line.split(tokens).map((s,i)=>i%2
    ? `<span class="${/^(#|\/\/)/.test(s)?'comment':/^['"]/.test(s)?'literal':'keyword'}">${escape(s)}</span>` : escape(s)).join('');
}
function panel(p,i,extra){
  assert(p.code && p.explanation);
  const lines=p.code.split('\n'),start=p.start||1,end=start+lines.length-1;
  let caption='JavaScript · 보충 예제';
  if(!extra){
    assert(/^[0-9a-f]{40}$/.test(revisions[p.repo]) && /^[\w./-]+$/.test(p.path) && p.start>0);
    const url=`https://github.com/Ryucho7/${p.repo}/blob/${revisions[p.repo]}/${p.path}#L${start}-L${end}`;
    caption=`<a href="${url}" target="_blank" rel="noopener" aria-label="${p.path} ${start}~${end}행 원본 새 창에서 보기">${path.basename(p.path)} · ${start}–${end}행 ↗</a>`;
  }
  const code=lines.map((l,k)=>`<span class="line" data-number="${start+k}">${highlight(l)}</span>`).join('\n');
  return `<section class="part" id="code${i+1}">
    <div><h2>${i?'02':'01'} <span>${extra?(i?'결과 계산':'입력 준비'):p.path.includes('test_')?'테스트 읽기':i?'처리 흐름 따라가기':'코드 읽기'}</span></h2>
    <p>${escape(p.explanation)}</p></div>
    <div class="source"><div class="caption">${caption}<button type="button" class="copy">코드 복사</button></div><pre><code>${code}</code></pre></div>
  </section>`;
}
function render(n){
  const {parts,goal,question,right,wrong,why,result}=lessons[n];
  assert.equal(parts.length,2);
  assert(goal && question && right && wrong && why && right!==wrong);
  const options=steps.map(k=>`<option value="${k}"${k===n?' selected':''}>${k}단계 · ${titles[k]}</option>`).join('');
  const choice=[right,wrong];
  if(n%2===0)choice.reverse();
  const answers=choice.map(s=>`<button type="button" data-answer="${s===right}">${escape(s)}</button>`).join('');
  const back=`../study.html#s${n}`;
  const next=n<105?`<a href="${n+1}.html">다음 ${n+1}단계 →<strong>${titles[n+1]}</strong></a>`:'<a href="../study.html">전체 목차로 →<strong>남은 단계 확인하기</strong></a>';
  // 세 보충 예제는 이 문서에 직접 작성한 순수 계산만 실행한다. 프로젝트 소스는 항상 텍스트로 출력한다.
  const sample=result?parts.map(p=>p.code).join('\n'):'';
  assert(!/<\/script/i.test(sample));
  return `<!doctype html>
<html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${n}단계 · ${titles[n]} | 백엔드 학습</title>
<style>${css}</style></head>
<body data-step="${n}">
<header><nav><a href="${back}">← 전체 목차</a><select id="jump" aria-label="단계 이동">${options}</select></nav></header>
<main>
<div class="intro">
<div class="eyebrow">${n}단계 &nbsp; / &nbsp; ${group[n]}${result?' · 보충 예제':''}</div>
<h1>${titles[n]}</h1><p>${escape(goal)}</p>
${result?'<p class="note">프로젝트 구현에서 제외한 주제입니다. 이 예제는 브라우저에서만 실행되며 학습 진도에 포함되지 않습니다.</p><a href="#interviews">면접 질문 ↓</a>':`<div class="related"><a href="#question">예측 문제로 이동 ↓</a><a href="#practice">체험과 자료 ↓</a><a href="#interviews">면접 질문 ↓</a></div>`}
</div>
${parts.map((p,i)=>panel(p,i,result)).join('\n')}
${result?'<div class="sample"><button type="button" id="run">예제 실행</button><output id="output"></output></div>':''}
<section class="quiz" aria-labelledby="question">
<h2>03 <span>결과 예측하기</span></h2>
<h3 id="question">${escape(question)}</h3><div class="choices">${answers}</div>
<div role="status"><b id="feedback"></b> <span id="reason" hidden>${escape(why)}</span></div>
</section>
${result?'':`<section class="practice" id="practice"><h2>04 <span>체험에서 확인하기</span></h2><p>${practice[n]}</p><div class="related">${related[n]}</div></section>`}
<section class="interviews" id="interviews"><h2>${result?'04':'05'} <span>기술 면접 연습</span></h2>
${interviews[n].map(({i,level,question})=>`<a href="../interview.html#q${i}"><span>Q${i} · ${level}</span>${escape(question)}</a>`).join('')}
</section>
<div class="progress"><a href="${back}">목차에서 ${n}단계 보기</a>
${result?'':`<label><input type="checkbox" id="done"> ${n}단계 학습 완료</label>`}</div>
<p id="notice" role="status"></p>
<nav aria-label="앞뒤 단계"><a href="${n===31?'../direct.html':(n-1)+'.html'}">← 이전 ${n-1}단계<strong>${titles[n-1]||'배포 대기와 긴급 복구'}</strong></a>${next}</nav>
</main>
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
