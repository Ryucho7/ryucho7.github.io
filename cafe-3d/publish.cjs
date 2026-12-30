// Pages용 결과물만 만든다. 서버, DB, 테스트와 설정 파일은 공개 웹 루트에 복사하지 않는다.
const fs=require('node:fs'),path=require('node:path');
const out=process.argv[2];
fs.mkdirSync(out,{recursive:true});
for(const name of ['index.html','guest.html','app.js','shops.js','cloud.js','actors.js','guest.js','scene.js',
                   'street.js','trace-source.js','trace.js','cafe.css','street.css','three.js','three-LICENSE.txt','qr.js']){
  const src=path.join(__dirname,name);
  if(!fs.lstatSync(src).isFile())throw Error('일반 파일만 허용해요.');
  let contents=fs.readFileSync(src,'utf8');
  if(name.endsWith('.html')){
    // Spring의 /q/{키}에서는 루트 경로, 공개 체험에서는 cafe-3d 아래의 상대 경로를 쓴다.
    contents=contents.replaceAll('src="/','src="').replaceAll('href="/','href="')
      .replace('<script defer src="shops.js"></script>','$&<script defer src="cloud.js"></script>');
    if(!contents.includes('src="cloud.js"'))throw Error('공개 연결 모듈을 삽입하지 못했어요.');
  }
  fs.writeFileSync(path.join(out,name),contents);
}
