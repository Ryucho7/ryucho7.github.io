// 로컬에서 만든 비상 사이트만 사용한다. 주문 API와 외부 네트워크를 차단한 채 화면을 점검한다.
'use strict';
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]),base='https://preview.invalid';
const errors=[];
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({reducedMotion:'reduce'});
    page.setDefaultTimeout(10000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.origin!==base||request.method()!=='GET'){
        errors.push('외부 요청 '+url.origin);
        return route.abort();
      }
      const file=path.join(root,url.pathname+(url.pathname.endsWith('/')?'index.html':''));
      if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){
        errors.push('누락 '+url.pathname);
        return route.abort();
      }
      return route.fulfill({path:file});
    });
    await page.goto(base+'/');
    await page.waitForSelector('canvas#world');
    assert.equal(await page.evaluate(()=>!!window.StreetCloud),false);
    await page.locator('#techBlog').click();
    await page.waitForURL(base+'/blog/');
    await page.goto(base+'/');
    await page.locator('#classicHome').click();
    await page.waitForURL(base+'/classic.html');
    await page.locator('a[href="./direct.html"]').click();
    await page.waitForURL(base+'/direct.html');
    for(const width of [1360,768,390,320]){
      await page.setViewportSize({width,height:850});
      const buttons=page.locator('.choices button');
      for(const [i,label] of ['비상 주소로 배포','직전 버전으로 복구','재전송을 보류','덮어쓰기 중단'].entries()){
        await buttons.nth(i).press('Enter');
        assert.equal(await page.locator('#decision').innerText(),label);
        assert.equal(await page.locator('[aria-pressed=true]').count(),1);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
          [...document.querySelectorAll('.choices button')].every(b=>b.offsetHeight>=48)));
      }
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.screenshot({path:path.join(root,'..','..','check-'+width+'.jpg'),quality:80});
    }
    await page.goto(base+'/interview.html');
    assert.match(await page.title(),/54문제/);
    assert.deepEqual(errors,[]);
    console.log('비상 사이트 3D 모의 모드, 기술 블로그, 2D, 30단계 네 가지 판단, 면접 자료 통과');
  }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,600));process.exitCode=1});
