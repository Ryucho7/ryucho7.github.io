// 본사와 매장은 같은 체험 장부를 열고 QR 손님만 별도 브라우저에서 주문한다. 주소와 인증값은 기록하지 않는다.
'use strict';
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const site='https://ryucho7.github.io',preview=process.env.CITY_PREVIEW,live=process.argv.includes('--live');
if(!live&&!preview)throw Error('tools/pages.sh 결과 폴더를 CITY_PREVIEW로 지정하거나 --live를 사용하세요.');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try{
    const errors=[];
    async function session(){
      const context=await browser.newContext({viewport:{width:1366,height:900},reducedMotion:'reduce'});
      context.setDefaultTimeout(18000);
      context.on('page',page=>page.on('pageerror',e=>errors.push(e.name)));
      if(!live)await context.route(site+'/**',r=>{
        const name=new URL(r.request().url()).pathname;
        return r.fulfill({path:path.join(preview,name.endsWith('/')?name+'index.html':name)});
      });
      return context;
    }
    const staff=await session(),hq=await staff.newPage();
    const count=async n=>hq.waitForFunction(n=>document.querySelectorAll('#hqReceipts article').length===n,n);
    const check=async (selector,value)=>hq.waitForFunction(([s,v])=>document.querySelector(s)?.textContent===v,[selector,value]);
    const stock=async (name,value)=>assert.equal(await hq.locator('#hqItems tr').filter({hasText:name}).locator('td:last-child').textContent(),value);
    const capture=async tag=>{
      if(process.env.CITY_EVIDENCE)await hq.screenshot({path:path.join(process.env.CITY_EVIDENCE,(live?'live-':'preview-')+tag+'.jpg'),quality:88});
    };
    await hq.goto(site+'/cafe-3d/?hq=live');
    await check('#hqAmount','0원');
    const popup=staff.waitForEvent('page');
    await hq.click('#hqWindow');
    const store=await popup;
    await hq.locator('#hqReport').evaluate(el=>el.scrollTop=0);
    await store.waitForSelector('#track',{state:'hidden'});
    const click=id=>store.click('#'+id),act=a=>store.click('[data-act="'+a+'"]');
    async function cart(page,...slots){
      for(const slot of slots)await page.click('[data-plus="'+slot+'"]');
      await page.click('#checkout');
    }
    // 첫 응답을 잃은 상황에서 같은 번호로 확인해도 접수와 차감은 한 번이다.
    await click('order');await click('send');
    await store.locator('#message').filter({hasText:'알림이 오지'}).waitFor();
    await click('send');await store.locator('#message').filter({hasText:'한 건'}).waitFor();await click('close');
    await count(1);await check('#hqAmount','7,000원');await stock('원두','864g');
    await click('visit');await cart(store,1,5);await count(2);
    await check('#hqAmount','17,100원');await stock('원두','846g');await stock('우유','3,420mL');await stock('딸기 케이크','15조각');
    console.log('카운터 동일 번호 재전송과 카페 키오스크 확인');
    await click('bistroStore');await click('manager');await act('mode');
    await store.locator('[data-act=mode][data-key="1"]').waitFor();
    await act('cart');await cart(store,0,1);await count(3);
    await check('#hqAmount','41,100원');await stock('파스타면','2,800g');
    await click('manager');
    for(const label of ['제조 시작','호출하기','전달 완료']){
      await store.locator('[data-act=advance]').filter({hasText:label}).click();
    }
    await hq.waitForFunction(()=>document.querySelector('#hqTotals div+div span')?.textContent==='전달 완료 24,000원');
    await click('officeClose');await click('visit');
    await act('wait');await act('call');await store.locator('[data-act=seat]').first().click();
    await act('table');await cart(store,2,5);await count(4);
    await check('#hqAmount','57,500원');await stock('달걀','38개');await stock('딸기 케이크','11조각');
    console.log('식당 POS 수동 전달과 테이블오더 확인');
    await click('manager');await store.click('#officeTabs [data-tab=qr]');
    const link=await store.locator('#officeMain a[href*="guest.html"]').getAttribute('href');
    const other=await session(),guest=await other.newPage();
    await guest.goto(link);await cart(guest,4,4);await guest.waitForSelector('.pickup strong');
    assert.equal(await guest.locator('#hqRoom').count(),0);
    await count(5);await check('#hqAmount','65,500원');await stock('레몬청','1,080mL');
    assert.match(await hq.innerText('#hqRecent'),/QR 주문/);
    await hq.click('#stockCafe');await stock('원두','846g');await stock('딸기 케이크','15조각');
    await hq.click('#stockBistro');
    await hq.locator('#hqReport').evaluate(el=>el.scrollTop=0);
    await capture('desk');
    for(const [width,height] of [[375,812],[320,640],[844,390],[768,1024],[1366,900]]){
      await hq.setViewportSize({width,height});
      await hq.waitForTimeout(220);
      assert.ok(await hq.evaluate(()=>['#hqReport','#hqRoom','.hqViews'].every(s=>{
        const el=document.querySelector(s);return el.scrollWidth<=el.clientWidth+1;
      })),String(width));
      if(width===375)await capture('mobile');
    }
    console.log('QR 손님 주문 및 5개 화면 크기 확인');
    // 조회만 중단한 뒤 마지막 확인 값 유지와 새로고침 복원을 확인한다.
    await hq.route('**/street/v1',r=>r.abort());
    await hq.locator('#hqState.stale').waitFor();await check('#hqAmount','65,500원');
    await hq.unroute('**/street/v1');await check('#hqState','실시간 연결');
    await hq.reload();await count(5);await check('#hqAmount','65,500원');await stock('레몬청','1,080mL');
    const isolated=await other.newPage();
    await isolated.goto(site+'/cafe-3d/?hq=live');
    await isolated.waitForSelector('#hqAmount');
    assert.equal(await isolated.innerText('#hqAmount'),'0원');
    assert.deepEqual(errors,[]);
    console.log(live?'live':'preview','장부 격리, 조회 중단·복원, 재입장, 모의 주문 5건 65,500원 검증 통과');
  }finally{await browser.close()}
})().catch(e=>{console.error(e.message.replace(/https?:[^\s]+/g,'[주소 생략]').slice(0,350),e.stack.split('\n').filter(s=>s.includes('hq-live.cjs:')).slice(-2));process.exitCode=1});
