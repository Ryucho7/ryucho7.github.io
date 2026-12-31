// Pages용 결과물만 만든다. 서버, DB, 테스트와 설정 파일은 공개 웹 루트에 복사하지 않는다.
const fs=require('node:fs'),path=require('node:path');
const out=process.argv[2];
fs.mkdirSync(out,{recursive:true});
for(const name of ['index.html','guest.html','app.js','shops.js','cloud.js','actors.js','guest.js','scene.js',
                   'ops-cloud.js','ops-worker.js','ops.js','ops.css',
                   'finance.js','street.js','trace-source.js','trace.js','cafe.css','street.css','three.js','three-LICENSE.txt','qr.js']){
  const src=path.join(__dirname,name);
  if(!fs.lstatSync(src).isFile())throw Error('일반 파일만 허용해요.');
  let contents=fs.readFileSync(src,'utf8');
  if(name.endsWith('.html')){
    // Spring의 /q/{키}에서는 루트 경로, 공개 체험에서는 cafe-3d 아래의 상대 경로를 쓴다.
    contents=contents.replaceAll('src="/','src="').replaceAll('href="/','href="')
      .replace('<script defer src="shops.js"></script>','$&<script defer src="cloud.js"></script>');
    if(!contents.includes('src="cloud.js"'))throw Error('공개 연결 모듈을 삽입하지 못했어요.');
    // 운영실 코드는 직원 화면에만 연결한다. 손님 QR 페이지는 원래 스크립트를 유지한다.
    if(name==='index.html'){
      contents=contents.replace('<script defer src="app.js"></script>',
        '<link rel="stylesheet" href="ops.css"><script defer src="ops-cloud.js"></script><script defer src="ops.js"></script>$&');
      if(!contents.includes('src="ops.js"'))throw Error('운영실 모듈 확인 필요');
      // 공동 체험은 Pages에서만 공개한다. 기존 개인 주문을 그대로 두고 별도로 입장한다.
      if(process.argv.includes('--home'))contents=contents
        .replace('</head>','<link rel="icon" href="/together/cat.svg" type="image/svg+xml"></head>')
        .replace('<button id="manager" class="pill">POS · DID</button>',
          '$&<a class="pill" id="togetherLink" href="/together/">함께하기</a>');
    }
  }
  fs.writeFileSync(path.join(out,name),contents);
}

// 루트에서도 같은 장부와 QR 주소를 사용한다. 단독 미리보기에는 상위 폴더를 쓰지 않는다.
if(process.argv.includes('--home')){
  const root=path.dirname(path.resolve(out));
  if(path.basename(path.resolve(out))!=='cafe-3d')throw Error('홈페이지의 cafe-3d 출력 폴더를 지정하세요.');
  const classic=fs.readFileSync(path.join(root,'classic.html'),'utf8');
  const anchors=[...classic.matchAll(/\bid="([a-z][\w-]*)"/g)].map(m=>m[1]);
  if(!anchors.includes('build'))throw Error('기존 홈페이지의 개발 이야기 경로를 확인하세요.');
  // 과거 북마크와 열린 창에서의 해시 이동을 모두 지원하고 뒤로 가기 반복을 막는다.
  const legacy=`<script>
    function openClassicSection(){
      if(${JSON.stringify(anchors)}.includes(location.hash.slice(1)))
        location.replace('classic.html'+location.search+location.hash);
    }
    openClassicSection();
    addEventListener('hashchange',openClassicSection);
  </script>`;
  // base 태그는 SVG 내부의 #아이콘 참조도 바꾸므로 로컬 JS와 CSS 주소만 보정한다.
  const home=fs.readFileSync(path.join(out,'index.html'),'utf8')
    .replace(/(src|href)="([\w.-]+\.(?:js|css))"/g,'$1="cafe-3d/$2"')
    .replace('<meta charset="utf-8">','$&\n'+legacy);
  if(!home.includes('src="cafe-3d/cloud.js"')||!home.includes('src="cafe-3d/app.js"'))
    throw Error('홈페이지의 3D 스크립트 경로를 확인하세요.');
  fs.writeFileSync(path.join(root,'index.html'),home);
}
