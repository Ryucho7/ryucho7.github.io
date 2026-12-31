// 문답 모드에서는 정답을 접어 두고 직접 말한 뒤 근거와 대조할 수 있게 한다.
const $=id=>document.getElementById(id),qa=new URLSearchParams(location.search).get('view')==='qa';
const add=(root,tag,text)=>{const el=document.createElement(tag);el.textContent=text;root.append(el);return el};
fetch('lessons.json').then(r=>r.json()).then(projects=>{
  for(const p of projects)add($('projects'),'a',p.name).href='#'+p.slug;
  function draw(){
    const project=projects.find(p=>p.slug===location.hash.slice(1))||projects[0];
    const {slug,name,steps,title,lead}=project;
    document.title=name+' · '+(qa?'면접 문답 24개':'12단계 학습 가이드');
    [...$('projects').children].forEach(a=>a.hash==='#'+slug?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
    $('tag').textContent=title+' · '+(qa?'면접 문답':'학습 가이드');
    $('heading').textContent=name;$('intro').textContent=lead;
    $('back').href='./#'+slug;$('src').href='https://github.com/Ryucho7/'+name.toLowerCase()+'/tree/main/src';
    $('switch').href='guide.html'+(qa?'':'?view=qa')+'#'+slug;
    $('switch').textContent=qa?'12단계 가이드 보기':'면접 문답 24개 보기';
    $('lessons').replaceChildren();
    let count=0;
    const query=$('q').value.toLowerCase().trim();
    steps.forEach(([title,doIt,check,q1,a1,q2,a2],i)=>{
      const common=[title,...(qa?[]:[doIt,check])].join(' ').toLowerCase().includes(query);
      const pairs=[[q1,a1],[q2,a2]].filter(pair=>common||pair.join(' ').toLowerCase().includes(query));
      if(!pairs.length)return;
      count+=qa?pairs.length:1;
      const section=add($('lessons'),'article','');
      add(section,'div',String(i+1).padStart(2,'0')+' / 12').className='eyebrow';
      add(section,'h2',title);
      if(!qa){
        const source=project.sources[i],code=add(section,'details','');
        add(code,'summary','구현 읽기 · '+source.label);
        add(code,'pre',source.code);
        const link=add(code,'a','GitHub 원문 ↗');
        link.href=source.url;link.target='_blank';link.rel='noopener';
        add(section,'strong','직접 해보기');add(section,'p',doIt);
        add(section,'strong','확인할 결과');add(section,'p',check);
      }
      for(const [q,a] of pairs){
        const detail=add(section,'details','');detail.className='question';
        add(detail,'summary',(q===q1?'구현 · ':'장애 · ')+q);add(detail,'p',a);
      }
    });
    $('count').textContent=qa?count+' / 24문항':count+' / 12단계';
    if(!count)$('lessons').textContent='이 프로젝트에는 일치하는 내용이 없습니다.';
  }
  $('up').onclick=e=>{e.preventDefault();scrollTo(0,0)};
  window.onhashchange=()=>{$('q').value='';draw();scrollTo(0,0)};
  $('q').oninput=draw;draw();
}).catch(()=>{$('heading').textContent='자료를 불러오지 못했습니다. 새로고침해 주세요.'});
