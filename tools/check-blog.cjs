// 실제 공개 묶음을 Chrome에서 연다. 외부 프로젝트의 동작이나 실거래를 발생시키지 않는다.
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const posts=require('./blog-catalog.cjs'),trials=require('../blog/replay.js');
const root=path.resolve(process.argv[2]),origin='https://preview.invalid',errors=[];
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const context=await browser.newContext({reducedMotion:'reduce'});
    await context.route('**/*',route=>{
      const url=new URL(route.request().url()),file=path.join(root,url.pathname+(url.pathname.endsWith('/')?'index.html':''));
      if(url.origin!==origin||!file.startsWith(root+path.sep)||!fs.existsSync(file)){
        errors.push(url.href);return route.abort();
      }
      return route.fulfill({path:file});
    });
    // 기존 문단과 앵커는 새 연습 영역 위에서 보존해야 한다.
    const page=await context.newPage();
    page.setDefaultTimeout(4000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
    const go=part=>page.goto(origin+'/blog/'+part);
    const width=async w=>{
      await page.setViewportSize({width:w,height:850});
      await page.evaluate(()=>document.fonts.ready);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),page.url()+' '+w);
    };
    const shot=async n=>{if(process.argv[3])await page.screenshot({path:path.join(process.argv[3],n+'.png')})};
    const count=async n=>assert.equal(await page.locator('.entries li:visible').count(),n);
    await go('');
    // 기본 favicon.ico가 없는 Pages에서도 목록·글·면접에 같은 공개 아이콘을 쓴다.
    const checkIcon=async()=>assert.equal(await page.locator('link[rel=icon]').evaluate(el=>el.href),origin+'/together/cat.svg');
    assert(fs.existsSync(path.join(root,'together/cat.svg')));
    await checkIcon();
    await count(32);
    for(const w of [320,390,768,1280]){await width(w);if([390,1280].includes(w))await shot('home'+w)}
    await page.keyboard.press('Tab');
    assert(await page.locator('.skip').evaluate(el=>el===document.activeElement));
    await page.locator('#recent').click();await count(24);
    await page.reload();await count(24);
    await page.locator('#recent').click();await count(32);
    const search=page.getByRole('searchbox'),tag=page.getByRole('combobox');
    for(const category of new Set(posts.map(p=>p.category))){
      await page.getByRole('button',{name:category,exact:true}).click();
      await count(posts.filter(p=>p.category===category).length);
    }
    await page.locator('#clear').click();
    assert(await search.evaluate(el=>el===document.activeElement));
    for(const t of new Set(posts.flatMap(p=>p.tags))){
      await tag.selectOption(t);
      await count(posts.filter(p=>p.tags.includes(t)).length);
    }
    await tag.selectOption('Kafka');
    await page.getByRole('button',{name:'분산 시스템'}).click();
    await search.fill('kAfKa 발행');
    await count(1);
    await page.reload();await count(1);
    await page.locator('.story:visible').click();
    assert(page.url().endsWith('/outbox/'));
    await page.goBack();await count(1);
    await search.fill('없는결과xyz');await count(0);
    assert(await page.locator('#empty').isVisible());
    await page.locator('#clear').click();await count(32);
    await page.locator('.tags a').filter({hasText:'#Redis'}).first().click();
    await count(1);
    let charts=0;
    for(const p of posts){
      await go(p.slug+'/');
      await checkIcon();
      assert.equal(await page.locator('h1').count(),1);
      // 보강한 글은 모의 실습과 별개로 소스 발췌, 재현 명령, 해당 실험의 공개 기록이 있어야 한다.
      if(p.i>=8){
        assert.equal(await page.locator('h2#run').count(),1,p.slug);
        assert(await page.locator('.prose > pre code.language-powershell').count()>0,p.slug);
        assert(await page.locator('.prose > pre code:is(.language-java,.language-python,.language-javascript)').count()>0,p.slug);
        const record=page.locator('.prose > p a[href*="/tools/experiments/"][href*=".json#L"]');
        assert.equal(await record.count(),1,p.slug);
        const link=new URL(await record.getAttribute('href'));
        const evidence=fs.readFileSync(path.join(__dirname,'experiments','실험결과.json'),'utf8');
        assert.equal(evidence.split('\n')[Number(link.hash.slice(2))-1].trim(),'"'+(p.i+1)+'": {',p.slug);
        assert(await page.locator('.prose > p a[href*="#L"][href*="-L"]').count()>0,p.slug);
      }
      const broken=await page.evaluate(()=>[...document.querySelectorAll('a[href^="#"]')].filter(a=>!document.getElementById(a.hash.slice(1))).map(a=>a.hash));
      assert.deepEqual(broken,[],p.slug);
      assert.equal(await page.locator('.further nav a').count(),2);
      assert.equal(await page.locator('a[href$="#q'+p.q+'"]').count(),1);
      assert.equal(await page.locator('.practice a[href*="github.com"]').count()>=1,true);
      if(p.i>=23&&p.i<31)assert.equal(await page.locator('.practice a[href*="blog-cases.cjs#L"]').count(),1);
      for(const n of p.related)assert(fs.existsSync(path.join(root,'blog',posts[n].slug,'index.html')));
      if(!/^(orderflow|ticketflow)\//.test(p.lab[1])){
        const file=p.lab[1].split('#')[0];
        assert(fs.existsSync(path.join(root,file,file.endsWith('/')?'index.html':'')),file);
      }
      for(const w of [320,390,1280])await width(w);
      await page.locator('a.try').click();
      const actions=page.locator('.trial button');
      await actions.last().focus();await page.keyboard.press('Enter');
      assert.deepEqual(await page.locator('.trial li').allTextContents(),trials[p.slug][3](true));
      assert.notDeepEqual(trials[p.slug][3](true),trials[p.slug][3](false));
      if(p.slug==='load')await shot('chart');
      await width(390);await actions.first().click();
      if(p.slug==='ack')await shot('trial');
      assert.deepEqual(await page.locator('.trial li').allTextContents(),trials[p.slug][3](false));
      charts+=await page.locator('figure.chart').count();
    }
    assert.equal(charts,7);
    assert.equal(trials.duplicates[3](true)[2],'충돌 격리 · 누계 3,000원');
    assert.equal(trials.cdc[3](true)[2],'43 환불 반영 후 15,000원');
    assert.equal(trials.balance[3](true)[2],'기초 잔액과 원장 차이 0원');
    await go('ack/');
    await page.locator('.practice a[href*="interview"]').click();
    await page.waitForURL('**/interview.html#q78');
    await page.locator('#title').filter({hasText:'POS가 중복 주문 방지를 지원하지 않는다면'}).waitFor();
    await checkIcon();
    for(const p of posts){
      await page.goto(origin+'/interview.html#q'+p.q);
      await page.waitForFunction(q=>{
        const question=JSON.parse(document.getElementById('bank').textContent).questions[q-1][2];
        return document.getElementById('title').textContent.includes(question);
      },p.q);
    }
    const nojs=await browser.newContext({javaScriptEnabled:false});
    await nojs.route('**/*',r=>{
      const f=new URL(r.request().url()).pathname;
      return r.fulfill({path:path.join(root,f+(f.endsWith('/')?'index.html':''))});
    });
    const plain=await nojs.newPage();
    await plain.goto(origin+'/blog/');assert.equal(await plain.locator('.story').count(),32);
    await plain.goto(origin+'/blog/approval/');assert(await plain.locator('#run').isVisible());
    assert.deepEqual(errors,[]);
    console.log('블로그 32편, 실습 64조건, 그래프 '+charts+'개, 필터·링크·키보드·모바일·JS 비활성 확인');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
