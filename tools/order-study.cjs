// OrderFlow 14-5까지의 공개 원본을 보존하고 게시본에서만 로컬 경로를 바꾼다.
// 새 자료는 아래 목록에 명시해야 하며 저장소나 개인 파일을 통째로 복사하지 않는다.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const notes=require('./note-controls.cjs');
const revision='a213c9dd62cb39b2047d7dcdf15fff358899122d';
const source='https://github.com/Ryucho7/orderflow/blob/'+revision+'/';
const names={
  "01_Spring_Boot_프로젝트_시작.html": "01.html",
  "02_주문_생성과_모의_승인.html": "02.html",
  "03_상품별_매출_조회.html": "03.html",
  "04_상품과_주문에_DDD_적용.html": "04.html",
  "05_여러_상품을_한_번에_주문하기.html": "05.html",
  "06_클린_코드와_클린_아키텍처.html": "06.html",
  "07_시큐어_코딩과_Spring_Security.html": "07.html",
  "08_JWT_인증과_권한_관리.html": "08.html",
  "09_SaaS_멀티테넌트_구조.html": "09.html",
  "10_MSA_서비스_분리.html": "10.html",
  "11_Kafka_이벤트_처리.html": "11.html",
  "12-2_GitHub_Actions와_Spring_Boot_AWS_자동_배포.html": "12-2.html",
  "12-3_실제_API_연결.html": "12-3.html",
  "12-4_방문자_분리와_자동_삭제.html": "12-4.html",
  "12_APM과_서비스_모니터링.html": "12.html",
  "13-1_무중단_전환과_복구.html": "13-1.html",
  "13-2_정산_조회_부하_테스트와_성능_개선.html": "13-2.html",
  "13-3_AWS_비용_분석과_조회_최적화.html": "13-3.html",
  "13-4_장애와_복구_이메일_알림.html": "13-4.html",
  "13-5_전체_아키텍처와_면접_연습.html": "13-5.html",
  "13_AWS_모니터링과_장애_대응.html": "13-aws.html",
  "13_부하_테스트와_성능_개선.html": "13.html",
  "14-1_주문과_정산_연결.html": "14-1.html",
  "14-2_일별·월별_자동_정산.html": "14-2.html",
  "14-3_취소·부분_환불과_수수료.html": "14-3.html",
  "14-4_마감과_차액_재정산.html": "14-4.html",
  "14-5_매출·정산_대시보드.html": "14-5.html",
  "14_Maven에서_Gradle로_전환.html": "14.html",
  "AWS_인프라_구축과_배포_실습.html": "aws.html",
  "실습.js": "practice.js",
  "학습.css": "study.css",
  "학습_시작.html": "index.html"
};
const root=path.resolve(__dirname,'../order-study'), out=path.resolve(process.argv[2]);
if(!fs.lstatSync(root).isDirectory())throw Error('학습 원본 디렉터리 확인 필요');
fs.mkdirSync(out);
function link(url){
  if(/^(#|https?:)/.test(url))return url;
  const [name,anchor]=url.split('#');
  const suffix=anchor?'#'+anchor:'';
  if(Object.hasOwn(names,name))return names[name]+suffix;
  if(name.startsWith('../../'))return source+name.slice(6)+suffix;
  if(name==='매출조회_측정결과.json')return source+'docs/주문으로_배우는_백엔드/'+name;
  if(name==='../OrderFlow_면접_질문과_답변.html')return '../interview.html';
  throw Error('확인하지 않은 학습 링크 '+url);
}
// 초반 학습서에는 한 파일의 여러 버전과 실습용 의사 코드가 섞여 있다.
// 게시 원문의 코드 블록을 그대로 사용하고, 줄 번호는 각 발췌 안에서만 센다.
const {walkthrough}=require('./walkthrough.cjs');
const guides=require('../lessons/1~14단계_구현_이유와_실행_순서.json');
const assert=require('node:assert/strict');
const pages=Object.values(names).filter(s=>s.endsWith('.html')&&s!=='index.html');
assert.deepEqual(Object.keys(guides).sort(),pages.map(s=>s.slice(0,-5)).sort());
function plain(html){
  const entities={lt:'<',gt:'>',quot:'"',amp:'&','#x27':"'"};
  return html.replace(/<[^>]+>/g,'').replace(/&(lt|gt|quot|amp|#x27);/g,(_,name)=>entities[name]);
}
function addGuide(body,slug){
  const key=slug.slice(0,-5),parts=[];
  const block=/<div class="code"><header>(.*?)<button[^>]*class="copy"[^>]*>.*?<\/button><\/header><pre[^>]*><code>(.*?)<\/code><\/pre>/gs;
  body=body.replace(block,(all,heading,code)=>{
    // 원본 링크의 절대 행 번호와 발췌문의 상대 행 번호를 섞지 않는다.
    const caption=plain(heading).trim();
    const label=caption.match(/([^ ·]+) \d+[–-]\d+행$/)?.[1]??caption.split(' · ')[0];
    parts.push({code:plain(code).replaceAll('\r\n','\n'),label});
    return all.replace('<div class="code">',`<div class="code" id="excerpt-${parts.length}">`);
  });
  assert.equal(parts.length,body.match(/<div class="code"/g).length,slug);
  // 단일 섹션으로 작성된 실습은 첫 소제목을 진입점으로 삼아 기존 링크를 보존한다.
  const back=key==='aws'?'source':key==='12-2'?'change':/^\d\d$/.test(key)?'part1':'examples';
  const marker=back==='examples'?'<h2>':`<section id="${back}"`;
  const jump='<a href="#flow">구현 이유와 실행 순서</a>';
  assert(body.includes(marker),slug);
  if(back==='examples'){
    body=body.replace('</nav></aside>',`<a href="../study.html"><span>☰</span>전체 1~105단계</a></nav><div class="toc"><div class="label">이 페이지에서</div>${jump}<a href="#examples">소스 따라가기</a></div></aside>`);
  }else{
    body=body.replace(`<a href="#${back}">`,match=>jump+match);
  }
  return body.replace('</div></aside>','<a href="#interviews">기술 면접 연습</a></div></aside>')
    .replace('</header>','</header>'+notes.flowJump)
    .replace(marker,()=>walkthrough(key,parts,guides[key],back)+(back==='examples'?'<h2 id="examples">':marker))
    .replace('</body>',()=>`<script>${notes.script}</script></body>`);
}

for(const [name,slug] of Object.entries(names)){
  const file=path.join(root,name);
  if(!fs.lstatSync(file).isFile())throw Error('학습 원본 확인 필요 '+name);
  let body=fs.readFileSync(file,'utf8');
  if(!body.trim())throw Error('빈 원본 '+name);
  if(slug.endsWith('.html')){
    body=body.replace(/\b(href|src)="([^"]+)"/g,(_,attr,url)=>attr+'="'+link(url)+'"')
      .replace('<div class="right">','<div class="right"><a class="interview" href="../interview.html">면접 연습</a>')
      .replace('현재 로컬 소스로','학습 자료 버전의 GitHub 소스로')
      .replace('실제 소스 파일 링크까지 사용하려면 저장소를 같은 폴더 구조로 복제해 주세요.','GitHub 소스 링크는 인터넷에 연결해 열어 주세요.');
    if(!body.includes('class="interview"'))throw Error('상단 메뉴 확인 필요 '+name);
    // 첫 과정의 기존 세부 실습을 유지하고 예매 과정으로 이어지는 출구를 둔다.
    if(slug==='14.html'||slug==='14-5.html'){
      body=body.replace('<a class="primary" href="index.html">학습 목차로 돌아가기　→</a>', '<a href="index.html">학습 목차</a>')
        .replace('</footer>','<a class="primary" href="../lessons/15.html">15단계 예매 모니터링　→</a></footer>');
    }
    body=body.replace('</nav><div class="toc">','<a href="../study.html"><span>☰</span>전체 1~105단계</a><a href="../lessons/15.html"><span>15</span>예매부터 이어 읽기</a></nav><div class="toc">');
    if(/^\d\d\.html$/.test(slug)){
      const n=parseInt(slug,10);
      body=body.replace('<body>',`<body data-step="${n}">`)
        .replace(' / 14</div>', ' / 105</div>')
        .replace('<div class="label navlabel">',()=>notes.picker(n)+'<div class="label navlabel">')
        .replace('<footer>',()=>notes.progress(n)+'<footer>');
      if(!body.includes('id="jump"'))throw Error('단계 선택 누락 '+slug);
    }
    if(slug!=='index.html')body=addGuide(body,slug);
    if(slug==='index.html')body=body.replace('<section id="part0"',
      '<div class="study-links"><a href="../interview.html#q81">백엔드 면접 300문제</a><a href="../study.html">전체 학습 목차 · 1~105단계</a><a href="../lessons/15.html">15단계부터 이어 보기</a></div><section id="part0"');
  }
  if(slug==='study.css')body+='\n/* 게시본에서도 좁은 화면에서는 전체 목차와 인쇄를 함께 유지한다. */\n'+
    '.toolbar,.toolbar .right,.study-links{flex-wrap:wrap}.toolbar .interview,.study-links a{display:inline-flex;min-height:48px;align-items:center;color:var(--teal);font-weight:700}.study-links{display:flex;gap:0 24px;margin:16px 0}.toolbar .interview:hover{text-decoration:underline}'+
    '@media(max-width:550px){.toolbar,.toolbar .right{gap:8px}.toolbar .right{flex:1;justify-content:flex-end}.toolbar button{font-size:14px;padding-inline:6px}.toolbar .right a{font-size:14px}}@media print{.study-links{display:none}}\n';
  if(slug==='study.css')body+=notes.style;
  fs.writeFileSync(path.join(out,slug),body,{flag:'wx'});
}
