// 로컬 파일을 읽거나 공개 주소를 가로채 합성 응답만 전달한다. 실제 서버 전송은 모두 막는다.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const home='https://ryucho7.github.io';
const entry=home+'/cafe-3d/';
const routeUrl='https://gdwnnq5393.execute-api.ap-southeast-2.amazonaws.com/demo/v1/order';
const files=['index.html','cafe.css','three.js','scene.js','app.js','street.js','trace-source.js','trace.js','street.css','actors.js','shops.js','qr.js','guest.js'];
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

(async()=>{
  const browser=await chromium.launch({channel:process.env.CAFE_BROWSER||'chrome',args:['--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
    const errors=[],unexpected=[],orders=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(5500);
    const responses=[];
    await p.route('**/*',async route=>{
      const req=route.request(),url=req.url();
      if(url.startsWith('file:'))return route.continue();
      if(url===entry)return route.fulfill({path:path.join(root,'index.html')});
      if(files.some(f=>url===entry+f))return route.fulfill({path:path.join(root,url.slice(entry.length))});
      if(url===home+'/PretendardVariable.woff2')return route.fulfill({path:path.resolve(root,'../PretendardVariable.woff2')});
      if(url===routeUrl&&req.method()==='POST'&&responses.length){
        const {status=200,json,delay=0}=responses.shift();
        orders.push({body:req.postDataJSON(),visit:req.headers()['x-visit']});
        await wait(delay);
        if(status===0)return route.abort('failed');
        return route.fulfill({status,json:json||{},headers:{'Access-Control-Allow-Origin':home}});
      }
      unexpected.push(req.method()+' '+new URL(url).pathname);return route.abort();
    });
    const click=id=>p.locator('#'+id).click();
    const read=id=>p.locator('#'+id).innerText();
    const expectText=async(id,s)=>p.waitForFunction(([i,v])=>document.getElementById(i).textContent.includes(v),[id,s]);
    const send=async s=>{await click('send');await expectText('message',s)};
    const close=async()=>{await p.keyboard.press('Escape');await p.waitForSelector('dialog',{state:'hidden'})};
    const file=pathToFileURL(path.join(root,'index.html')).href;
    await p.goto(file);
    await p.waitForFunction(()=>document.querySelector('canvas').width>300);
    assert.equal(await p.isVisible('#fallback'),false);
    // 고양이를 누르는 동작과 회전을 분리한다.
    await p.mouse.click(650,530);
    await p.waitForSelector('dialog[open]');
    await close();
    await p.mouse.move(650,530);await p.mouse.down();await p.mouse.move(820,500,{steps:4});await p.mouse.up();
    assert.equal(await p.isVisible('dialog'),false);
    await click('outside');
    await click('order');
    await send('알림이 오지');
    assert.equal(await read('stored'),'매장 접수 1건');
    await send('한 건');
    assert.equal(await read('attempt'),'전송 2회');
    await click('send');
    await p.waitForFunction(()=>document.getElementById('counter').ariaPressed==='true');
    await click('sales');assert.equal(await read('total'),'7,000원');
    await click('hold');await expectText('answer','0원');
    await close();assert.equal(await p.evaluate(()=>document.activeElement.id),'sales');
    await click('order');await click('next');
    await click('minus');assert.equal(await p.isDisabled('#minus'),true);
    await click('lose');await send('접수됐어요');await close();
    await click('sales');assert.equal(await read('total'),'10,500원');await close();
    assert.equal(orders.length,0);
    // 작은 화면에서도 버튼이 잘리지 않고 키보드 복귀와 수량 상한이 유지되는지 확인한다.
    for(const [width,height] of [[320,640],[390,844],[768,1024],[1024,768],[1440,900]]){
      await p.setViewportSize({width,height});
      assert.equal(await p.evaluate(()=>[...document.querySelectorAll('main button')].filter(b=>b.offsetWidth).every(b=>{
        const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+.5&&r.top>=0&&r.bottom<=innerHeight+.5;
      })),true,'조작 영역 '+width);
      await click('order');
      assert.equal(await p.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth),true);
      await close();assert.equal(await p.evaluate(()=>document.activeElement.id),'order');
    }
    console.log('로컬 · 3D 클릭/드래그, 주문, 마감, 5개 화면 크기, 포커스 통과');
    // 서비스 주소도 브라우저에서 모두 가로챈다. 정상 저장 뒤 알림 유실, 요청 중 추가 클릭, 동일 번호 재전송을 검증한다.
    await p.goto(entry);
    await click('order');
    for(let i=0;i<8;i++)await click('plus');
    assert.equal(await p.isDisabled('#plus'),true);
    responses.push({delay:450,json:{created:true,orders:1,amount:35000}},{json:{created:false,orders:1,amount:35000}});
    await p.evaluate(()=>{const send=document.getElementById('send');send.click();send.click()});
    await expectText('message','알림이 오지');
    assert.equal(orders.length,1);
    assert.equal(await p.isDisabled('#minus'),true);
    await send('한 건');
    assert.equal(orders.length,2);
    assert.equal(JSON.stringify(orders[0])===JSON.stringify(orders[1]),true);
    assert.equal(orders[0].body.cups,10);
    assert.match(orders[0].body.id,/^[a-f0-9-]{36}$/);
    assert.equal(/^[a-f0-9]{64}$/.test(orders[0].visit),true);
    await click('next');
    // 실제 통신 실패와 불완전한 응답은 매출에 포함하거나 자동으로 다시 보내지 않는다.
    responses.push({status:0},{json:{created:true}},{status:429},{status:409});
    await send('응답을 확인하지');
    assert.equal(await read('stored'),'매장 접수 미확정');
    await close();await click('sales');assert.equal(await read('total'),'35,000원');await close();
    await click('order');await send('응답을 확인하지');await send('응답을 확인하지');
    await expectText('explain','한도');await send('더 보낼 수');
    assert.equal(orders.length,6);
    assert.equal(new Set(orders.slice(2).map(o=>o.body.id)).size,1);
    await click('send');
    responses.push({status:0});
    await send('응답을 확인하지');
    await p.evaluate(()=>{const first=Date.now();Date.now=()=>first+29*60000});
    await send('더 보낼 수');assert.equal(orders.length,7);
    assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
    console.log('합성 API · 중복 클릭, 같은 번호, 10잔 상한, 통신 오류, 잘못된 응답, 429/409, 29분 경계 통과');
  }finally{await browser.close()}
})().catch(error=>{console.error(error.message);process.exitCode=1});
