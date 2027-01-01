// 기존 OrderFlow 문서와 후속 학습서에서 같은 순서와 완료 표시를 사용한다.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const index=read('백엔드_전체_학습목차.html');
const chapters=[...index.matchAll(/<article id="s(\d+)"[^>]*>.*?<h3>([^<]+)/g)].map(([,num,title])=>({n:Number(num),title:title.trim()}));
assert.deepEqual(chapters.map(c=>c.n),Array.from({length:105},(_,i)=>i+1));
function picker(current){
  const options=chapters.map(({n,title})=>`<option value="${n}"${n===current?' selected':''}>${n}단계 · ${title}</option>`);
  return `<label class="label" for="jump">다른 단계로 이동</label><select id="jump">${options.join('')}</select>`;
}
function progress(n,extra=false){
  return `<div class="progress"><a href="../study.html#s${n}">목차에서 ${n}단계 보기</a>
${extra?'':`<label><input type="checkbox" id="done"> ${n}단계 학습 완료</label>`}</div>
<p id="notice" role="status"></p>`;
}
const flowJump='<a class="flow-jump" href="#flow">구현 이유와 실행 순서 ↓</a>';
module.exports={picker,progress,flowJump,script:read('lessons/read.js'),style:read('lessons/controls.css')+read('lessons/flow.css')};
