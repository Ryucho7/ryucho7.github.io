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
  await p.goto(site+'/cafe-3d/');await p.waitForSelector('#track',{state:'hidden'});
  const issues=[];
  for(const [width,height] of [[320,640],[360,740],[375,812],[390,844],[468,800],[480,766],[568,320],[640,360],[671,375],[741,380],[768,900],[1024,768],[1101,780],[1261,840],[1320,830]]){
    await p.setViewportSize({width,height});
    const overlap=await p.evaluate(()=>{
      const a=document.querySelector('#retailStore').getBoundingClientRect();
      const errors=[...document.querySelectorAll('#financeStore,#techBlog,#hqStore,#dcStore,#cityStore,#industryStore,#routeStore,header h1,header a,.tools,#streetSwitch,#dev,#serviceDock button,main nav')].filter(e=>{
        const b=e.getBoundingClientRect();return b.width&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
      }).map(e=>e.id||e.tagName);
      if(a.left<0||a.right>innerWidth||a.height<48)errors.push('bounds');
      return errors;
    });
    if(overlap.length)issues.push([width,overlap]);
    if([320,390,640,768,1320].includes(width))await shot(width+'home');
  }
  if(issues.length)console.log(issues);
  await p.click('#retailStore');
  await expect('흰우유');await p.waitForTimeout(500);await shot('desk');
  await p.setViewportSize({width:390,height:844});await p.waitForTimeout(350);await shot('phone');
  await p.setViewportSize({width:1320,height:830});
  const input=f.getByRole('searchbox');await input.fill('000');await hit('바코드 스캔');await msg('13자리');
  await input.fill('2000000000015');await hit('바코드 스캔');await msg('상품 담기');await expect('카트 1개');
  await hit('행사 상품 8개 담기');await expect('12,600원');
  await tab(2);await expect('6,400원');await hit('가입하고 2,000 P 받기');await msg('회원 혜택');
  await tab(3);await hit('포인트 전액 사용');await msg('포인트 선택');await expect('10,600원');
  await hit('바람 도서관');await msg('수령 방법 변경');
  await hit('승인 거절 실습');await msg('승인 거절');await expect('50,000원');
  await hit('응답 유실 실습');await msg('결과 미확인');await shot('lost');
  await hit('영수증 #1 전표 조회');await msg('전표 확인 완료');await expect('39,400원');
  await expect('106 P');await expect('10,388원');await hit('배송 지도');
  const route=f.frameLocator('#delivery');
  for(const stage of ['픽업 완료','배달 중','도착 완료']){
    const button=route.getByRole('button',{name:stage+' 처리'});
    await button.waitFor();
    if(stage==='픽업 완료')await shot('route');
    await button.click();
  }
  await route.getByText('도착 완료',{exact:true}).waitFor();
  await p.click('#leaveHQ');await p.click('#financeStore');await tab(3);
  await expect('39,400원');await f.getByText(/대형마트 · 10,600원/).first().waitFor();
  await p.click('#leaveHQ');await p.click('#cityStore');await expect('마트 구매 혜택');
  await hit('차량 입차');await expect('내 차');await hit('15분 경과');await expect('+15분');
  await hit('15분 경과');await expect('+30분');await expect('예상 주차료0원');await hit('출차 정산');await expect('출차 완료');
  await p.click('#leaveHQ');await p.click('#hqStore');await p.click('#enterHQ');
  await p.locator('#retailStatus').filter({hasText:'12,600원'}).waitFor();await shot('hq');
  await p.click('#retailOpen');await expect('흰우유');await tab(3);
  await hit('전체 가맹점 정산');await expect('금융센터 지급 예정0원');
  await f.locator('[data-op="return"]').first().click();await msg('반품 완료 · 0원');await expect('39,400원');
  await f.locator('[data-op="return"]').first().click();await msg('반품 완료 · 3,000원');await expect('42,400원');
  await p.click('#leaveHQ');await p.click('#cityStore');await expect('최근 정산0원');
  await p.click('#leaveHQ');await p.click('#retailStore');await expect('흰우유');
  await hit('흰우유 1L 담기');await msg('상품 담기');
  await f.getByRole('spinbutton').fill('3100');await hit('판매가 변경');await msg('상품 가격 변경');
  await tab(4);await hit('가격표 동기화');await msg('가격표 동기화');
  await hit('오차 감지');await msg('실사 필요');await hit('과거 신호');await msg('과거 센서값 무시');
  await hit('실사 확인');await msg('실사 일치');await hit('창고에서 보충');await msg('매대 보충 8개');
  await tab(5);await hit('제육 1팩');await hit('2시간 경과');await msg('폐기 5개');
  await hit('순한맛 1봉');await hit('LOT 2A 격리');await msg('해당 LOT 격리');
  await hit('LOT 2B 격리');await f.getByText('회수 격리',{exact:true}).nth(1).waitFor();
  await tab(4);await hit('생산 및 검사');await msg('생산 검사 통과');await hit('입고 확정');await msg('창고 입고 완료');
  await shot('shelf');
  for(const [width,height] of [[320,640],[390,844],[568,320],[768,940]]){
    await p.setViewportSize({width,height});
    for(let i=1;i<=5;i++){
      await tab(i);
      assert.ok(await f.locator('body').evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'본문 너비 '+width+' 구역 '+i);
    }
  }
  assert.deepEqual(issues,[]);
  console.log('전 구역, 15개 크기, 응답 유실·반품·정산·가상 배송·주차·본사·매입과 기한 검증 통과');
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,690));process.exitCode=1})
