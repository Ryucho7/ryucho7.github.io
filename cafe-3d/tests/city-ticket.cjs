// TicketFlow의 읽기 응답만 합성한다. 예매·결제·취소 요청을 외부로 보내지 않는다.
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

  let state='PAID',reads=0;
  await ctx.route('https://qufdg3s0ej.execute-api.ap-southeast-2.amazonaws.com/**',route=>{
    const r=route.request(),headers={'access-control-allow-origin':site,'access-control-allow-headers':'X-Visit'};
    if(r.method()==='OPTIONS')return route.fulfill({status:204,headers});
    assert.equal(r.method(),'GET');assert.equal(new URL(r.url()).pathname,'/api/mine');
    reads++;
    if(state==='down')return route.fulfill({status:503,headers,body:''});
    return route.fulfill({headers,json:[{id:'synthetic',concert:'SUMMER',seats:['A1','A2'],state:state==='old'?'PAID':state,
      expires:new Date(Date.now()+(state==='old'?-60000:900000)).toISOString()}]});
  });
  await p.goto(site+'/?city=live');
  const f=p.frameLocator('#industryFrame');
  const expect=async t=>f.locator('#output').filter({hasText:t}).waitFor();
  const hit=async name=>f.getByRole('button',{name,exact:true}).click();
  await expect('주차 가능');
  await p.evaluate(()=>sessionStorage.setItem('ticketflow.visit.v1','a'.repeat(64)));
  await hit('공연 시작');await expect('공연 단계 변경');
  await f.locator('#floors button').nth(3).click();
  await hit('내 예매 확인');await hit('SUMMER · A1 QR 발급');
  await f.locator('#scan').waitFor();
  state='down';await hit('QR 입장 확인');await expect('확인 대기1건');
  state='PAID';await hit('QR 입장 확인');await expect('입장 승인');
  await hit('QR 입장 확인');await expect('중복 입장 차단');
  const old=await f.locator('#scan').inputValue();
  await hit('SUMMER · A2 QR 발급');
  await f.locator('#ticketMessage').filter({hasText:'좌석 QR 발급'}).waitFor();
  assert.notEqual(await f.locator('#scan').inputValue(),old);
  state='old';await hit('QR 입장 확인');await expect('기한 만료');
  state='CANCELLED';await hit('QR 입장 확인');await expect('예매 취소 또는 미결제');
  await expect('입장 완료1명');assert.equal(reads,6);
  console.log('합성 예매 2석, 조회 중단·재검표·중복·만료·취소 통과');
  await hit('공연 쿠폰 실습');
  await f.frameLocator('#partner').getByRole('button',{name:'내 쿠폰 신청'}).waitFor();
  await hit('관제실로 돌아가기');await expect('선착순 쿠폰');
  console.log('TrafficFlow 발급 집계 수신');
  const d=await ctx.newPage();await d.goto(site+'/?dc=live');
  const choice=d.frameLocator('#dcFrame').locator('#choices button[aria-pressed=true]');
  await choice.filter({hasText:'요청 폭주'}).waitFor();
  await hit('공연 종료');await expect('공연 단계 변경');
  await choice.filter({hasText:'정상'}).waitFor();
  assert.deepEqual(errors,[]);
  console.log('GatewayFlow 공연 시작 및 종료 반영');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,520));process.exitCode=1})
