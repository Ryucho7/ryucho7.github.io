// 배송 중 매장 방문과 최종 도착, 상점가 복귀를 실제 3D 장면에서 관찰한다.
const {chromium}=require('playwright-core'),path=require('node:path'),assert=require('node:assert/strict');
const site='https://ryucho7.github.io',live=process.argv.includes('--live');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
  const p=await browser.newPage({viewport:{width:1280,height:820},reducedMotion:'no-preference'});
  const errors=[];p.on('pageerror',e=>errors.push(e.name));
  if(!live)await p.route(site+'/**',r=>{
   const name=new URL(r.request().url()).pathname;
   return r.fulfill({path:path.join(process.env.CITY_PREVIEW,name.endsWith('/')?name+'index.html':name)});
  });
  await p.goto(site+'/cafe-3d/?delivery=live');
  await p.waitForSelector('#routeFrame');
  await p.evaluate(()=>{window.testMeters=[];window.addEventListener('message',e=>{
    if(e.data?.type==='route-position'&&Number.isFinite(e.data.m))window.testMeters.push(e.data.m);
  })});
  const f=p.frameLocator('#routeFrame');
  await f.locator('#sample').click();await f.locator('#shop').selectOption({index:1});await f.locator('#floors button').last().click();
  await f.getByRole('button',{name:'배송 시작',exact:true}).click();
  await f.locator('#output').filter({hasText:'배송 완료'}).waitFor({timeout:40000});
  const ms=await p.evaluate(()=>window.testMeters);
  assert.ok(ms.includes(640)&&ms.at(-1)===2170&&ms.length>10);
  await p.click('#leaveHQ');await p.click('#dcStore');await p.click('#enterHQ');await p.waitForSelector('#dcFrame');
  assert.deepEqual(errors,[]);console.log('식당 픽업과 103동 도착, 좌표 프레임',ms.length,'회, 데이터센터 전환 통과');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,200));process.exitCode=1});
