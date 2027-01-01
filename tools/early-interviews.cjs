// 공개본에만 문항 목록을 붙인다. 원본의 코드, 실습 버튼, 인쇄와 학습 진도는 그대로 둔다.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const site=path.resolve(process.argv[2]);
const html=fs.readFileSync(path.join(site,'interview.html'),'utf8');
const {earlyPages,questions,levels,collections}=JSON.parse(html.match(/<script type="application\/json" id="bank">([\s\S]*?)<\/script>/)[1]);
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const ids=[...new Set(Object.values(earlyPages).flatMap(p=>p.ids))].sort((a,b)=>a-b);
assert.deepEqual(ids,collections['1-30']);
const style=`<style>
/* 기존 장별 스타일과 충돌하지 않도록 문항 영역에만 적용한다. */
.interview-links{max-width:100%;min-width:0;padding:24px 0;margin:16px auto;border-top:1px solid #c6d9d0;grid-column:1/-1}
.interview-links h2{font-size:21px;line-height:1.45;margin:0 0 12px;color:#163b34}
.interview-links a{display:grid;grid-template-columns:108px minmax(0,1fr);align-items:baseline;gap:4px 12px;box-sizing:border-box;min-height:48px;padding:12px 0;font-size:16px;line-height:1.6;font-weight:650;color:#08644d;word-break:keep-all;overflow-wrap:anywhere;text-decoration:underline;text-underline-offset:4px;border-bottom:1px solid #d3e2da}
.interview-links a:hover{color:#934217}.interview-links a:focus-visible{outline:3px solid #ba661c;outline-offset:3px}
.interview-links span{font-size:15px;color:#425e56}
@media(max-width:650px){.interview-links a{grid-template-columns:1fr}}
@media print{.interview-links a{break-inside:avoid}}
</style>`;
let count=0;
for(const [file,page] of Object.entries(earlyPages)){
  // TicketFlow는 자체 저장소의 가이드에서 연결하며 29단계는 연습실 자체다.
  if(file.startsWith('ticketflow/')||file==='interview.html')continue;
  assert(/^(order-study\/)?[a-z0-9-]+\.html$/.test(file));
  const order=file.startsWith('order-study/');
  const prefix=order?'../':'./';
  const target=path.join(site,file);
  let text=fs.readFileSync(target,'utf8');
  const links=[];
  for(const [level,list] of Object.entries(levels)){
    for(const id of page.ids.filter(i=>list.includes(i))){
      links.push(`<a href="${prefix}interview.html#q${id}"><span>Q${id} · ${level}</span>${escape(questions[id-1][2])}</a>`);
    }
  }
  assert(links.length && links.length===page.ids.length && links.length===new Set(page.ids).size,file);
  const section=`<div class="interview-links" id="interviews" role="region" aria-label="관련 기술 면접"><h2>기술 면접 연습</h2>\n${links.join('\n')}\n</div>\n`;
  // 본편에서는 후속 과정처럼 면접 문항을 읽은 다음 학습 완료를 표시한다.
  const marker=order?(text.includes('<div class="progress">')?'<div class="progress">':'<footer'):'</main>';
  assert(text.includes(marker)&&text.includes('</head>')&&!text.includes('id="interviews"'),file);
  text=text.replace('</head>',style+'</head>').replace(marker,()=>section+marker);
  if(order)text=text.replace('class="interview" href="../interview.html">면접 연습','class="interview" href="../interview.html#q'+page.ids[0]+'">면접 연습');
  fs.writeFileSync(target,text);
  count++;
}
assert.equal(count,40);
