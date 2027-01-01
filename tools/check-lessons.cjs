// 외부 API와 분리한 Chrome에서 모든 단계의 발췌문, 화면 폭, 문제, 예제, 진도를 대조한다.
'use strict';
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {lessons,revisions}=require('../lessons/31~105단계_코드와_해설.json');
Object.assign(lessons,require('../lessons/15~30단계_코드와_해설.json'));
const guides=require('../lessons/15~105단계_구현_이유와_실행_순서.json');
const labs=require('../lessons/15~105단계_상황별_실습.json');
const root=path.resolve(process.argv[2]),base='https://preview.invalid';
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const errors=[],page=await browser.newPage(),$=s=>page.locator(s);
    page.setDefaultTimeout(5000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>{
      const u=new URL(r.request().url()),file=path.join(root,u.pathname);
      if(u.origin!==base||!file.startsWith(root+path.sep)||!fs.existsSync(file)||r.request().method()!=='GET'){
        errors.push(u.pathname);return r.abort();
      }
      return r.fulfill({path:file});
    });
    await page.goto(base+'/direct.html');
    await $('footer a[href="./lessons/31.html"]').click();
    assert.equal(await $('#jump').inputValue(),'31');
    await page.goto(base+'/study.html');
    await $('#s15 input').check();
    assert.equal(await $('a[href^="./lessons/"]').count(),91);
    await $('#s31 .links a').first().click();
    await $('#done').check();
    await page.goBack();
    await page.waitForFunction(()=>document.querySelector('#s31 input')?.checked);
    assert(await $('#s15 input').isChecked() && await $('#s31 input').isChecked());
    await $('#s31 .links a').first().click();
    await $('main footer a').last().click();
    assert.equal(await $('#jump').inputValue(),'32');
    await $('.toolbar .menu').evaluate(b=>{if(b.offsetWidth)b.click()});
    await $('#jump').selectOption('105');
    await page.waitForURL('**/lessons/105.html');
    await $('main footer a').last().click();
    assert(await $('#s31 input').isChecked());
    // 각 단계의 모든 링크가 게시 대상에 있으며, 표시 및 복사하는 코드가 원문과 같은지 검사한다.
    // 코드 원문을 실은 72단계와 보충 예제 3단계 모두 질문 번호, 제목, 난이도, 코드가 일치해야 한다.
    await page.goto(base+'/interview.html');
    const bank=await page.evaluate(()=>JSON.parse(document.querySelector('#bank').textContent));
    // 14단계 끝에서 예매, 운영, 공동 매장을 지나 마지막 장까지 끊김 없이 읽는다.
    for(let n=1;n<=14;n++){
      await page.goto(base+'/order-study/'+String(n).padStart(2,'0')+'.html');
      assert.equal(await $('#jump option').count(),105);
      assert.equal(await $('#jump').inputValue(),String(n));
      if(n===1){
        await $('#done').check();
        await page.reload();
        assert(await $('#done').isChecked());
        await $('#done').uncheck();
      }
      assert.equal(await $('footer .primary').getAttribute('href'),n===14?'../lessons/15.html':String(n+1).padStart(2,'0')+'.html');
    }
    for(let n=15;n<=105;n++){
      const doc=lessons[n];
      await page.goto(base+'/lessons/'+n+'.html');
      assert.equal(await $('footer .primary').getAttribute('href'),n===105?'../study.html':(n+1)+'.html');
      assert.equal(await $('.choices button').count(),2);
      assert.equal(await $('.result:visible strong').innerText(),labs[n].cases[0].flow[2]);
      await $('.choices button').last().click();
      assert.equal(await $('.result:visible strong').innerText(),labs[n].cases[1].flow[2]);
      await $('#practice summary').click();
      assert.equal(await $('#practice details div').innerText(),labs[n].check);
      assert.equal(await $('.quiz details').count(),2);
      assert.equal(await $('#nav [aria-current]').getAttribute('href'),n+'.html');
      // 줄 번호, 실행 순서, 코드 본문을 모두 대조한다. 테스트가 앞서고 함수가 뒤에 오는 설명도 있다.
      const guide=guides[n];
      assert.equal(await $('.flow-jump').getAttribute('href'),'#flow');
      assert.equal(await $('#flow>p').textContent(),guide.reason);
      assert.equal(await $('#flow dt').textContent(),guide.term);
      const chunks=await $('#steps li').evaluateAll(list=>list.map(li=>({
        title:li.querySelector('h3').lastChild.textContent,
        text:li.querySelector('p').textContent,
        lines:[...li.querySelectorAll('.line')].map(el=>[Number(el.dataset.number),el.textContent])
      })));
      assert.deepEqual(chunks,guide.steps.map(({part,title,text,fromLine,toLine})=>{
        const p=doc.parts[part-1],start=p.start||1;
        const lines=p.code.split('\n').slice(fromLine-start,toLine-start+1).map((line,i)=>[fromLine+i,line]);
        return {title,text,lines};
      }),n+'단계 코드 해설');
      assert.equal(await $('#steps details[open]').count(),guide.steps.length);
      if([15,31,63,96,105].includes(n)){
        await $('#toggleSteps').press('Enter');
        assert.equal(await $('#steps details[open]').count(),0);
        await $('#steps summary').first().press('Enter');
        assert.equal(await $('#steps details[open]').count(),1);
        await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
        assert.equal(await $('#steps details[open]').count(),guide.steps.length);
        await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
        assert.equal(await $('#steps details[open]').count(),1);
        await $('#toggleSteps').click();
        assert.equal(await $('#steps details[open]').count(),guide.steps.length);
      }
      const refs=await $('.interviews a').evaluateAll(ls=>ls.map(a=>[Number(a.hash.slice(2)),a.textContent]));
      // 단계별 대표 문항은 한 개, 실무 문항을 포함한 전체 연결은 질문 은행과 일치해야 한다.
      if(n>=31)assert.equal(refs.filter(([id])=>bank.collections['31-105'].includes(id)).length,1);
      if(n>=31)assert.deepEqual(refs.map(([id])=>id).sort((a,b)=>a-b),
        Object.keys(bank.stages).filter(id=>bank.stages[id]===n).map(Number));
      if(n<31)assert.deepEqual(refs.map(([id])=>id).sort((a,b)=>a-b),
        Object.values(bank.earlyPages).find(x=>x.label===n+'단계').ids.sort((a,b)=>a-b));
      for(const [id,text] of refs){
        const q=bank.questions[id-1];
        if(n>=31)assert.equal(bank.stages[id],n);
        assert(text.endsWith(q[2]) && text.includes(Object.keys(bank.levels).find(k=>bank.levels[k].includes(id))));
        if(n>=31&&id>180)assert.deepEqual(q.slice(8).map(k=>bank.refs[k].code).sort(),doc.parts.map(p=>p.code).sort());
      }
      assert.equal(await $('#jump').inputValue(),String(n));
      assert.equal(await $('#jump option').count(),105);
      assert.deepEqual(await $('code').allTextContents(),doc.parts.map(p=>p.code));
      assert.equal(await $('#done').count(),doc.result?0:1);
      const links=await $('a').evaluateAll(els=>els.map(a=>a.href));
      for(const href of links){
        const u=new URL(href);
        if(u.origin===base)assert(fs.existsSync(path.join(root,u.pathname,u.pathname.endsWith('/')?'index.html':'')),href);
        else if(href!=='https://ryucho7.github.io/ticketflow/guide.html#s'+n)assert.equal(u.origin,'https://github.com');
      }
      if(doc.result){
        await $('#run').click();
        assert((await $('#output').textContent()).endsWith(JSON.stringify(doc.result)));
      }else for(const p of doc.parts){
        const end=p.start+p.code.split('\n').length-1;
        assert(links.includes('https://github.com/Ryucho7/'+p.repo+'/blob/'+(p.rev||revisions[p.repo])+'/'+p.path.split('/').map(encodeURIComponent).join('/')+'#L'+p.start+'-L'+end));
      }
      assert(await $('#reason').isHidden());
      for(const correct of [false,true]){
        await page.evaluate(ok=>document.querySelector('[data-answer="'+ok+'"]').click(),correct);
        assert.equal(await $('#feedback').textContent(),correct?'정답입니다.':'다시 생각해 보세요.');
        assert(await $('#reason').isVisible());
      }
      for(const width of [1360,390,320]){
        await page.setViewportSize({width,height:820});
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
          [...document.querySelectorAll('pre,.line')].every(el=>el.scrollWidth<=el.clientWidth+1)),n+'단계 '+width+'px');
      }
    }
    await $('#done').press('Space');
    await $('.progress a').click();
    assert.deepEqual(await $('article input:checked').evaluateAll(els=>els.map(b=>b.value)),['15','31','105']);
    assert.deepEqual(errors,[]);
    console.log('학습서 91편 · 코드 182곳 · 실행 순서와 원본 행 대조 · 비교 실습 91개 · 복습 91문제 · 예제 실행 3건 · 링크와 진도 · 1360/390/320px 통과');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
