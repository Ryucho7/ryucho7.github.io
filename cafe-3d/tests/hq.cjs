// 공개 AWS의 새 모의 장부로만 실습한다. 상점가 주문은 전송하지 않고 세션 값은 출력하지 않는다.
'use strict';
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const site='https://ryucho7.github.io',preview=process.env.CITY_PREVIEW,live=process.argv.includes('--live');
if(!live&&!preview)throw Error('tools/pages.sh 결과 폴더를 CITY_PREVIEW로 지정하거나 --live를 사용하세요.');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try{
    for(const width of [1366,390]){
      const touch=width<600,height=touch?844:840;
      const page=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch,reducedMotion:touch?'reduce':'no-preference'});
      const errors=[],calls=[];
      page.setDefaultTimeout(24000);
      if(!live)await page.route(site+'/**',route=>{
        const name=new URL(route.request().url()).pathname;
        return route.fulfill({path:path.join(preview,name.endsWith('/')?name+'index.html':name)});
      });
      page.on('pageerror',e=>errors.push(e.message.slice(0,90)));
      page.on('response',r=>{
        const url=new URL(r.url());
        if(url.pathname==='/city/v1'&&r.request().method()==='POST')calls.push(r.request().postDataJSON().action);
        if(r.status()>=400)errors.push([url.pathname,r.status()]);
      });
      const url=site+(touch?'/cafe-3d/?hq=1':'/');
      await page.goto(url);
      if(!touch){
        await page.click('#bistroStore');
        await page.click('#counter');
        await page.click('#hqStore');
      }
      await page.waitForSelector('#enterHQ');
      assert.equal(await page.isVisible('#order'),false);
      assert.equal(await page.getAttribute('#hqFrame','src'),null);
      if(touch)await page.tap('#enterHQ');
      else{
        // 실제 3D 유리문과 드래그 판정을 구분한다.
        await page.waitForTimeout(1650);
        await page.mouse.move(width/2,height*.61);await page.mouse.down();
        await page.mouse.move(width/2+35,height*.61,{steps:4});await page.mouse.up();
        assert.equal(await page.isVisible('#hqRoom'),false);
        await page.mouse.click(width/2,height*.61);
      }
      await page.waitForSelector('#hqReport');
      await page.click('#showLabs');
      await page.waitForSelector('#hqFrame');
      const frame=page.frame({url:/\/flow-city\/office\.html/});
      assert.ok(frame);
      const checkWidth=async()=>assert.ok(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      const tab=async slug=>{
        await frame.click('nav a[href="#'+slug+'"]');
        await frame.waitForSelector('nav a[href="#'+slug+'"][aria-current]');
        assert.equal(await frame.getAttribute('#projectSource','href'),'https://github.com/Ryucho7/'+slug+'flow');
        assert.equal(await frame.getAttribute('#learnGuide','href'),slug+'/guide.html');
        assert.equal(await frame.getAttribute('#learnInterview','href'),'interview.html?project='+slug);
        assert.equal(await frame.getAttribute('#learnGuide','target'),'_blank');
        await checkWidth();
      };
      async function action(name){
        const response=page.waitForResponse(r=>r.url().endsWith('/city/v1')&&r.request().method()==='POST'&&r.request().postDataJSON().action===name);
        await frame.locator('[data-action="'+name+'"]').first().click();
        const result=await response;
        assert.equal(result.status(),200);
        await result.finished();await frame.waitForFunction(()=>!busy);await checkWidth();
      }
      await frame.waitForSelector('[data-action=offline]');
      await tab('sync');
      await action('offline');await action('price');await action('sell');await action('lost');await action('online');
      assert.match(await frame.innerText('#evidence'),/이전 가격 반영/);
      await tab('stock');await action('reserve');await action('cancel');
      await tab('traffic');await action('enter');await action('enter');
      assert.match(await frame.innerText('#msg'),/1번/);
      await tab('search');await frame.fill('#query','ㅇㅁㄹ');await frame.press('#query','Enter');
      await frame.locator('#suggest').filter({hasText:'아이스 아메리카노'}).waitFor();
      await tab('deploy');await action('fault');
      await frame.locator('#evidence').filter({hasText:'자동 복귀'}).waitFor();
      await frame.click('summary');
      await frame.locator('#code').filter({hasText:'class CityHandler'}).waitFor();
      await checkWidth();
      if(touch)await page.tap('#leaveHQ');else await page.keyboard.press('Escape');
      await page.waitForSelector('body:not([data-hq]) #order');
      assert.equal(page.url(),url);
      assert.equal(await page.getAttribute(touch?'#cafeStore':'#bistroStore','aria-pressed'),'true');
      assert.equal(await page.getAttribute(touch?'#outside':'#counter','aria-pressed'),'true');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'hqStore');
      await page.click('#hqStore');await page.click('#enterHQ');
      await frame.waitForSelector('nav a[href="#deploy"][aria-current]');
      await frame.locator('#evidence').filter({hasText:'자동 복귀'}).waitFor();
      assert.equal(calls.filter(a=>a==='open').length,1);
      assert.equal(calls.filter(a=>a==='fault').length,1);
      assert.deepEqual(errors,[]);
      console.log(live?'live':'preview',width,'본사 입퇴장, 5개 실습, 학습 링크, 복귀 및 재입장 통과',calls.length);
      await page.close();
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
