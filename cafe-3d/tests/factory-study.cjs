// 공개 가이드와 서브모듈에서 생성한 원문 60개 및 면접 문답을 대조한다.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path');
const site='https://ryucho7.github.io',live=process.argv.includes('--live');
const data=require('../../smart-factory/lessons.json');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage({viewport:{width:320,height:740}});
  page.setDefaultTimeout(12000);
  if(!live)await page.route(site+'/**',r=>{
    const name=new URL(r.request().url()).pathname;
    return r.fulfill({path:path.join(process.env.CITY_PREVIEW,name.endsWith('/')?name+'index.html':name)});
  });
  for(const qa of [false,true]){
    await page.goto(site+'/smart-factory/guide.html'+(qa?'?view=qa':''));
    await page.waitForSelector('article');
    for(const project of data){
      await page.locator('#projects a[href="#'+project.slug+'"]').click();
      await page.locator('h1').filter({hasText:project.name}).waitFor();
      assert.equal(await page.locator('article').count(),12);
      assert.equal(await page.locator('.question').count(),24);
      if(!qa){
        assert.deepEqual(await page.locator('pre').allTextContents(),project.sources.map(s=>s.code));
        assert.deepEqual(await page.locator('article a').evaluateAll(list=>list.map(e=>e.href)),project.sources.map(s=>s.url));
        await page.locator('summary').first().click();
      }
      await page.locator('.question summary').first().click();await page.waitForSelector('.question[open] p');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.fill('#q','ZZZ없는질문');assert.equal(await page.locator('article').count(),0);
      await page.fill('#q','');
    }
  }
  console.log('모바일 가이드 60단계 · 코드 원문 60개 · 면접 120쌍 · 검색 통과');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,150));process.exitCode=1})
