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
    // 기존 54문제에서 저장한 완료·복습·마지막 위치가 같은 질문에 남아야 한다.
    await page.evaluate(()=>localStorage.setItem('ryucho7:interview:29:v1',
      JSON.stringify({active:53,done:[0,53],saved:[5]})));
    await page.goto(base+'/interview.html');
    assert.match(await page.title(),/255문제/);
    assert.match(page.url(),/#q54$/);
    assert.match(await page.innerText('#title'),/조회가 계속/);
    assert.equal(await page.innerText('#count'),'연습 완료 2 / 255');
    assert.equal(await page.innerText('#saved'),'다시 보기 1');
    assert.equal(await page.getAttribute('#done','aria-pressed'),'true');
    await page.locator('#next').press('Enter');
    assert.match(page.url(),/#q55$/);
    await page.selectOption('#group',{label:'GitHub Actions · 30단계 (6)'});
    assert.equal(await page.locator('#list button').count(),6);
    await page.click('#practice');
    assert(await page.isHidden('#answer'));
    await page.click('#reveal');
    assert(await page.isVisible('#answer'));
    await page.click('#study');
    for(let n=55;n<=60;n++){
      assert.equal(new URL(page.url()).hash,'#q'+n);
      assert.equal(await page.getAttribute('#lesson','href'),'./direct.html');
      assert.equal(await page.getAttribute('#article','href'),'./blog/actions/');
      assert.equal(await page.isVisible('#runLog'),n<=56);
      assert.match(await page.getAttribute('#source','href'),/\/blob\/[a-f0-9]{40}\/.+#L\d+-L\d+$/);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(n<60)await page.click('#next');
    }
    await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
    assert.equal(await page.locator('#paper section').count(),6);
    // 주제를 바꿔도 이전 장애 기록이 남지 않고 각 문항이 원글의 해당 절을 가리켜야 한다.
    await page.selectOption('#group',{label:'기술 블로그 · 운영 사례 (13)'});
    const posts=['approval','approval','settings','settings','pages','pages','receipts',
      'deployment','deployment','redis','migration','migration','migration'];
    assert.equal(await page.locator('#list button').count(),posts.length);
    for(const [offset,slug] of posts.entries()){
      assert.equal(new URL(page.url()).hash,'#q'+(61+offset));
      assert(await page.isHidden('#runLog') && await page.isHidden('#lesson'));
      assert(await page.isVisible('#article'));
      const url=new URL(await page.getAttribute('#article','href'),base);
      assert.equal(url.href,base+'/blog/'+slug+'/'+url.hash);
      assert.match(url.hash,/^#part-\d+$/);
      assert(fs.readFileSync(path.join(root,'blog',slug,'index.html'),'utf8').includes('id="'+url.hash.slice(1)+'"'));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(offset+1<posts.length)await page.click('#next');
    }
    await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
    assert.equal(await page.locator('#paper section').count(),posts.length);
    // 기존 73번 다음부터 장애 대응 문항을 열고 꼬리질문·근거 코드와 인쇄 범위를 확인한다.
    await page.selectOption('#group',{label:'OrderFlow · 장애 대응과 설계 (7)'});
    assert.equal(await page.locator('#list button').count(),7);
    for(let n=74;n<=80;n++){
      assert.equal(new URL(page.url()).hash,'#q'+n);
      assert.match(await page.innerText('#challenge'),/\?$/);
      assert((await page.innerText('#reply')).trim().length>0);
      assert(await page.isHidden('#article') && await page.isHidden('#runLog'));
      for(const link of ['#source','#extra']){
        assert.match(await page.getAttribute(link,'href'),/\/orderflow\/blob\/[a-f0-9]{40}\/.+#L\d+-L\d+$/);
      }
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(n<80)await page.click('#next');
    }
    await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
    assert.equal(await page.locator('#paper section').count(),7);
    await page.goto(base+'/interview.html#q6');
    assert.equal(await page.getAttribute('#mark','aria-pressed'),'true');
    assert(await page.isHidden('#article'));
    assert.deepEqual(errors,[]);
    console.log('비상 사이트 3D 모의 모드, 기술 블로그, 2D, 30단계 네 가지 판단, 면접 255문제와 기존 진도 호환 통과');
  }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,600));process.exitCode=1});
