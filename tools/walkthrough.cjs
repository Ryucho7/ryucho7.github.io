// 두 학습 과정의 해설과 행 번호를 동일한 형식으로 출력한다.
'use strict';
const path=require('node:path'),assert=require('node:assert/strict');
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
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
function walkthrough(n,parts,guide,back){
  const {term,definition,reason,steps}=guide;
  assert(term&&definition&&reason&&steps.length>=4,n+'단계 해설 확인 필요');
  if(!back)assert.deepEqual([...new Set(steps.map(s=>s.part))].sort(),[1,2]);
  const rows=steps.map(({title,part,fromLine,toLine,text},i)=>{
    const p=parts[part-1], lines=p.code.split('\n'), first=p.start||1;
    const id=`step-${i+1}`;
    assert(title&&text&&Number.isInteger(fromLine)&&Number.isInteger(toLine)&&
      first<=fromLine&&fromLine<=toLine&&toLine<first+lines.length, n+'단계 '+id);
    const chunk=lines.slice(fromLine-first,toLine-first+1);
    assert(chunk.join('').trim(), n+'단계 빈 코드 '+id);
    const label=p.label??(p.path?path.basename(p.path):'보충 예제 '+part);
    const range=fromLine===toLine?fromLine:`${fromLine}~${toLine}`;
    return `<li id="${id}">
<h3><span class="ordinal" aria-hidden="true">${i+1}.</span>${escape(title)}</h3>
<p>${escape(text)}</p>
<details open><summary>${escape(label)} · ${back?'발췌 ':''}${range}행</summary>
<div class="code"><pre aria-label="${escape(title)} 관련 코드">${sourceLines(chunk,fromLine)}</pre></div>
</details>${back?`<a class="source-link" href="#excerpt-${part}" aria-label="${escape(title)} 본문 예제 보기">본문에서 전체 예제 보기</a>`:''}</li>`;
  }).join('\n');
  return `<section id="flow" aria-labelledby="flow-title">
<h2 id="flow-title">왜 이렇게 구현했을까요?</h2>
<p>${escape(reason)}</p>
<dl class="term"><dt>${escape(term)}</dt><dd>${escape(definition)}</dd></dl>
<div class="flow-title"><h2>실행 순서 따라가기</h2><button id="toggleSteps" hidden type="button" aria-controls="steps">코드 모두 접기</button></div>
<ol id="steps">${rows}</ol>
<a class="to-source" href="#${back||'part1'}">${back?'기존 예제와 해설 이어 읽기':'두 코드의 전체 발췌문 보기'} ↓</a>
</section>`;
}

module.exports={sourceLines,walkthrough};
