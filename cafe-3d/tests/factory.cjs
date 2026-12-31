// 공장, 기존 산업단지, 매장과 본사 간 같은 장부의 생산·격리·입고 경계를 확인한다.
'use strict';
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const site='https://ryucho7.github.io',preview=process.env.CITY_PREVIEW,live=process.argv.includes('--live');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
  const ctx=await browser.newContext({viewport:{width:1320,height:830},reducedMotion:'reduce'});
  ctx.setDefaultTimeout(20000);
  if(!live)await ctx.route(site+'/**',r=>{
    const name=new URL(r.request().url()).pathname;
    return r.fulfill({path:path.join(preview,name.endsWith('/')?name+'index.html':name)});
  });
  const p=await ctx.newPage(),errors=[];
  ctx.on('page',q=>q.on('pageerror',e=>errors.push(e.name)));
  p.on('pageerror',e=>{console.log(e.message.slice(0,90));errors.push(e.name)});
  p.on('request',r=>{
    if(new URL(r.url()).pathname==='/smart-factory/v1'&&r.method()==='POST'){
      const data=r.postDataJSON();assert.deepEqual(Object.keys(data).sort(),['job','supply','view']);
      assert.deepEqual(Object.keys(data.supply).sort(),['mode','receipts','rows']);
      assert.ok(data.supply.rows.every(r=>r.length===3&&r.every(Number.isSafeInteger)));
    }
  });
  const shot=async n=>{if(process.env.CITY_EVIDENCE)await p.screenshot({path:path.join(process.env.CITY_EVIDENCE,'f'+n+'.jpg')})};
  await p.goto(site+'/?factory=live');
  const f=p.frameLocator('#industryFrame');
  const expect=async t=>f.locator('#output').filter({hasText:t}).waitFor();
  const hit=async name=>f.getByRole('button',{name,exact:true}).click();
  const tab=async n=>f.locator('#floors button').nth(n-1).click();
  await expect('매장 잔량');await shot('desk');
  for(const [width,height] of [[320,660],[390,844],[640,360],[844,390],[1024,768],[1320,830]]){
    await p.setViewportSize({width,height});await p.waitForTimeout(300);
    assert.ok(await f.locator('body').evaluate(el=>el.scrollWidth<=innerWidth));
    if(width===390||width===320)await shot(width);
  }
  await tab(5);await hit('22시');await expect('22시');
  await hit('생산 시작');await expect('가동 중');await hit('일시 정지');await expect('일시 정지');await hit('재가동');
  await expect('가동 중');await hit('센서 끊김');await expect('누락 순번8');await hit('누락 복구');await expect('1건 / 1건');
  await hit('과열·진동 발생');await expect('즉시 정비');await shot('alarm');
  await hit('정비 수행');await expect('정비 완료');await hit('재가동');await expect('가동 중');
  await hit('검사로 이동');await expect('표본 판정');await hit('불량 표본 투입');await expect('불량 격리');await shot('hold');
  const h=await ctx.newPage();await h.goto(site+'/?hq=live');
  const status=async t=>h.locator('#plantStatus').filter({hasText:t}).waitFor();
  await status('불량 격리');
  await hit('물류센터로 →');await f.locator('#plantInfo').filter({hasText:'보류'}).waitFor();
  await tab(3);await expect('공장 검사 통과 전');assert.equal(await f.getByText('바코드 검수·포장').count(),0);
  await hit('스마트팩토리 입장 →');await expect('불량 격리');
  const before=await f.locator('.stats').innerText();
  const store=await ctx.newPage();await store.goto(site+'/cafe-3d/');await store.waitForSelector('#track',{state:'hidden'});
  await store.click('#visit');await store.click('[data-plus="0"]');await store.click('#checkout');
  await expect('882g');assert.equal(await f.locator('.stats').innerText(),before);
  await hit('격리 후 재생산');await expect('적합');await hit('검사 통과·포장');await expect('출고 대기');await status('출고 대기');
  await hit('물류센터에서 출고');await f.locator('#plantInfo').filter({hasText:'출고 가능'}).waitFor();await tab(3);
  await hit('바코드 검수·포장');
  for(let i=0;i<14&&await f.getByText('다음 정차지').count();i++)await hit('다음 정차지');
  await hit('입고 확인');await f.getByText('입고 완료',{exact:false}).waitFor();await status('매장 입고 완료');
  await h.click('#stockCafe');
  const qty=await p.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(x=>x.startsWith('industry-v1.')))));
  assert.equal(qty.length,1);
  await h.locator('#hqItems tr').filter({hasText:'원두'}).locator('td:last-child').filter({hasText:(882+qty[0][3]).toLocaleString('ko-KR')+'g'}).waitFor();
  await h.click('#plantOpen');await h.frameLocator('#industryFrame').locator('#output').filter({hasText:'2차'}).waitFor();
  // 별도 예제에서 감속 설정을 해제해 실시간 화면 재생, 제면 라인과 산업단지 입구도 확인한다.
  await store.close();await h.close();
  await p.goto(site+'/cafe-3d/');await p.waitForSelector('#track',{state:'hidden'});
  await p.click('#industryStore');await p.click('#enterPlant');
  await expect('매장 잔량');await hit('예제 사용');await expect('매장 잔량');
  await f.locator('#shop').selectOption({index:1});await expect('제면');
  await p.emulateMedia({reducedMotion:'no-preference'});
  await hit('생산 시작');await expect('가동 중');await tab(2);await expect('합성 구간 반복');
  const snap=()=>p.screenshot({clip:{x:50,y:180,width:540,height:400}});
  const a=await snap();await p.waitForTimeout(1300);assert.ok(!a.equals(await snap()));
  await shot('motion');await hit('과열·진동 발생');await expect('이상 감지');await hit('예비 설비 전환');await expect('7kW 초과');
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(x=>x.startsWith('industry-v1.')))).length),1);
  assert.deepEqual(errors,[]);console.log('공장 두 창 · 작업 중 주문 · 6개 화면 · 센서, 정비, 격리, 재생산, 배송과 본사 잔량 확인');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,520));process.exitCode=1})
