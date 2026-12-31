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
  await p.goto(site+'/cafe-3d/');await p.waitForSelector('#track',{state:'hidden'});
  for(const [width,height] of [[320,640],[360,740],[375,812],[390,844],[468,800],[480,766],[568,320],[640,360],[671,375],[741,380],[768,900],[1024,768],[1101,780],[1320,830]]){
    await p.setViewportSize({width,height});
    const overlap=await p.evaluate(()=>{
      const a=document.querySelector('#financeStore').getBoundingClientRect();
      return [...document.querySelectorAll('#cityStore,#industryStore,#routeStore,header h1,header a,.tools,#streetSwitch,#dev,#serviceDock button,main nav')].filter(e=>{
        const b=e.getBoundingClientRect();return b.width&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
      }).map(e=>e.id||e.tagName);
    });
    assert.deepEqual(overlap,[],width+'px 버튼 겹침');
    if([320,390,640,1320].includes(width))await shot(width+'home');
  }
  await p.click('#financeStore');

  await expect('300,000원');await shot('desk');
  await hit('저축 계좌 개설');await msg('저축 계좌 개설');await hit('저축하기');await expect('290,000원');
  await hit('현금 입금');await expect('300,000원');await hit('현금 출금');await expect('290,000원');
  await tab(2);await hit('응답 유실 실습');await msg('결과 미확인');await hit('수취 전표 조회');await msg('송금 완료');await expect('280,000원');
  await hit('거절·반환 실습');await msg('거절 · 반환 완료');await expect('280,000원');
  await hit('15분 뒤 송금');await msg('예약 대기');await hit('15분 경과');await expect('270,000원');
  await tab(5);await hit('12만 원 심사 실습');await expect('심사 보류1건');await shot('review');
  await hit('반려');await msg('심사 반려');await expect('심사 보류0건');
  await tab(3);await expect('50,000원');await hit('지갑 충전');await expect('60,000원');
  await hit('결제 QR 발급');await msg('실습 QR 발급');
  const qr=f.locator('#scanCode'),token=await qr.inputValue();
  await qr.fill(token+'0');await hit('QR 결제 확인');await msg('스캔값 불일치');await expect('60,000원');
  await qr.fill(token);await hit('QR 결제 확인');await expect('50,000원');
  await hit('QR 결제 확인');await msg('중복 결제 차단');await expect('100 P');await shot('qr');
  await tab(4);await hit('100원 차이 실습');await expect('대사 차이100원');await hit('정산 실행');await msg('지급 보류');
  await hit('대사표 다시 조회');await expect('대사 차이0원');await hit('정산 실행');await expect('누적 순지급9,800원');
  await tab(3);await hit('가상 환불');await expect('60,000원');await expect('0 P');
  const store=await ctx.newPage();await store.goto(site+'/cafe-3d/');await store.waitForSelector('#track',{state:'hidden'});
  await store.click('#visit');await store.click('[data-plus="0"]');await store.click('#checkout');
  await expect('56,500원');await expect('35 P');
  await tab(4);await expect('지급 예정3,430원');await hit('정산 실행');await expect('누적 순지급3,430원');await shot('clear');
  await store.goto(site+'/?hq=live');await store.locator('#financeStatus').filter({hasText:'누적 순지급 3,430원'}).waitFor();
  await tab(3);await hit('가상 환불');await expect('60,000원');
  await store.locator('#financeStatus').filter({hasText:'누적 순지급 0원'}).waitFor();
  await store.locator('#hqAmount').filter({hasText:'3,500원'}).waitFor();
  await hit('예제 사용');await expect('34,460원');await hit('내 장부 보기');await expect('60,000원');
  for(const [width,height] of [[320,640],[390,844],[640,360],[1024,768]]){
    await p.setViewportSize({width,height});await tab(1);await p.waitForTimeout(300);
    assert.ok(await f.locator('body').evaluate(el=>el.scrollWidth<=innerWidth));await shot(width+'bank');
  }
  console.log('입출금·저축·송금 대조 및 보상·예약과 심사·QR 중복·지급 보류·주문 환불과 본사 동기화 통과');
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,690));process.exitCode=1})
