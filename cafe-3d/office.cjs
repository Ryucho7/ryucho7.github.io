// 공개 운영실의 동일한 앱과 장부를 재사용한다. 상점가 안에서는 중복 3D 지도만 제거한다.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=process.argv[2];
let html=fs.readFileSync(path.join(dir,'index.html'),'utf8').replaceAll('\r\n','\n');
function edit(pattern,value){
  const result=html.replace(pattern,value);
  assert.notEqual(result,html,String(pattern));
  html=result;
}
edit(/<script defer src="\.\.\/cafe-3d\/three\.js"><\/script><script defer src="city\.js"><\/script>/,'');
edit(/<div id="city">[\s\S]*?<div id="legend">/,'<div id="legend">');
edit('로컬 장부를 확인하고 있습니다.','본사 실습 장부를 불러오고 있어요.');
edit('aria-label="가상 상권"','aria-label="부산점 연결 상태"');
edit(/<a class="brand"[\s\S]*?<a id="learnGuide"/,'<a id="learnGuide"');
edit(/<a class="street".*?<\/a>/,'<a href="guide.html">전체 목차</a>');
edit(/ · <a href="guide.html">전체 학습 목차<\/a>/,'');
edit(/<a (id="learn(?:Guide|Interview)" |href="(?:guide.html|https:))/g,'<a target="_blank" rel="noopener noreferrer" $1');
edit('</head>',`<style>
/* 조작 중 탭이 사라지지 않도록 고정하고 결과표의 가로 폭을 확보한다. */
body{background:#fffaf0;overflow-wrap:anywhere}
header{background:transparent;color:var(--green)}
.bar{height:48px;gap:20px;justify-content:flex-end}
.bar a{font-size:15px;font-weight:650}
.bar a:hover,.notice a:hover{text-decoration:underline}
nav.wrap{background:#fffaf0;position:sticky;top:0;z-index:1;gap:4px;justify-content:space-between}
nav a{padding:13px 0 10px;min-width:48px;text-align:center}
nav a:focus-visible{outline-offset:-3px}
.headline{margin-top:18px}
.layout{display:block}
.map{border:0;background:transparent;border-radius:0}
#legend{padding:0 0 10px;gap:4px}
#intro{margin-bottom:12px}
.notice{margin:0 0 14px;font-size:14px}
.work,#evidence{padding:16px}
@media(max-width:390px){.wrap{width:94%}.work,#evidence{padding:12px}nav a{font-size:15px}}
</style></head>`);
// 보조 창의 탭 이동을 상점가 뒤로 가기 기록에 쌓지 않는다. 공개된 프로젝트명만 전달한다.
edit('</body>',`<script>
document.addEventListener('DOMContentLoaded',()=>{
  if(!document.querySelector('nav [aria-current]'))return;
  // 공개 주소 외에 로컬 상점가도 이 화면을 사용한다. 장부, 요청, URL은 창 간에 공유하지 않는다.
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.isComposing){
      e.preventDefault();parent.postMessage({type:'flow-office-close'},'*');
    }
  });
  function notifyStreet(){
    const project=document.querySelector('nav [aria-current]').hash.slice(1);
    parent.postMessage({type:'flow-office',project},'*');
  }
  document.querySelector('nav').addEventListener('click',e=>{
    const a=e.target.closest('a');
    if(!a||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    e.preventDefault();location.replace(a.hash);window.scrollTo(0,0);
  });
  window.addEventListener('hashchange',notifyStreet);
  notifyStreet();
});
</script></body>`);
fs.writeFileSync(path.join(dir,'office.html'),html);
// 독립 운영실에서도 같은 브라우저의 상점가 장부로 바로 들어간다. 공개 빌드에만 링크를 추가한다.
html=fs.readFileSync(path.join(dir,'index.html'),'utf8');
edit('<p class="hint notice">','$&<a href="../cafe-3d/?hq=live" target="_blank" rel="noopener noreferrer">카페·식당 실시간 매출과 재고 ↗</a> · ');
fs.writeFileSync(path.join(dir,'index.html'),html);
