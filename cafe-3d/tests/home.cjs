// Pages 생성물과 공개 주소에서 기본 화면, 2D 전환, 기존 북마크를 확인한다. 주문 요청은 만들지 않는다.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process'),{chromium}=require('playwright-core');
const site='https://ryucho7.github.io',root=path.resolve(__dirname,'../..');
const live=process.argv.includes('--live'),base=process.env.HOME_CHECK||'D:/UnionPOS-Data/JUNE_PROJECT/checks/default-3d';
fs.mkdirSync(base,{recursive:true});
const out=fs.mkdtempSync(path.join(base,'site-'));
if(!live){
  for(const name of ['classic.html','style.css','app.js','font.css','PretendardVariable.woff2'])
    fs.copyFileSync(path.join(root,name),path.join(out,name));
  execFileSync(process.execPath,[path.join(root,'cafe-3d/publish.cjs'),path.join(out,'cafe-3d'),'--home']);
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage({viewport:{width:1360,height:850},reducedMotion:'reduce'});
    p.setDefaultTimeout(12000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    if(!live)await p.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(u.origin!==site)return r.abort();
      const file=path.join(out,u.pathname+(u.pathname.endsWith('/')?'index.html':''));
      return fs.existsSync(file)?r.fulfill({path:file}):r.fulfill({status:404,body:''});
    });
    const capture=async name=>p.screenshot({path:path.join(base,(live?'live-':'')+name+'.jpg'),quality:85});
    const sizes=[[1360,850],[1061,720],[1024,768],[781,820],[768,900],[740,810],[390,844],[375,812],[320,640],[844,390],[741,380],[671,375],[640,360],[568,320]];
    async function checkLayout(classic){
      // 새 문서의 스타일과 글꼴이 적용되기 전에 첫 전환 버튼을 재면 기본 링크 크기가 잡힌다.
      await p.waitForLoadState('load');
      await p.evaluate(()=>document.fonts.ready);
      for(const [width,height] of sizes){
        await p.setViewportSize({width,height});
        await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
        const issue=await p.evaluate(is2d=>{
          const link=document.querySelector(is2d?'.street-home':'#classicHome'),a=link.getBoundingClientRect();
          if(a.height<48||a.width<48||a.left<0||a.right>innerWidth||a.bottom>innerHeight)return '전환 버튼 잘림';
          const others=document.querySelectorAll(is2d?'header .brand,header nav a':'header h1,header .tools,#streetSwitch,#dev,#serviceDock button');
          for(const el of others){
            const b=el.getBoundingClientRect();
            if(b.width&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)return '겹침 '+el.textContent.trim();
          }
          if(is2d&&document.documentElement.scrollWidth>innerWidth)return '가로 넘침';
        },classic);
        if(issue)errors.push([classic?'2D':'3D',width,issue]);
        if([1360,375,320,671].includes(width))await capture((classic?'2d-':'3d-')+width);
      }
      await p.setViewportSize({width:390,height:844});
    }
    // 포트폴리오에서 3D 엔진을 미리 실행하지 않고 세 프로젝트의 근거 링크를 제공한다.
    await p.goto(site+'/');
    await p.waitForSelector('#projects');
    assert.equal(await p.locator('canvas#world').count(),0);
    assert.deepEqual(await p.locator('h3').allTextContents(),['OrderFlow','TicketFlow','PayFlow']);
    assert.equal(await p.locator('article a').count(),9);
    await p.keyboard.press('Tab');
    assert.equal(await p.locator('.brand:focus-visible').count(),1);
    await p.getByRole('navigation').getByText('프로젝트').click();
    await p.waitForURL(site+'/#projects');
    await p.evaluate(()=>document.fonts.ready);
    for(const [width,height] of sizes){
      await p.setViewportSize({width,height});
      await p.evaluate(()=>window.scrollTo(0,0));
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth
        && [...document.links].every(a=>a.getBoundingClientRect().height>=48)), '첫 화면 가로 폭 또는 링크 높이 '+width);
      if([1360,390,320].includes(width))await capture('portfolio-'+width);
    }
    await p.locator('.cafe').press('Enter');
    await p.waitForSelector('canvas#world');
    assert.equal(p.url(),site+'/cafe-3d/');
    await p.waitForFunction(()=>window.StreetCloud&&document.querySelector('#world').width>300);
    await checkLayout(false);
    await p.locator('#classicHome').press('Enter');
    await p.waitForSelector('.street-home');
    assert.equal(p.url(),site+'/classic.html');
    await checkLayout(true);
    await p.click('[data-mode=night]');assert.match(await p.getAttribute('#start','href'),/#sales$/);
    await p.click('[data-mode=day]');assert.match(await p.getAttribute('#start','href'),/#order$/);
    await p.click('.street-home');await p.waitForSelector('#world');assert.equal(p.url(),site+'/cafe-3d/');
    await p.goto(site+'/#order-tech',{waitUntil:'commit'});
    await p.waitForSelector('#order-tech[open]');
    assert.equal(p.url(),site+'/classic.html#order-tech');
    await p.goto(site+'/#build',{waitUntil:'commit'});await p.waitForURL(site+'/classic.html#build');
    await p.goto(site+'/?dev=1');await p.waitForSelector('#flowMap');
    await p.goto(site+'/cafe-3d/?pos=bistro');await p.waitForSelector('#suite[open]');
    assert.equal(await p.getAttribute('body','data-shop'),'1');
    assert.deepEqual(errors,[]);
    console.log(live?'공개판':'Pages 미리보기','포트폴리오와 3D 진입, 양방향 전환, 2D 낮·밤, 기존 북마크, 개발자 모드와 식당 POS, 14개 크기 통과');
  }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,600));process.exitCode=1});
