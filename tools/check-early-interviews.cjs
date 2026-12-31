// 두 공개 사이트의 로컬 게시본을 검사한다. TicketFlow 가이드 원본은 두 번째 인자로 지정할 수 있다.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const root=path.resolve(process.argv[2]),guide=process.argv[3],base='https://ryucho7.github.io/';
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage({reducedMotion:'reduce'}),errors=[];
  page.setDefaultTimeout(6000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    const ticket=u.pathname==='/ticketflow/guide.html';
    const file=ticket?guide:path.join(root,u.pathname);
    if(u.origin+'/'!==base||r.request().method()!=='GET'||!file||(!ticket&&!file.startsWith(root+path.sep))||!fs.existsSync(file))return r.abort();
    return r.fulfill({path:file});
  });
  const open=route=>page.goto(base+route);
  await open('interview.html?set=256-270#q256');
  const data=await page.evaluate(()=>JSON.parse(document.getElementById('bank').textContent));
  assert.equal(await page.locator('#list button').count(),15);
  assert.equal(await page.inputValue('#collection'),'256-270');
  await page.locator('#progressQuestion').click();
  await page.waitForURL('**/interview.html?set=1-30#q270');
  assert.equal(await page.locator('#list button').count(),98);
  // 각 단계에서 선택한 질문이 해당 학습 페이지로 돌아갈 수 있어야 한다.
  const destinations=await page.evaluate(()=>{
    const dest={};
    for(const b of document.querySelectorAll('#list button')){
      b.click();
      dest[Number(b.querySelector('span').textContent)]=[...document.querySelectorAll('#earlyLinks a,#lesson:not([hidden])')].map(a=>a.href);
    }
    return dest;
  });
  let total=0;
  for(const [route,{ids}] of Object.entries(data.earlyPages)){
    const ticket=route.startsWith('ticketflow/');
    if(ticket&&!guide)continue;
    const self=route==='interview.html';
    for(const id of ids)assert(destinations[id].includes(base+(self?'study.html#s29':route)),route+' Q'+id);
    if(self)continue;
    await open(route);
    const selector=(ticket?'#'+route.split('#')[1]+' ':'')+'.interview-links a';
    const links=page.locator(selector);
    const values=await links.evaluateAll(nodes=>nodes.map(a=>[a.href,a.textContent]));
    assert.equal(values.length,ids.length,route);
    for(const id of ids){
      const match=values.find(([url])=>url===locationFor(id));
      const level=Object.keys(data.levels).find(k=>data.levels[k].includes(id));
      assert(match&&match[1].includes(level)&&match[1].endsWith(data.questions[id-1][2]),route+' '+id);
      total++;
    }
    for(const width of [1280,390,320]){
      await page.setViewportSize({width,height:820});
      assert(await links.evaluateAll(as=>as.every(a=>{
        const r=a.getBoundingClientRect();return r.width>0&&r.height>=47&&r.left>=-1&&r.right<=innerWidth+1;
      })),route+' '+width);
    }
    if(process.env.SHOTS&&['order-study/01.html','power.html','ticketflow/guide.html#s17','direct.html'].includes(route)){
      await page.setViewportSize({width:route==='power.html'?1024:390,height:760});
      await links.first().evaluate(a=>a.scrollIntoView({block:'center'}));
      await page.screenshot({path:path.join(process.env.SHOTS,route.replace(/\W/g,'_')+'.png')});
    }
    if(['order-study/01.html','order-study/14-5.html','ticketflow/guide.html#s17','direct.html'].includes(route)){
      await links.first().click();
      await page.waitForURL(values[0][0]);
      const id=Number(new URL(values[0][0]).hash.slice(2));
      assert.equal(await page.textContent('#short'),data.questions[id-1][3]);
      const back=page.locator('#earlyLinks a:visible,#lesson:visible');
      const index=await back.evaluateAll((as,url)=>as.findIndex(a=>a.href===url),base+route);
      assert(index>=0);
      await back.nth(index).click();
      await page.waitForURL(base+route);
    }
  }
  assert.deepEqual(errors,[]);
  console.log('1~30단계 98문항, 학습서 링크 '+total+'개, 난이도·왕복·화면 폭 검증 통과');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
function locationFor(id){return base+'interview.html#q'+id}
