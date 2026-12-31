// 외부 변환 서버로 장부를 보내지 않고 현재 장부의 발행 내역을 내려받는다.
'use strict';
function payReport(format,rows,day,name='가상정산명세'){
 const city=name==='도시대사';
 const enc=s=>new TextEncoder().encode(s);
 const blob=parts=>new Blob(parts);
 // 최소 OOXML 패키지. 셀 데이터는 문자열·정수만 허용하고 수식으로 평가하지 않는다.
 function xlsx(){
  const ns='http://schemas.openxmlformats.org/',office=ns+'officeDocument/2006/relationships';
  const rel=(type,file)=>`<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="r1" Type="${office}/${type}" Target="${file}"/></Relationships>`;
  const part='application/vnd.openxmlformats-officedocument.spreadsheetml.';
  const files={
   '[Content_Types].xml':`<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="${part}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${part}worksheet+xml"/></Types>`,
   '_rels/.rels':rel('officeDocument','xl/workbook.xml'),
   'xl/workbook.xml':`<workbook xmlns="${ns}spreadsheetml/2006/main" xmlns:r="${office}"><sheets><sheet name="${city?'도시대사':'가상정산'} ${day}" sheetId="1" r:id="r1"/></sheets></workbook>`,
   'xl/_rels/workbook.xml.rels':rel('worksheet','worksheets/sheet1.xml'),
   'xl/worksheets/sheet1.xml':`<worksheet xmlns="${ns}spreadsheetml/2006/main"><cols><col min="1" max="9" width="19" customWidth="1"/></cols><sheetData>${rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map(v=>typeof v==='number'?'<c><v>'+v+'</v></c>':'<c t="inlineStr"><is><t>'+String(v).replaceAll('&','&amp;').replaceAll('<','&lt;')+'</t></is></c>').join('')+'</row>').join('')}</sheetData></worksheet>`
  };
  // ZIP 저장 방식으로 파일별 CRC와 중앙 디렉터리 위치를 기록한다.
  const u=n=>[n&255,(n>>>8)&255],d=n=>[...u(n),...u(n>>>16)],arr=(...fields)=>new Uint8Array(fields.flat());
  const body=[],dir=[];let pos=0;
  for(const [name,xml] of Object.entries(files)){
   const data=enc(xml),size=data.length;let crc=-1;
   for(const b of data){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
   const header=[...u(20),...u(0),...u(0),...u(0),...u(33),...d(~crc),...d(size),...d(size),...u(name.length),...u(0)];
   body.push(arr(d(0x04034b50),header),name,data);
   dir.push(arr(d(0x02014b50),u(20),header,d(0),d(0),u(0),d(pos)),name);
   pos+=30+name.length+size
  }
  const count=dir.length/2;
  return blob([...body,...dir,arr(d(0x06054b50),d(0),u(count),u(count),d(blob(dir).size),d(pos),u(0))])
 }
 // 한글 글꼴이 없는 뷰어에서도 페이지별 표가 보이도록 글꼴 로드 후 고해상도 인쇄면을 만든다.
 function pdf(){
  const objs=[],pages=[];
  const add=parts=>objs.push(parts);add([]);add([]);
  for(let i=1;i<Math.max(2,rows.length);i+=23){
   const cv=document.createElement('canvas');cv.width=1684;cv.height=1190;
   const c=cv.getContext('2d');c.fillStyle='white';c.fillRect(0,0,1684,1190);
   c.fillStyle='#074939';c.font='bold 36px June,Pay, sans-serif';c.fillText((name==='장애분석'?'June City    장애 분석 · 검토용    ':city?'June City    도시 대사    ':'June Pay    가상 정산 명세    ')+day,60,78);
   c.font='24px June,Pay, sans-serif';c.fillText((pages.length+1)+' / '+Math.max(1,Math.ceil((rows.length-1)/23)),1540,78);
   [rows[0],...rows.slice(i,i+23)].forEach((row,j)=>{
    c.fillStyle=!j?'#074939':j%2?'#edf5ec':'white';c.fillRect(60,115+j*42,1564,42);
    c.fillStyle=j?'#18322c':'white';c.font='22px June,Pay, sans-serif';
    if(name==='장애분석'){row.forEach((v,k)=>c.fillText(v,k?320:70,144+j*42,k?1260:225));return}
    row.forEach((v,k)=>c.fillText(v,[70,280,478,666,814,965,1142,1310,1480][k],144+j*42,k<3?183:135))
   });
   const img=Uint8Array.from(atob(cv.toDataURL('image/jpeg',.95).split(',')[1]),x=>x.charCodeAt(0));
   const a=add(['<< /Type /XObject /Subtype /Image /Width 1684 /Height 1190 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+img.length+' >>\nstream\n',img,'\nendstream']);
   const cmd='q 842 0 0 595 0 0 cm /I Do Q';
   const b=add(['<< /Length '+cmd.length+' >>\nstream\n',cmd,'\nendstream']);
   pages.push(add(['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /I '+a+' 0 R >> >> /Contents '+b+' 0 R >>'])+' 0 R')
  }
  objs[0]=['<< /Type /Catalog /Pages 2 0 R >>'];objs[1]=['<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.join(' ')+'] >>'];
  const parts=['%PDF-1.4\n'];let pos=9,x='xref\n0 '+(objs.length+1)+'\n0000000000 65535 f \n';
  objs.forEach((o,i)=>{x+=String(pos).padStart(10,'0')+' 00000 n \n';const obj=blob([i+1+' 0 obj\n',...o,'\nendobj\n']);pos+=obj.size;parts.push(obj)});
  return blob([...parts,x+'trailer\n<< /Size '+(objs.length+1)+' /Root 1 0 R >>\nstartxref\n'+pos+'\n%%EOF\n'])
 }
 const a=document.createElement('a');a.href=URL.createObjectURL(format==='pdf'?pdf():xlsx());
 a.download=name+'_'+day+'.'+format;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
