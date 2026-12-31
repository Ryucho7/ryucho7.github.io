// 로컬 게시본에서 전체 목차와 번호 보존, 필터, 링크 및 완료 상태를 검사한다.
// 체험은 기동하거나 호출하지 않고 링크의 파일과 허용된 프로젝트 주소만 대조한다.
'use strict';
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]),base='https://preview.invalid',errors=[];
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
   const u=new URL(r.request().url()),file=path.join(root,u.pathname);
   if(u.origin!==base||!file.startsWith(root+path.sep)||!fs.existsSync(file)||r.request().method()!=='GET'){
    errors.push(u.pathname);return r.abort();
   }
   return r.fulfill({path:file});
  });
  const open=part=>page.goto(base+'/study.html'+part);
  await open('');
  const $=s=>page.locator(s),visible=()=>$('article:visible:not(.skip)').count();
  const ids=await $('article').evaluateAll(els=>els.map(a=>a.id));
  assert.deepEqual(ids,Array.from({length:105},(_,i)=>'s'+(i+1)));
  assert.deepEqual(await $('.skip').evaluateAll(els=>els.map(a=>a.id)),['s96','s97','s99']);
  assert.equal(await visible(),102);
  assert.equal(await $('#courses .paths a').count(),14);
  const anchors=await $('a').evaluateAll(els=>els.map(e=>e.href));
  assert.equal(new Set(anchors.filter(a=>a.includes('/order-study/')&&!a.endsWith('index.html'))).size,29);
  for(const href of anchors){
   const u=new URL(href);
   if(u.origin===base){
    const file=path.join(root,u.pathname+(u.pathname.endsWith('/')?'index.html':''));
    assert(fs.existsSync(file),href);
    if(u.hash&&!['/june-city/','/interview.html'].includes(u.pathname)){
     assert(fs.readFileSync(file,'utf8').includes('id="'+u.hash.slice(1)+'"'),href);
    }
   }else assert(['https://ryucho7.github.io','https://github.com'].includes(u.origin));
  }
  for(let n=15;n<=30;n++)assert.equal(await $('#s'+n+' .links a').first().getAttribute('href'),'./lessons/'+n+'.html');
  for(let n=15;n<=18;n++)assert.equal(await $('#s'+n+' .links a').nth(1).getAttribute('href'),'https://ryucho7.github.io/ticketflow/guide.html#s'+n);
  for(const width of [1360,880,390,320]){
   await page.setViewportSize({width,height:820});
   await open('?range=1-30');
   assert.equal(await visible(),30);
   await $('#s14 summary').press('Enter');
   assert.equal(await $('#s14 details a:visible').count(),5);
   await $('#search').fill('15단계');assert.equal(await visible(),1);
   await $('#search').press('Enter');
   await page.waitForURL('**/study.html?range=1-30#s15');
   await $('#s15 input').check();
   await page.reload();
   assert(await $('#s15 input').isChecked());
   await $('#todo').click();assert.equal(await visible(),29);
   await $('#clear').click();assert.equal(await visible(),102);
   assert(await $('#s15 input').isChecked());
   await $('#s15 input').uncheck();
   await $('#search').fill('Kafka');
   assert(await visible()>=3);
   await $('#search').fill('없는단계123');
   assert(await $('#empty').isVisible());
   await $('#reset').click();
   if(width<=820)await $('#jump select').selectOption('#part88');
   else await $('aside a[href="#part88"]').click();
   await page.waitForURL('**/study.html#part88');
   await open('#s105');
   await page.waitForFunction(()=>document.querySelector('#s105').getBoundingClientRect().top<innerHeight);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),String(width));
  }
  assert.deepEqual(errors,[]);
  console.log('전체 105개 번호 · 102개 학습 단계 · 별도 14개 과정 · 1~30 필터 · 진도와 링크 확인');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
