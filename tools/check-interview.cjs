// 정적 게시본에서 진도 호환, 전체 문답, 난이도 교집합과 학습 자료 왕복을 검사한다.
'use strict';
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]),origin='https://preview.invalid';
const key='ryucho7:interview:29:v1', errors=[];
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage({reducedMotion:'reduce'});
    page.setDefaultTimeout(5000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      const file=path.join(root,url.pathname+(url.pathname.endsWith('/')?'index.html':''));
      if(url.origin!==origin||route.request().method()!=='GET'||!file.startsWith(root+path.sep)||!fs.existsSync(file)){
        errors.push(url.pathname);return route.abort();
      }
      return route.fulfill({path:file});
    });
    const goto=part=>page.goto(origin+part);
    const widthCheck=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),page.url());
    await goto('/interview.html');
    await page.evaluate(k=>localStorage.setItem(k,JSON.stringify({active:79,saved:[5,79],done:[0,79]})),key);
    await goto('/interview.html');
    assert.match(page.url(),/#q80$/);
    assert.equal(await page.innerText('#count'),'연습 완료 2 / 300');
    for(const id of ['#done','#mark'])assert.equal(await page.getAttribute(id,'aria-pressed'),'true');
    const {questions,levels,refs,studies,glossary}=await page.evaluate(()=>JSON.parse(document.querySelector('#bank').textContent));
    assert.equal(questions.length,300);
    assert.equal(new Set(questions.map(q=>q[2])).size,300);
    assert.deepEqual(Object.keys(levels),['입문','기초','중급','고급','심화']);
    assert.deepEqual(Object.values(levels).flat().sort((a,b)=>a-b),questions.map((_,i)=>i+1));
    // 초보자 풀이가 빠지거나 다른 문항의 꼬리 질문을 재사용하면 실패한다.
    assert.equal(Object.keys(studies).length,questions.length);
    assert.equal(new Set(questions.flatMap((q,i)=>[q[6],studies[i+1].question]).map(t=>t.trim())).size,questions.length*2);
    for(const [i,q] of questions.entries()){
      const note=studies[i+1],src=refs[q[8]];
      assert([glossary[note.term],note.scenario,note.hint,note.question,note.reply,refs[q[9]].code].every(t=>t?.trim()),'Q'+(i+1));
      assert(Number.isInteger(note.line)&&src.code.split('\n')[note.line-src.lo]?.trim(),'Q'+(i+1)+' 코드 행');
      if(src.example)assert(note.comparison?.trim()&&refs[note.project]?.code);
      assert((src.example?refs[note.project]:src).rev);
      assert(q.slice(1,8).every(s=>s.trim()));
      assert(refs[q[8]].code && (refs[q[9]].rev||refs[q[9]].example));
    }
    // 인쇄, 문제 이동, 무작위 선택은 필터 밖으로 나가지 않아야 한다.
    for(const [name,nums] of Object.entries(levels)){
      await page.selectOption('#level',name);
      assert.equal(await page.locator('#list button').count(),nums.length);
      await page.click('#shuffle');
      assert(nums.includes(Number(new URL(page.url()).hash.slice(2))));
      await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
      assert.equal(await page.locator('#paper section').count(),nums.length);
      assert.equal(await page.locator('#paper section h3').filter({hasText:/^꼬리 질문/}).count(),2*nums.length);
      assert(await page.locator('#paper section b:first-child').evaluateAll((els,n)=>els.every(el=>el.textContent.includes(n)),name));
    }
    await page.selectOption('#group','1');
    await page.fill('#search','승인');
    assert(await page.locator('#list button').count()>0);
    await page.click('[data-filter=save]');
    assert(await page.isVisible('#empty'));
    await page.click('#showAll');
    assert.equal(await page.locator('#list button').count(),300);
    await page.click('#practice');
    assert(await page.isHidden('#answer'));
    await page.click('#reveal');
    assert(await page.isVisible('#answer'));
    // 말하기 연습에서는 모범 답변을 본 뒤에도 꼬리 답변을 직접 열 수 있어야 한다.
    assert.equal(await page.locator('.follow[open]').count(),0);
    await page.locator('.follow summary').last().press('Enter');
    assert(await page.isVisible('#response'));
    await page.click('#study');
    assert.equal(await page.locator('.follow[open]').count(),2);
    // 300개 문항을 실제 선택해 렌더링 정보와 참조 경로가 해당 문항의 값인지 대조한다.
    const links=await page.evaluate(()=>{
      const bank=JSON.parse(document.querySelector('#bank').textContent),links=new Set();
      for(const [i,q] of bank.questions.entries()){
        document.querySelectorAll('#list button')[i].click();
        for(const [j,id] of ['topic','title','short','one','two','challenge','reply'].entries()){
          if(document.getElementById(id).textContent!==q[j+1])throw Error(i+' '+id);
        }
        const note=bank.studies[i+1],{term,scenario,question,reply,line,hint,project}=note;
        const details={term,meaning:bank.glossary[term],scenario,further:question,response:reply,highlightHint:line+'행 · '+hint};
        for(const [id,value] of Object.entries(details)){
          if(document.getElementById(id).textContent!==value)throw Error('Q'+(i+1)+' '+id);
        }
        if(document.querySelector('#snippet .focusLine i')?.textContent!==String(line))throw Error('Q'+(i+1)+' 강조 행');
        if(document.getElementById('projectCase').hidden!==!project)throw Error('Q'+(i+1)+' 비교 코드');
        for(const [id,key] of [['snippet',q[8]],['pairedCode',q[9]],['projectCode',project]]){
          const rows=[...document.querySelectorAll('#'+id+' span')].map(s=>s.lastChild.textContent.trimEnd());
          const code=key?bank.refs[key].code.split('\n').map(s=>s.trimEnd()):[];
          if(rows.join('\n')!==code.join('\n'))throw Error('Q'+(i+1)+' '+id);
        }
        for(const id of ['lesson','article','stageDetail']){
          const a=document.getElementById(id);
          if(!a.hidden)links.add(a.href);
        }
      }
      return [...links];
    });
    for(const item of links){
      const u=new URL(item), file=path.join(root,u.pathname+(u.pathname.endsWith('/')?'index.html':''));
      assert(fs.existsSync(file),file);
      if(u.hash)assert(fs.readFileSync(file,'utf8').includes('id="'+u.hash.slice(1)+'"'),item);
    }
    for(const width of [1360,900,390,320]){
      await page.setViewportSize({width,height:850});
      await goto('/interview.html#q160');
      await widthCheck();
      assert.match(await page.innerText('#category'),/심화/);
      await page.selectOption('#level','입문');
      await page.locator('#list button').first().press('Enter');
      assert(await page.locator('#title').evaluate(e=>e===document.activeElement));
      await page.evaluate(()=>location.hash='q81');
      await page.waitForFunction(()=>document.querySelector('#category').textContent.startsWith('Q81'));
      assert.equal(await page.inputValue('#level'),'');
      await page.click('#lesson');
      await page.waitForURL('**/order-study/02.html');
      await widthCheck();
      await page.click('.interview');
      await page.waitForURL('**/interview.html#q81');
      await page.getByRole('link',{name:'OrderFlow'}).click();
      await page.waitForURL('**/order-study/index.html');
      await widthCheck();
      const lessons=await page.locator('a.lesson').evaluateAll(els=>els.map(a=>a.pathname));
      assert.equal(new Set(lessons).size,29);
      if(width===390||width===1360)for(const lesson of lessons){
        await goto(lesson);await widthCheck();
        assert.equal(await page.locator('.interview').count(),1);
      }
    }
    // 수수료 계산과 메뉴 이동은 백엔드를 호출하지 않고도 동작해야 한다.
    await goto('/order-study/14-3.html');
    assert.match(await page.innerText('#amount'),/3,395/);
    await page.locator('#returned').press('End');
    assert.match(await page.innerText('#amount'),/정산액 0원/);
    await page.click('.toolbar .menu');
    assert(await page.isVisible('#nav'));
    await page.click('#nav .menu');
    await goto('/classic.html#lessons');
    await page.click('#lessons a[href="./order-study/index.html"]');
    await page.waitForURL('**/order-study/index.html');
    // 실무 문항의 연속 번호와 난이도별 선택을 기존 필터와 독립적으로 확인한다.
    await goto('/interview.html?set=271-300#q271');
    assert.equal(await page.locator('#list button').count(),30);
    for(const [name,nums] of Object.entries(levels)){
      await page.selectOption('#level',name);
      const expected=nums.filter(n=>n>=271);
      assert(expected.length);
      assert.deepEqual(await page.locator('#list button span').evaluateAll(els=>els.map(el=>Number(el.innerText))),expected);
      await widthCheck();
    }
    // 신규 문항만 연습해도 이전 번호의 완료 상태와 기존 난이도 필터가 유지된다.
    await goto('/interview.html?set=31-105#q181');
    assert.equal(await page.inputValue('#collection'),'31-105');
    assert.equal(await page.locator('#list button').count(),75);
    for(const [name,nums] of Object.entries(levels)){
      await page.selectOption('#level',name);
      const expected=nums.filter(n=>n>180&&n<=255);
      assert.equal(await page.innerText('#level option:checked'),name+' ('+expected.length+')');
      assert.equal(new URL(page.url()).searchParams.get('level'),String(Object.keys(levels).indexOf(name)+1));
      await page.reload();
      assert.equal(await page.inputValue('#level'),name);
      assert.deepEqual(await page.locator('#list button span').evaluateAll(els=>els.map(el=>Number(el.innerText))),expected);
      await page.click('#shuffle');
      assert(expected.includes(Number(new URL(page.url()).hash.slice(2))));
      await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
      assert.equal(await page.locator('#paper section').count(),expected.length);
      await widthCheck();
    }
    await page.click('#clear');
    assert.equal(await page.locator('#list button').count(),300);
    assert.equal(new URL(page.url()).search,'');
    await goto('/interview.html#q255');
    await page.click('#done');
    await page.reload();
    assert.equal(await page.getAttribute('#done','aria-pressed'),'true');
    assert.equal(await page.innerText('#count'),'연습 완료 3 / 300');
    await page.click('#stageDetail');
    await page.click('.interviews a[href="../interview.html#q255"]');
    await page.waitForURL('**/interview.html#q255');
    // 기존 문항은 기존 목차와도 같은 번호로 연결된다.
    await goto('/interview.html#q180');
    await page.click('#lesson');
    await page.waitForURL('**/study.html#s102');
    await page.click('#s102 a[href="./interview.html#q180"]');
    await page.waitForURL('**/interview.html#q180');
    assert.deepEqual(errors,[]);
    console.log('300문답·진도·난이도 5개·인쇄·키보드·29개 본문·PC와 모바일 검증 통과');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
