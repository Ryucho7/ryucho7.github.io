// 실제 연결도와 합성 처리 기록을 사용한다. 서버 요청 없이 중복 재생과 미확인 정산의 강조를 검증한다.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright');
const file=name=>path.resolve(__dirname,'..',name);
(async()=>{
  const browser=await chromium.launch({channel:process.env.CAFE_BROWSER||'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:850}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>r.abort());
    await page.setContent(fs.readFileSync(file('index.html'),'utf8').replace(/<script .*?<\/script>/g,''));
    for(const name of ['cafe.css','street.css'])await page.addStyleTag({path:file(name)});
    for(const name of ['shops.js','guest.js','trace-source.js','trace.js'])await page.addScriptTag({path:file(name)});
    await page.evaluate(()=>{
      const $=id=>document.getElementById(id);
      $('debug').hidden=false;$('ticket').hidden=$('ledger').hidden=true;$('panel').showModal();
      const map=mountFlowMap($('tracePane'));
      // 테스트 키가 응답에 실려도 허용된 업무 필드만 노출해야 한다.
      window.apiStep=step=>{
        const points=Array.from({length:step+1},(_,i)=>({
          action:i?'step'+i:'order',at:10000+i,
          stored:{step:i,delivered_ms:null,id:'hidden-key',amount:4200,start_ms:1798560000000},
          api:{target:'orders',request:i?{type:'advance',step:i-1}:{type:'order',id:'hidden-key',items:[0,1,0,0,0,0]},
            response:{number:101,created:true,token:'hidden-key'}}
        }));
        map.update('manual',{number:101,channel:'qr',shop:0,qty:1,sum:4200,auto:false,step},
          {web:true,spring:true,connected:true},step,{points,settlement:'waiting'},false,false);
      };
      // 이 테스트는 실제 주문 처리기 대신 기록만 전달한다.
      const order={number:101,channel:'qr',qty:1,sum:4200,auto:true};
      window.show=(stage,settlement='waiting',table=false)=>{
        const actions=table?['wait','call','seat','menu','occupied','order','step1']:['menu','order'];
        const receipt=table?{...order,seat:4,number:201,channel:'table',auto:false}:order;
        map.update(table?'b':'a',receipt,{spring:true},stage,{points:actions.map(action=>({action})),
          settlement,sale:{fee:126,net:4074}},false,false);
      };
      map.update('',null,{spring:true},0,null,false,false);
    });
    const replay=page.locator('#flowReplay'),used=page.locator('[data-route].used');
    const routes=()=>used.evaluateAll(list=>list.map(el=>el.dataset.route));
    assert.ok(await replay.isDisabled());
    await page.evaluate(()=>show(0));
    assert.deepEqual(await routes(),['menu','order','display']);
    assert.equal(await page.locator('.parcel').evaluateAll(list=>list.flatMap(el=>el.getAnimations()).length),1);
    await replay.click();
    await page.evaluate(()=>show(0));
    assert.equal(await page.locator('.moving').count(),0);
    // 정산 결과가 미확인인데 금액이 남아 있더라도 성공 경로를 표시하면 안 된다.
    await page.evaluate(()=>show(3,'unverified'));
    assert.ok(!(await routes()).includes('sale'));
    await replay.click();
    await page.evaluate(()=>show(3,'confirmed'));
    assert.ok(await page.locator('[data-route=sale].moving').count());
    assert.match(await page.innerText('.flowReadout'),/4,074원/);
    await replay.press('Enter');
    await replay.press('Enter');
    assert.match(await page.innerText('.flowReadout'),/재생/);
    // 재생 중 다른 주문이 들어오면 직전 주문의 대기열과 강조가 함께 사라져야 한다.
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.evaluate(()=>show(1,'waiting',true));
    assert.deepEqual(await routes(),['menu','visit','order','display']);
    assert.equal(await page.locator('[data-route=visit].moving').count(),1);
    assert.equal(await page.locator('#flowMap').evaluate(el=>el.getAnimations({subtree:true}).length),0);
    await replay.click();
    assert.match(await page.innerText('.flowReadout'),/POS 직접 처리 · 201번/);
    await page.evaluate(()=>apiStep(0));
    await page.locator('[data-node=order]').press('Enter');
    assert.equal(await page.innerText('#apiPath'),'StreetOrders.apply');
    assert.doesNotMatch(await page.innerText('#flowApi'),/hidden-key/);
    // API를 열어 둔 상태에서 최신 전이가 도착하면 발췌 구간과 행이 함께 바뀐다.
    await page.locator('#apiInspect').press('Enter');
    assert.match(await page.innerText('#proofSource'),/insert into street.receipt/);
    assert.doesNotMatch(await page.innerText('#proofValues'),/hidden-key/);
    await page.evaluate(()=>apiStep(1));
    assert.equal(JSON.parse(await page.innerText('#apiRequest')).step,0);
    assert.match(await page.innerText('#proofSource'),/update street.receipt set step/);
    assert.match(await page.innerText('#proofValues'),/step\s*1/);
    assert.match(await page.innerText('#proofValues'),/NULL/);
    await page.selectOption('#apiPick','order');
    await page.evaluate(()=>apiStep(2));
    assert.equal(JSON.parse(await page.innerText('#apiRequest')).type,'order');
    assert.match(await page.innerText('#proofValues'),/step\s*0/);
    for(const width of [1024,861,768,375,320]){
      await page.setViewportSize({width,height:812});
      assert.ok(await page.locator('#panel,#flowProof,.proofScroll,#proofValues,#flowApi,.apiFields pre').evaluateAll(
        list=>list.every(el=>el.scrollWidth<=el.clientWidth)),width+'px 가로 넘침');
      await page.locator('.proofHead button').press('Enter');
      assert.ok(await page.locator('#flowMap,[data-node],.flowReadout').evaluateAll(
        list=>list.every(el=>el.scrollWidth<=el.clientWidth)),width+'px 연결도 가로 넘침');
      assert.ok(await page.locator('[data-node] strong').evaluateAll(list=>list.every(el=>el.clientHeight<28)),width+'px 이름 잘림');
      await page.locator('#apiInspect').press('Enter');
    }
    await page.locator('.proofHead button').press('Enter');
    await page.locator('#apiBack').press('Enter');
    assert.equal(await page.locator('[data-node=order]').evaluate(el=>document.activeElement===el),true);
    assert.deepEqual(errors,[]);
    console.log('연결도 · QR/테이블 분기, 정산 확인, 중복 방지, 키보드 재생, 주문 전환, 동작 줄이기, 320~1280px 통과');
  }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
