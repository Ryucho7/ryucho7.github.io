// 기존 발행 커밋과 사이트의 새 원문을 합쳐 정적 본문을 만든다. 본문 읽기에는 JS가 필요 없다.
// 실행 예: node tools/blog.cjs ../JUNE_PROJECT (Node 24, marked 17.0.5)
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const {marked} = require('marked');
const repo = process.argv[2];
if (!repo) throw Error('OrderFlow 저장소 경로가 필요합니다.');
// 기존 글은 발행 당시의 코드 링크를 유지한다. 새 글은 추가한 커밋에서 직접 읽는다.
const revision = '65844a7dfb9fa8565123f4b19b6149dc0b9a44c1';
const firstEdition = '0cd6ed4351af3e4393c31118ae73894f10cc1c42';
const root = path.resolve(__dirname, '..');
const git = (...args) => execFileSync('git', ['-C', repo, '-c', 'core.quotepath=false', ...args], {encoding:'utf8'});
const paths = new Set(git('ls-tree','-r','--name-only',revision).trim().split('\n'));
const folder = 'docs/운영에서_배운_백엔드/';
const source = (p,ref) => 'https://github.com/Ryucho7/orderflow/blob/'+ref+'/'+p.split('/').map(encodeURIComponent).join('/');
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const links = [
  ['approval','결제와 주문','결제는 승인됐는데, 매장에는 왜 주문이 없을까?', '권한이 만료된 브라우저는 계속 거절하면서, 이미 승인된 주문 한 건만 복구했다.'],
  ['settings','DB 이관','운영 DB 209개의 설정을 바꿀 때','1번 단말의 프린터를 2번 단말이 쓰지 않도록 기존 설정의 주인을 먼저 정했다.'],
  ['pages','성능 측정','저장 시간을 76% 줄였다. 페이지를 만드는 시간까지 합치면?', '6,321행을 98페이지로 묶었다. 다시 측정한 실험에서 결과가 뒤집힌 이유를 살펴본다.'],
  ['receipts','매출 대사','매출 전표 5,254건 중 한 건을 끝까지 보내지 않은 이유','결제 금액이 맞는 전표도 외부 전송을 보류해야 하는 경우가 있다.'],
  ['deployment','Docker와 AWS','서버 13대에 배포하다 한 대가 멈췄다. Docker로 옮기면 무엇이 달라질까?', '기존 서버의 원복과 재개, AWS의 후보 전환, Nginx에서 진행 중인 요청을 비교했다.'],
  ['redis','Redis 장애','Redis가 PONG을 보내는데도 주문에 실패할 수 있을까?', '읽기는 되지만 쓰기가 거절되는 Redis에서 같은 주문을 두 번 요청했다.'],
  ['migration','데이터 이전','매장 DB를 옮긴 직후 응답이 끊겼다. 같은 복사를 다시 실행해도 될까?', '포인트 1점 차이부터 불확실한 커밋, 전표 5만 건의 적재 비용까지 확인했다.'],
  ['actions','GitHub Actions','5시간을 기다린 배포가 28초 만에 끝났다','블로그 배포는 취소됐는데 글은 전부 공개됐다. 실행 기록을 따라가며 재시도와 복구를 멈출 조건을 실험했다.',revision]
];
const original = links.map(([slug,topic,headline,summary,ref=firstEdition],i)=>{
  const prefix = i ? folder+['','02','03','04','05','07','08','09'][i]+'_' : 'docs/결제는_승인';
  const matches = [...paths].filter(p=>p.startsWith(prefix)&&p.endsWith('.md'));
  if (matches.length!==1) throw Error(prefix);
  const file = matches[0], raw = git('show',ref+':'+file).replaceAll('\r','').trim();
  const [first,...rest]=raw.split('\n');
  return {slug,topic,headline,summary,file,ref,title:first.slice(2),raw:rest.join('\n').trim(),i};
});
const reader=require('./blog-reader.cjs');
const posts=reader.collect(original,source);
const brand="<svg width=\"36\" height=\"36\" viewBox=\"0 0 40 40\" aria-hidden=\"true\"><path fill=\"#f7ac50\" stroke=\"#193c36\" stroke-width=\"2.6\" stroke-linejoin=\"round\" d=\"M3 18 4 4l10 6q6-2 12 0L36 4l1 14q4 18-17 18T3 18Z\"/><path d=\"M12 20v2m16-2v2m-12 5q3 2 4-1 1 3 4 1\" fill=\"none\" stroke=\"#193c36\" stroke-linecap=\"round\" stroke-width=\"2.6\"/></svg>";
const arrow='<svg class="arrow" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>';
// 원문에 있는 세 가지 도표를 모바일에서도 위에서 아래로 읽히는 순서도로 표시한다.
const flows={
  approval:['주문 권한이 만료된 뒤의 승인 처리',[
    ['브라우저 → 서버','유효한 권한으로 결제를 준비하고 원주문과 참조 번호를 저장한다.'],
    ['7초 뒤','접근 권한이 만료된다.'],
    ['12초 뒤','결제사는 승인을 확정한다. 브라우저의 승인 요청은 401로 끝나고 주문 승인과 POS 접수는 0건이다.'],
    ['서버 → 결제사','참조 번호로 승인 내역을 조회하고 거래 번호, 매장, 주문, 금액을 대조한다.'],
    ['서버 → 주문 DB','최초 승인과 전송 작업을 함께 저장한다. 같은 승인 재통지는 추가 등록 없이 종료한다.'],
    ['워커 → POS','주문을 전달하고 접수 응답을 확인한다.']]],
  deployment:['기본 앱 교체와 복구 순서',[
    ['전환 전','기본 앱과 배포본을 확인하고 새 JAR로 후보를 기동한다.'],
    ['후보 검증','업무 조회 결과와 실행 파일 해시를 확인한다.'],
    ['Nginx 전환','공개 체험 요청을 후보로 넘긴 뒤 기본 앱을 교체한다.'],
    ['교체 성공','검증된 새 기본 앱으로 요청을 돌린다.'],
    ['교체 실패','직전 JAR과 설정으로 복구하고 검증된 기본 앱으로 요청을 돌린다.'],
    ['복귀 확인','후보 앱을 종료한다.']]],
  migration:['세 DB의 역할과 전환 조건',[
    ['원본 DB','매출·상세·회원 권리의 전환 직전 자료를 확정한다.'],
    ['대상 DB','복사한 값을 검증하고 완료 기록을 같은 트랜잭션에 저장한다.'],
    ['일치할 때','경로 DB에서 세대 번호를 7에서 8로 바꾼다.'],
    ['미확정일 때','전환을 보류하고 완료 기록과 대상 값을 다시 읽는다.']]]
};
function diagram(slug){
  const [caption,rows]=flows[slug];
  return '<figure><figcaption>'+caption+'</figcaption><dl>'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl></figure>';
}
// 상대 문서 경로를 공개 글 또는 원본 커밋으로 해석하고 누락이 있으면 생성을 멈춘다.
function resolve(post,href) {
  // 30단계 공개 실습은 Pages와 비상 배포본에서 모두 같은 사이트 안으로 연결한다.
  if(href==='https://ryucho7.github.io/direct.html') return '../../direct.html';
  if(href==='https://www.githubstatus.com/incidents/7tc25rmr251l'||
     href==='https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#concurrency') return href;
  if(href.startsWith('#')||href.startsWith('https://github.com/')) return href;
  const [rel,anchor]=href.split('#');
  const dest=path.posix.join(path.posix.dirname(post.file),decodeURIComponent(rel));
  if(!paths.has(dest)) throw Error(dest);
  const other=posts.find(p=>p.file===dest);
  const url=other?'../'+other.slug+'/':dest===folder+'운영에서_배운_백엔드_목차.md'?'../':source(dest,post.ref);
  return url+(anchor?'#'+anchor:'');
}
function page(post,inner){
  const base=post?'../':'./';
  const route=post?post.slug+'/':'';
  const title=post?post.title+' · Ryucho7':'운영에서 배운 백엔드 · Ryucho7 기술 블로그';
  const desc=post?post.summary:'결제와 주문, 데이터베이스, 배포 장애에서 배운 내용을 다룬 기술 기록과 모의 실습 32편입니다.';
  const html=`<!doctype html>
<!-- tools/blog.cjs가 생성한 공개 문서. 기존 원문은 OrderFlow, 추가 원문은 tools/기술글에서 관리한다. -->
<html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self' data:; img-src 'self' data:; base-uri 'none'; form-action 'none'">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="icon" href="${base}../together/cat.svg">
<link rel="canonical" href="https://ryucho7.github.io/blog/${route}">
<link rel="stylesheet" href="${base}../font.css"><link rel="stylesheet" href="${base}read.css">
<script defer src="${base}${post?'replay':'browse'}.js"></script>
</head><body id="top">
<a class="skip" href="#main">본문으로 건너뛰기</a>
<header><div class="wrap"><a class="brand" href="${base}../">${brand}Ryucho7</a><nav aria-label="사이트"><a href="${base}../">포트폴리오</a><a href="${base}" ${post?'':'aria-current="page"'}>기술 블로그</a></nav></div></header>
<main id="main" class="wrap">${inner}</main>
<footer class="wrap"><a href="${base}../#build">개발 이야기</a><a href="#top">맨 위로</a></footer>
</body></html>\n`;
  const dir=path.join(root,'blog',route);
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'index.html'),html);
}
const {home,extra}=reader.features(posts,esc,arrow);
page(null,home());
for(const p of posts){
  const headings=[];
  const raw=p.raw.replace(/\n\[시리즈 목차\]\([^)]+\)$/,'').replace('<a id="run"></a>','');
  const body=marked.parse(raw).replace(/<h2>(.*?)<\/h2>/g,(_,label)=>{
    const id=label.includes('직접 재현하기')?'run':'part-'+(headings.length+1);
    headings.push(`<a href="#${id}">${label.replace(/^\d+\.\s*/,'')}</a>`);
    return `<h2 id="${id}">${label}</h2>`;
  }).replace(/href="([^"]*)"/g,(_,href)=>'href="'+resolve(p,href)+'"')
    .replace(/<pre><code class="language-mermaid">[\s\S]*?<\/code><\/pre>/g,()=>diagram(p.slug))
    .replaceAll('<table>','<div class="scroll" tabindex="0" role="region" aria-label="비교 표"><table>').replaceAll('</table>','</table></div>')
    .replaceAll('<pre>','<pre tabindex="0">');
  headings.push('<a href="#practice">조건을 바꿔 보기</a>','<a href="#related">함께 읽기</a>');
  const next=posts[p.i+1], prev=posts[p.i-1];
  if(/language-mermaid|<script|^## /m.test(body)) throw Error(p.slug);
  const jump=(t,label)=>t?`<a href="../${t.slug}/"><small>${label}</small>${esc(t.headline)}</a>`:'<a href="../">전체 글 보기</a>';
  page(p,`<article><div class="headline"><a href="../">전체 글</a><span>${p.topic}</span>${p.i>=23&&p.i<31?'<span>가상 사례</span>':''}<h1>${esc(p.title)}</h1><a class="try" href="#practice">모의 실습으로 이동</a></div>
<details class="onpage"><summary>이 글의 목차</summary><nav aria-label="본문 바로가기">${headings.join('')}<a href="${p.original}">GitHub 원문 보기</a></nav></details><div class="columns"><aside><nav aria-label="이 글의 목차"><strong>이 글의 목차</strong>${headings.join('')}<a class="source" href="${p.original}">GitHub 원문 보기</a></nav></aside>
<div class="prose">${body}${extra(p,body)}</div></div>
<nav class="jump" aria-label="글 이동">${jump(prev,'이전 글')}${jump(next,'다음 글')}</nav></article>`);
}
