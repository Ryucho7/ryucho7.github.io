// 가상 자금만 사용하는 공개판에서 주문 원장과 금융 전표의 연결을 대조한다.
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
    if(new URL(r.url()).pathname==='/finance/v1'&&r.method()==='POST'){
      const data=r.postDataJSON();
      assert.deepEqual(Object.keys(data).sort(),['action','city','events','lots','orders','power','tickets']);
      for(const rows of [data.orders,data.lots,data.tickets])assert.ok(rows.every(row=>row.every(Number.isSafeInteger)));
      for(const [k,a,b] of data.events)assert.ok(/^[a-z]+$/.test(k)&&Number.isSafeInteger(a)&&Number.isSafeInteger(b));
    }
  });
  const shot=async n=>{if(process.env.CITY_EVIDENCE)await p.screenshot({path:path.join(process.env.CITY_EVIDENCE,'m'+n+'.jpg')})};
  const f=p.frameLocator('#industryFrame');
  const expect=async t=>f.locator('#output').filter({hasText:t}).waitFor();
  const msg=async t=>f.locator('#notice').filter({hasText:t}).waitFor();
  const hit=async name=>f.getByRole('button',{name,exact:true}).click();
  const tab=async n=>f.locator('#floors button').nth(n-1).click();
  // 기존 앱의 예매 상태 응답만 대체한다. 합성 방문 키를 실서버에 보내지 않는다.
  let state='PAID',checks=0;
  await ctx.route('https://qufdg3s0ej.execute-api.ap-southeast-2.amazonaws.com/**',route=>{
    const r=route.request(),headers={'access-control-allow-origin':site,'access-control-allow-headers':'X-Visit'};
    if(r.method()==='OPTIONS')return route.fulfill({status:204,headers});
    assert.equal(r.method(),'GET');assert.equal(new URL(r.url()).pathname,'/api/mine');checks++;
    if(state==='down')return route.fulfill({status:503,headers,body:''});
    return route.fulfill({headers,json:[{id:'demo-booking',state,amount:18000,expires:new Date(Date.now()+900000).toISOString()}]});
  });
  await p.goto(site+'/?city=live');await expect('주차 가능');
  await hit('차량 입차');await expect('1번 주차면');await hit('15분 경과');await expect('500원');
  await hit('출차 정산');await expect('출차 완료');
  await p.goto(site+'/?factory=live');await expect('매장 잔량');await hit('생산 시작');await expect('가동 중');
  await p.evaluate(()=>sessionStorage.setItem('ticketflow.visit.v1','a'.repeat(64)));
  await p.goto(site+'/?finance=live');await expect('31,500원');await tab(4);
  await f.locator('#records').filter({hasText:'도시 주차·충전 누계500원'}).waitFor();
  assert.match(await f.locator('#records').textContent(),/공장 전력비[1-9]/);
  await hit('정산 실행');await expect('누적 순지급18,130원');
  state='down';await p.reload();await expect('31,500원');await tab(3);await f.locator('#records').filter({hasText:'예매 조회 보류'}).waitFor();
  state='CANCELLED';await p.reload();await expect('49,500원');await tab(4);await expect('누적 순지급490원');
  assert.ok(checks>=3);
  console.log('주차 500원, 공장 비용, 합성 예매·조회 보류·취소와 지급 조정 확인');
  await tab(1);
  const other=await ctx.newPage();await other.goto(site+'/?finance=live');
  const g=other.frameLocator('#industryFrame');await g.locator('#output').filter({hasText:'49,500원'}).waitFor();
  // 같은 버전에서 동시에 출금을 시작하고 두 요청이 모두 계산된 뒤 응답을 돌려준다.
  let release,count=0;
  const both=new Promise(r=>release=r);
  await ctx.route('https://d38zjpgny4.execute-api.ap-southeast-2.amazonaws.com/finance/v1',async route=>{
    const r=route.request();
    if(r.method()==='POST'&&r.postDataJSON().action?.[0]==='withdraw'){
      count++;if(count===2)release();
      await Promise.race([both,new Promise(r=>setTimeout(r,5000))]);
    }
    await route.continue();
  });
  await Promise.all([hit('현금 출금'),g.getByRole('button',{name:'현금 출금'}).click()]);
  await expect('290,000원');await g.locator('#output').filter({hasText:'290,000원'}).waitFor();assert.equal(count,2);
  await p.reload();await expect('290,000원');
  await p.emulateMedia({reducedMotion:'no-preference'});await p.waitForTimeout(1300);
  const snap=()=>p.screenshot({clip:{x:30,y:360,width:565,height:224}});
  const first=await snap();await p.waitForTimeout(1300);assert.ok(!first.equals(await snap()));await shot('motion');
  console.log('동일 장부 두 창의 동시 출금 1회 반영, 3D 창구 애니메이션 통과');
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,690));process.exitCode=1})
