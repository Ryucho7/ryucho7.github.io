// 3D 페이지부터 공개 AWS 계산, 실습 장부, 배송 종료까지 확인한다. 실제 주문처에는 연결하지 않는다.
'use strict';
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const site='https://ryucho7.github.io',preview=process.env.CITY_PREVIEW,live=process.argv.includes('--live');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
  const ctx=await browser.newContext({viewport:{width:1320,height:830},reducedMotion:'reduce'});
  ctx.setDefaultTimeout(15000);
  if(!live)await ctx.route(site+'/**',r=>{
    const name=new URL(r.request().url()).pathname;
    return r.fulfill({path:path.join(preview,name.endsWith('/')?name+'index.html':name)});
  });
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>{console.log(e.message.slice(0,75));errors.push(e.name)});
  p.on('request',r=>{
    if(new URL(r.url()).pathname==='/delivery/v1'&&r.method()==='POST'){
      const data=r.postDataJSON();assert.deepEqual(Object.keys(data).sort(),['home','mode','rows','shop']);
      assert.ok(data.rows.every(r=>r.length===10&&r.every(Number.isSafeInteger)));
    }
  });
  const shot=async n=>{if(process.env.CITY_EVIDENCE)await p.screenshot({path:path.join(process.env.CITY_EVIDENCE,'r'+n+'.jpg')})};
  await p.goto(site+'/cafe-3d/');await p.waitForSelector('#track',{state:'hidden'});
  for(const [width,height] of [[320,640],[390,844],[568,320],[640,360],[671,375],[741,380],[768,900],[1024,768],[1320,830]]){
    await p.setViewportSize({width,height});
    const overlaps=await p.evaluate(()=>{
      const a=document.querySelector('#routeStore').getBoundingClientRect();
      return [...document.querySelectorAll('header h1,header a,.tools,#streetSwitch,#dev,#serviceDock button,main nav')].filter(e=>{
        const b=e.getBoundingClientRect();return b.width&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
      }).map(e=>e.id||e.tagName);
    });
    assert.deepEqual(overlaps,[],width+'px 겹침');
    if([320,568,1320].includes(width))await shot(width+'home');
  }
  await p.click('#routeStore');await p.waitForTimeout(500);await shot('hub');
  await p.mouse.click(660,490);await p.waitForSelector('#routeFrame');
  const f=await p.locator('#routeFrame').elementHandle().then(e=>e.contentFrame());
  const expect=async value=>f.locator('#output').filter({hasText:value}).waitFor();
  const select=async value=>f.getByRole('button',{name:value,exact:true}).click();
  const tab=async n=>f.locator('#floors button').nth(n-1).click();
  await expect('회원 로그인');await select('만료');await expect('401');await select('회원 로그인');await expect('회원 로그인');
  await select('예제 사용');await tab(2);await expect('함께 주문한 메뉴');await select('첫 방문');await expect('인기 순위');
  await tab(3);await select('고액 주문');await expect('금액 5만');await select('중복 도착');await expect('전체 중복 제외1건');
  await tab(4);await select('조리대 고장');await expect('조리대1대');
  await tab(5);await select('응답 만료');await expect('15초 만료');await select('기사 부족');await expect('반경 100m');
  await select('묶음 배송');await expect('3건');await select('기사 위치 보기');await select('다음 위치');
  await p.waitForTimeout(350);await shot('pickup');
  for(let i=0;i<3;i++)await select('다음 위치');
  await expect('배송 완료');await p.waitForTimeout(450);await shot('home');
  await p.setViewportSize({width:360,height:780});await p.waitForTimeout(550);await shot('mobile');
  for(let i=1;i<=5;i++){
    await tab(i);assert.ok(await f.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await p.setViewportSize({width:1320,height:830});await select('내 주문 보기');await tab(2);
  await f.locator('#output button').first().click();await p.waitForSelector('#checkout');await p.click('#checkout');
  await p.waitForSelector('#suite',{state:'hidden'});await p.click('#routeStore');await p.click('#enterHQ');
  await f.locator('#source').filter({hasText:'매장 주문 1건'}).waitFor();
  await tab(5);await expect('1건');await select('자동 배차');await expect('배정 기사');
  await p.click('#leaveHQ');await p.click('#hqStore');await p.click('#enterHQ');
  await p.waitForFunction(()=>document.querySelectorAll('#hqReceipts article').length===1);
  assert.deepEqual(errors,[]);console.log('5단계, 회원·심사·조리·묶음 배송, 추천에서 장부 주문과 본사 1건 확인');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,210),e.stack.split('\n').filter(x=>x.includes('delivery.cjs:')).at(-1));process.exitCode=1});
