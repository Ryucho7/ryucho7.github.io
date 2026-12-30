/* 미리보기 한 파일에 엔진과 폰트 및 라이선스를 담는다. 외부 API는 오프라인 전달본에서 사용하지 않는다. */
const fs=require('node:fs');
const read=name=>fs.readFileSync(name,'utf8');
const font='data:font/woff2;base64,'+fs.readFileSync('../PretendardVariable.woff2').toString('base64');
const css=read('cafe.css').replace('../PretendardVariable.woff2',font)+read('street.css');
let html=read('index.html').replace('<link rel="stylesheet" href="street.css">','').replace('<link rel="stylesheet" href="cafe.css">',()=>'<style>'+css+'</style>');
let scripts='';
for(const file of ['shops.js','qr.js','guest.js','actors.js','three.js','scene.js','street.js','trace-source.js','trace.js','app.js']){
  let src=read(file).replaceAll('</script','<\\/script');
  if(file==='app.js')src=src.replace(/const online=.*;/,"const online=false;").replace(/const endpoint=.*;/,"const endpoint='';");
  scripts+='<script>'+src+'</script>\n';
  html=html.replace('<script defer src="'+file+'"></script>','');
}
html=html.replace('</body>',()=>scripts+'\n<!--\n'+read('three-LICENSE.txt')+'\n'+read('../Pretendard-OFL.txt')+'\n-->\n</body>');
fs.writeFileSync('D:/UnionPOS-Data/JUNE_PROJECT/exports/cafe3d/카페의_하루_3D_두_가게.html',html);
