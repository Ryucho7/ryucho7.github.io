// 공개 AWS 계산과 같은 장부의 도시·매장·본사 연결을 확인한다. 예매 원장은 변경하지 않는다.
'use strict';
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const site='https://ryucho7.github.io',preview=process.env.CITY_PREVIEW,live=process.argv.includes('--live');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
  const ctx=await browser.newContext({viewport:{width:1320,height:830},reducedMotion:'reduce'});
  ctx.setDefaultTimeout(17000);
  if(!live)await ctx.route(site+'/**',r=>{
    const name=new URL(r.request().url()).pathname;
    if(name.startsWith('/ticketflow/'))return r.continue();
    return r.fulfill({path:path.join(preview,name.endsWith('/')?name+'index.html':name)});
  });
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>{console.log(e.message.slice(0,90));errors.push(e.name)});
  p.on('request',r=>{
    if(new URL(r.url()).pathname==='/smart-city/v1'&&r.method()==='POST'){
      const data=r.postDataJSON();assert.deepEqual(Object.keys(data).sort(),['energy','events','rows']);
      assert.ok(data.rows.every(r=>r.length===4&&r.every(Number.isSafeInteger)));
      assert.ok(data.events.every(([k,n])=>/^[a-z]+$/.test(k)&&Number.isSafeInteger(n)));
    }
  });
  const shot=async n=>{if(process.env.CITY_EVIDENCE)await p.screenshot({path:path.join(process.env.CITY_EVIDENCE,'z'+n+'.jpg')})};
  await p.goto(site+'/cafe-3d/');await p.waitForSelector('#track',{state:'hidden'});
  for(const [width,height] of [[320,640],[360,740],[375,812],[390,844],[468,800],[480,766],[568,320],[640,360],[671,375],[741,380],[768,900],[1024,768],[1101,780],[1320,830]]){
    await p.setViewportSize({width,height});
    const overlap=await p.evaluate(()=>{
      const a=document.querySelector('#cityStore').getBoundingClientRect();
      return [...document.querySelectorAll('#industryStore,#routeStore,header h1,header a,.tools,#streetSwitch,#dev,#serviceDock button,main nav')].filter(e=>{
        const b=e.getBoundingClientRect();return b.width&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
      }).map(e=>e.id||e.tagName);
    });
    assert.deepEqual(overlap,[],width+'px 도시 버튼 겹침');
    if([320,390,640,1320].includes(width))await shot(width+'home');
  }
  await p.click('#cityStore');
  const f=p.frameLocator('#industryFrame');
  const expect=async t=>f.locator('#output').filter({hasText:t}).waitFor();
  const hit=async name=>f.getByRole('button',{name,exact:true}).click();
  const tab=async n=>f.locator('#floors button').nth(n-1).click();
  await expect('주차 가능');await shot('desk');
  await hit('주변 차량 입차');await expect('0 / 6');await hit('차량 입차');await expect('만차');
  await hit('주변 차량 출차');await expect('6 / 6');await hit('차량 입차');await expect('1번 주차면');
  await tab(2);await hit('충전 시작');await expect('충전 중');await hit('통신 끊기');await expect('통신 단절');await hit('15분 충전');await expect('1,800Wh');await shot('ev');
  await hit('충전 종료');await expect('계량 확인 필요');await hit('누적값 복구');await expect('540원');await hit('충전 종료');await expect('충전 종료');
  await tab(1);await expect('500원');
  const store=await ctx.newPage();await store.goto(site+'/cafe-3d/');await store.waitForSelector('#track',{state:'hidden'});
  await store.click('#visit');await store.click('[data-plus="0"]');await store.click('#checkout');
  await expect('3,500원');await expect('예상 주차료0원');await hit('출차 정산');await expect('출차 완료');
  await hit('공연 시작');await expect('공연 단계 변경');await tab(4);await shot('show');
  await hit('공연 예매 열기');await f.frameLocator('#partner').locator('body').filter({hasText:'예매'}).waitFor();await hit('관제실로 돌아가기');
  await hit('예제 사용');await hit('예제 QR 발급');await hit('통신 단절 실습');await expect('확인 대기1건');
  await hit('QR 입장 확인');await expect('입장 승인');await hit('QR 입장 확인');await expect('중복 입장 차단');await shot('gate');
  await hit('내 장부 보기');await expect('입장 완료0명');
  await tab(5);await hit('공연 종료');await expect('180명');await hit('세 갈래로 분산');await expect('99 → 43명');await shot('plaza');
  await hit('버스 배차 확인');await hit('정체 발생');await expect('320초');await hit('우회 운행');await expect('135초');await hit('버스 증차');await expect('2대');await shot('bus');
  await p.setViewportSize({width:390,height:844});await p.waitForTimeout(400);await shot('mobile');
  const h=await ctx.newPage();await h.goto(site+'/?hq=live');await h.locator('#cityStatus').filter({hasText:'버스 2대'}).waitFor();
  await h.goto(site+'/?factory=live');await h.frameLocator('#industryFrame').locator('#choices button[aria-pressed=true]').filter({hasText:'행사 발주'}).waitFor();
  await h.goto(site+'/?industry=live');await h.frameLocator('#industryFrame').locator('#choices button[aria-pressed=true]').filter({hasText:'행사 수요'}).waitFor();
  assert.deepEqual(errors,[]);console.log('주차 할인과 충전 복구 · 예매창과 예제 QR · 인파와 증차 · 본사 및 산업단지·공장 수요 통과');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,520));process.exitCode=1})
