// 3D 페이지부터 공개 AWS 계산, 실습 장부, 배송 종료까지 확인한다. 실제 공급사에는 연결하지 않는다.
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
    if(new URL(r.url()).pathname==='/industry/v1'&&r.method()==='POST'){
      const data=r.postDataJSON();assert.deepEqual(Object.keys(data).sort(),['mode','receipts','rows']);
      assert.ok(data.rows.every(r=>r.length===3&&r.every(Number.isSafeInteger)));
    }
  });
  const shot=async n=>{if(process.env.CITY_EVIDENCE)await p.screenshot({path:path.join(process.env.CITY_EVIDENCE,'i'+n+'.jpg')})};
  await p.goto(site+'/cafe-3d/');await p.waitForSelector('#track',{state:'hidden'});
  for(const [width,height] of [[320,640],[360,740],[390,844],[568,320],[640,360],[671,375],[741,380],[768,900],[1024,768],[1101,780],[1320,830]]){
    await p.setViewportSize({width,height});
    const overlaps=await p.evaluate(()=>{
      const a=document.querySelector('#industryStore').getBoundingClientRect();
      return [...document.querySelectorAll('#routeStore,header h1,header a,.tools,#streetSwitch,#dev,#serviceDock button,main nav')].filter(e=>{
        const b=e.getBoundingClientRect();return b.width&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
      }).map(e=>e.id||e.tagName);
    });
    assert.deepEqual(overlaps,[],width+'px 겹침');
    if([320,568,1320].includes(width))await shot(width+'home');
  }
  await p.click('#industryStore');await p.waitForTimeout(600);await shot('hub');
  await p.click('#enterHQ');await p.waitForSelector('#industryFrame');
  const f=await p.locator('#industryFrame').elementHandle().then(e=>e.contentFrame());
  const expect=async value=>f.locator('#output').filter({hasText:value}).waitFor();
  const select=async value=>f.getByRole('button',{name:value,exact:true}).click();
  const tab=async n=>f.locator('#floors button').nth(n-1).click();
  await expect('예상 판매');await shot('desk');
  await p.setViewportSize({width:360,height:740});await shot('mobile');
  await p.setViewportSize({width:1320,height:830});
  await tab(2);await select('응답 유실');await expect('발주량');await select('취소 확인 후 대체');await expect('공급사');
  await tab(3);await select('오스캔');await expect('보류');await select('출고 재시도');await expect('가까운');
  await select('바코드 검수·포장');await select('차량 고장');await expect('멈춰');await select('예비차 배정');
  await select('피킹 목록 보기');await select('바코드 검수·포장');
  for(let k=0;k<12&&await f.getByText('다음 정차지').count();k++)await select('다음 정차지');
  await select('입고 확인');await f.getByText('입고 완료',{exact:false}).waitFor();await expect('공급처');
  await select('리콜 실습');await expect('회수 대상');await shot('trace');
  // 새로 연 본사에 정확히 한 번 반영됐는지 매장 두 곳의 사용량과 대조한다.
  const inbound=await p.evaluate(()=>{
    const key=Object.keys(localStorage).find(x=>x.startsWith('industry-v1.'));
    return JSON.parse(localStorage.getItem(key)).map(row=>row.slice(3,5));
  });
  assert.equal(inbound.length,1);
  await p.goto(site+'/cafe-3d/?hq=live');
  await p.locator('#hqState').filter({hasText:'실시간 연결'}).waitFor();
  const stock=async (name,value)=>assert.equal(await p.locator('#hqItems tr').filter({hasText:name}).locator('td:last-child').textContent(),value.toLocaleString('ko-KR')+'g');
  await p.click('#stockCafe');await stock('원두',900+inbound[0][0]);
  await p.click('#stockBistro');await stock('파스타면',3000+inbound[0][1]);
  await shot('hq');
  await p.goto(site+'/cafe-3d/');
  await p.waitForSelector('#track',{state:'hidden'});
  await p.click('#visit');await p.click('[data-plus="0"]');await p.click('#checkout');
  await p.locator('#message').filter({hasText:/주문|접수/}).waitFor({timeout:3500}).catch(()=>{});
  await p.goto(site+'/?hq=live');
  await p.waitForFunction(()=>document.querySelectorAll('#hqReceipts article').length===1);
  await p.click('#stockCafe');await stock('원두',882+inbound[0][0]);
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.goto(site+'/?industry=live');
  const frame=p.frameLocator('#industryFrame');
  await frame.locator('#source').filter({hasText:'매장 주문 1건'}).waitFor();
  await frame.locator('#floors button').last().click();
  await frame.locator('#output').filter({hasText:'사용 주문1건'}).waitFor();
  await frame.locator('#sample').click();
  await frame.locator('#floors button').nth(2).click();
  await frame.getByText('바코드 검수·포장').click();
  await frame.getByText('배송 시작').click();
  await frame.locator('#output').filter({hasText:'이동 중'}).waitFor();
  await p.waitForTimeout(1400);await shot('moving');
  await frame.getByRole('button',{name:'입고 확인',exact:true}).waitFor({timeout:35000});
  await frame.getByRole('button',{name:'입고 확인',exact:true}).click();
  await frame.getByText('예제에만 입고했습니다.').waitFor();
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(x=>x.startsWith('industry-v1.')))).length),1);
  assert.deepEqual(errors,[]);
  console.log('산업단지 · 발주 보상 · 오스캔 · 예비차 · 입고 · 회수 통과');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1})
