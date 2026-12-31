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
    if(name.startsWith('/deliveryflow/')&&!process.env.CITY_EVIDENCE)return r.continue();
    if(name.startsWith('/deliveryflow/'))return r.fulfill({path:path.join(process.env.CITY_EVIDENCE,'delivery-preview',name.endsWith('/')?'index.html':name.slice(14))});
    if(name.startsWith('/ticketflow/'))return r.continue();
    return r.fulfill({path:path.join(preview,name.endsWith('/')?name+'index.html':name)});
  });
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>{console.log(e.message.slice(0,90));errors.push(e.name)});
  p.on('request',r=>{
    if(new URL(r.url()).pathname==='/retail/v1'&&r.method()==='POST'){
      const data=r.postDataJSON();
      if(data.book){
        assert.deepEqual(Object.keys(data).sort(),['book','command','log','rush']);
        assert.deepEqual(Object.keys(data.book).sort(),['action','city','events','lots','orders','power','tickets']);
        for(const rows of [data.book.orders,data.book.lots,data.book.tickets])assert.ok(rows.every(row=>row.every(Number.isSafeInteger)));
        for(const [offset,k,...values] of data.log)assert.ok(/^[a-z]+$/.test(k)&&[offset,...values].every(Number.isSafeInteger));
      }else assert.deepEqual(Object.keys(data).sort(),['bonus','city']);
    }
    if(new URL(r.url()).pathname==='/finance/v1'&&r.method()==='POST'){
      const data=r.postDataJSON();
      assert.deepEqual(Object.keys(data).sort(),['action','city','events','lots','orders','power','tickets']);
      for(const rows of [data.orders,data.lots,data.tickets])assert.ok(rows.every(row=>row.every(Number.isSafeInteger)));
      for(const [k,a,b] of data.events)assert.ok(/^[a-z]+$/.test(k)&&Number.isSafeInteger(a)&&Number.isSafeInteger(b));
    }
  });
  const shot=async n=>{if(process.env.CITY_EVIDENCE)await p.screenshot({path:path.join(process.env.CITY_EVIDENCE,'r'+n+'.jpg')})};
  const f=p.frameLocator('#industryFrame');
  const expect=async t=>f.locator('#output').filter({hasText:t}).waitFor();
  const msg=async t=>f.locator('#notice').filter({hasText:t}).waitFor();
  const hit=async name=>f.getByRole('button',{name,exact:true}).click();
  const tab=async n=>f.locator('#floors button').nth(n-1).click();
  await p.goto(site+'/?retail=live');await expect('흰우유');await hit('행사 상품 8개 담기');await expect('12,600원');
  await tab(3);
  const other=await ctx.newPage();await other.goto(site+'/?retail=live');
  const g=other.frameLocator('#industryFrame');
  await g.locator('#output').filter({hasText:'12,600원'}).waitFor();await g.locator('#floors button').nth(2).click();
  // 두 탭에서 같은 승인을 요청해도 저장되는 승인은 한 건이다.
  let release,count=0;
  const both=new Promise(r=>release=r);
  await ctx.route('https://afvdxkyccg.execute-api.ap-southeast-2.amazonaws.com/retail/v1',async route=>{
    const r=route.request();
    if(r.method()==='POST'&&r.postDataJSON().command?.[0]==='pay'){
      count++;if(count===2)release();
      await Promise.race([both,new Promise(r=>setTimeout(r,5000))]);
    }
    await route.continue();
  });
  await Promise.all([hit('12,600원 결제'),g.getByRole('button',{name:'12,600원 결제'}).click()]);
  await expect('37,400원');await g.locator('#output').filter({hasText:'37,400원'}).waitFor();assert.equal(count,2);
  await other.goto(site+'/?finance=live');await g.locator('#output').filter({hasText:'37,400원'}).waitFor();
  await f.locator('[data-op=return]').first().click();
  await msg('반품 완료 · 0원');await f.locator('[data-op=return]').first().click();
  await g.locator('#output').filter({hasText:'40,400원'}).waitFor();
  console.log('두 탭 동시 결제 한 건, 반품 후 금융센터 자동 반영 확인');
  await tab(5);await hit('순한맛 1봉');await hit('LOT 2A 격리');await msg('해당 LOT 격리');
  await hit('LOT 2B 격리');await f.getByText('회수 격리',{exact:true}).nth(1).waitFor();await tab(4);await expect('발주 #1');
  await other.goto(site+'/?factory=live');
  await g.getByRole('button',{name:'마트 생산 검사'}).first().click();
  await g.locator('#retailSupply').filter({hasText:'생산 검사 통과'}).waitFor();
  await f.getByRole('button',{name:'입고 확정'}).waitFor();
  await other.goto(site+'/?industry=live');
  await g.getByRole('button',{name:'마트 입고 확정'}).first().click();
  await g.locator('#retailSupply').filter({hasText:'창고 입고 완료'}).waitFor();
  await f.getByRole('button',{name:'발주량 확인 및 주문'}).waitFor();
  await hit('창고에서 보충');await msg('매대 보충');
  await p.reload();await expect('흰우유');await tab(3);await expect('40,400원');
  console.log('마트 발주 → 공장 검사 → 산업단지 입고 → 매대 보충 및 전표 재생 확인');
  await p.goto(site+'/retail/#checkout');await p.getByRole('button',{name:'행사 상품 8개 담기'}).click();
  await p.locator('#output').filter({hasText:'50,000원'}).waitFor();
  await p.getByRole('button',{name:'12,600원 결제'}).click();await p.locator('#output').filter({hasText:'37,400원'}).waitFor();
  await p.goto(site+'/?retail=live');await expect('흰우유');await tab(3);await expect('40,400원');
  console.log('독립 예제와 상점가 결제 격리 확인');
  await tab(1);await f.locator('.product').nth(4).locator('button').first().click();
  await f.getByRole('spinbutton').fill('50000');await hit('판매가 변경');await msg('상품 가격 변경');
  await tab(4);await hit('가격표 동기화');await msg('가격표 동기화');await tab(1);
  await hit('하우스 250g 담기');await expect('카트 1개');await hit('하우스 250g 담기');await expect('카트 2개');
  await tab(3);await hit('계좌');await msg('결제 수단 변경');await hit('100,000원 결제');await expect('RiskFlow 합성 점수');
  await other.goto(site+'/?finance=live');await g.locator('#floors button').nth(4).click();
  await g.locator('#records').filter({hasText:'대형마트 별도 심사'}).waitFor();
  await hit('반려');await msg('결제 반려');await expect('40,400원');
  console.log('금융센터 심사 보류 연계 및 잔액 유지 확인');
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,690));process.exitCode=1})
