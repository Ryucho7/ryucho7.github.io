// 격리된 브라우저의 공개 체험 장부에서 주문한다. 인증값을 기록하거나 재사용하지 않는다.
'use strict';
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const site='https://ryucho7.github.io',preview=process.env.CITY_PREVIEW,live=process.argv.includes('--live');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
  const ctx=await browser.newContext({viewport:{width:1330,height:830},reducedMotion:'reduce'});
  ctx.setDefaultTimeout(24000);
  if(!live)await ctx.route(site+'/**',r=>{
    const name=new URL(r.request().url()).pathname;
    return r.fulfill({path:path.join(preview,name.endsWith('/')?name+'index.html':name)});
  });
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message.slice(0,80)));
  const shot=async n=>{if(process.env.CITY_EVIDENCE)await p.screenshot({path:path.join(process.env.CITY_EVIDENCE,'dc'+n+'.jpg')})};
  p.on('request',r=>{
    if(new URL(r.url()).pathname==='/center/v1'&&r.method()==='POST'){
      const input=r.postDataJSON();
      assert.deepEqual(Object.keys(input).sort(),['mode','rows']);
      assert.ok(input.rows.every(r=>r.length===10&&r.every(Number.isSafeInteger)));
    }
  });
  await p.goto(site+'/cafe-3d/');await p.waitForSelector('#track',{state:'hidden'});
  await p.click('#dcStore');await p.waitForTimeout(550);await shot('tower');
  await p.mouse.click(665,490);await p.waitForSelector('#dcFrame');
  const f=await p.locator('#dcFrame').elementHandle().then(e=>e.contentFrame());
  const expect=async value=>f.locator('#output').filter({hasText:value}).waitFor();
  const select=async value=>f.getByRole('button',{name:value,exact:true}).click();
  const floor=async n=>f.locator('#floors button').nth(n-1).click();
  await expect('주문 창');await floor(4);
  const popup=ctx.waitForEvent('page');await p.click('#hqWindow');const store=await popup;
  await store.waitForSelector('#track',{state:'hidden'});
  await store.click('#visit');await store.click('[data-plus="0"]');await store.click('#checkout');
  await expect('3,500원');await store.click('#bistroStore');await store.click('#manager');
  await store.click('[data-act="cart"]');await store.click('[data-plus="0"]');await store.click('#checkout');
  await expect('15,000원');await shot('sales');
  await select('첫 주문 지연');await expect('11,500원');await select('늦은 주문 반영');await expect('15,000원');
  await floor(1);await select('서버 차단');await expect('HTTP 503');await select('5초 뒤 복구');await expect('접수 주문2건');
  await floor(2);await select('재발행');await expect('중복 제외2건');
  await floor(3);await select('3회 실패');await expect('실패 큐2건');await select('실패 큐 복구');await expect('완료6건');
  await floor(5);await select('Kafka 지연');await expect('지연 감지');await shot('monitor');
  for(const [width,height] of [[390,844],[320,660],[844,390],[1366,900]]){
    await p.setViewportSize({width,height});await p.waitForTimeout(320);
    assert.ok(await f.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(width===390||width===320)await shot(width);
  }
  await select('모든 층 정상화');await expect('모의 경보 · 500ms정상');
  await p.click('#leaveHQ');await p.click('#hqStore');await p.click('#enterHQ');
  await p.locator('#hqAmount').filter({hasText:'15,000원'}).waitFor();
  assert.deepEqual(errors,[]);console.log('매장 2개→5층 복구→본사 15,000원, 4개 화면 통과');
  if(!process.argv.includes('--short')){
    for(const slug of ['gate','event','notify','data','observe']){
      for(const route of ['','?view=qa']){
        await p.goto(site+'/data-center/guide.html'+route+'#'+slug);
        await p.waitForSelector('article');assert.equal(await p.locator('pre').count(),route?0:12);assert.equal(await p.locator('article').count(),12);
        assert.equal(await p.locator('details.question').count(),24);
        await p.locator('details.question summary').first().click();await p.waitForSelector('details[open] p');
        await p.fill('#q','ZZ없는질문');assert.equal(await p.locator('article').count(),0);
      }
    }
    console.log('가이드 60단계, 면접 120개, 검색과 답변 펼치기 확인');
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,380));process.exitCode=1});
