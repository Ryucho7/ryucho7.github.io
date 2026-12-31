// 학습 진도와 문답 필터는 브라우저 안에서만 처리한다. 모의 거래와 장부 키를 읽지 않는다.
'use strict';
const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const prefix='flow-city.learn.v1.';
function done(id){try{return localStorage.getItem(prefix+id)==='1'}catch{return false}}
if($('#toc')){
 const toc=$('#toc'),links=all('#toc nav a'),checks=all('[data-done]'),small=matchMedia('(max-width:850px)');
 const adapt=()=>{toc.open=!small.matches};
 adapt();small.addEventListener('change',adapt);
 function progress(){
  const count=checks.filter(x=>x.checked).length;
  $('#progress').textContent=count+' / 12';
  $('progress').value=count;
  links.forEach((l,i)=>{
   l.classList.toggle('done',checks[i].checked);
   l.setAttribute('aria-label',(i+1)+'단계 '+l.lastChild.textContent+(checks[i].checked?' 완료':''));
  });
 }
 for(const input of checks){
  input.checked=done(input.dataset.done);
  input.onchange=()=>{
   try{localStorage.setItem(prefix+input.dataset.done,input.checked?'1':'0')}catch{}
   progress();
  };
 }
 for(const a of links)a.onclick=()=>{if(small.matches)toc.open=false};
 const sections=all('.unit');
 let current=-1;
 function highlight(){
  const y=small.matches?110:80;
  const index=Math.max(0,sections.findLastIndex(s=>s.getBoundingClientRect().top<=y));
  if(index===current)return;
  current=index;links.forEach((l,i)=>i===index?l.setAttribute('aria-current','step'):l.removeAttribute('aria-current'));
 }
 window.addEventListener('scroll',highlight,{passive:true});
 progress();highlight();
}
if($('#total')){
 function totals(){
  let total=0;
  for(const count of all('[data-count]')){
   const name=count.dataset.count;
   const flags=Array.from({length:12},(_,i)=>done(name+'-'+(i+1)));
   const n=flags.filter(Boolean).length,next=flags.indexOf(false)+1;
   const a=$('[data-resume="'+name+'"]');
   count.textContent=n+' / 12단계';
   a.href=name+'/guide.html'+(n&&next?'#s'+next:'');
   a.textContent=n?(next?next+'단계 이어보기':'다시 읽기'):'학습 시작';
   total+=n;
  }
  $('#total').textContent=total+' / 60단계 완료';
 }
 totals();window.addEventListener('pageshow',totals);
}
if($('#bank')){
 const select=$('#project'),level=$('#level'),query=$('#query'),pick=$('#pick'),questions=all('#bank details');
 const params=new URLSearchParams(location.search);
 if(Array.from(select.options).some(o=>o.value===params.get('project')))select.value=params.get('project');
 let shown=[],last;
 function filter(){
  const needle=query.value.trim().toLowerCase();
  shown=questions.filter(item=>{
   item.hidden=!!((select.value&&select.value!==item.dataset.group)||(level.value&&level.value!==item.dataset.level)||!item.textContent.toLowerCase().includes(needle));
   if(item.hidden)item.open=false;
   return !item.hidden;
  });
  $('#matches').textContent=shown.length?shown.length+'문항':'일치하는 문항이 없습니다. 필터를 초기화해 보세요.';
  pick.disabled=!shown.length;
  const url=new URL(location.href);
  if(select.value)url.searchParams.set('project',select.value);else url.searchParams.delete('project');
  if(location.protocol!=='file:')history.replaceState(null,'',url);
 }
 for(const el of [select,level,query])el.oninput=filter;
 $('#reset').onclick=()=>{select.value=level.value=query.value='';filter();query.focus()};
 pick.onclick=()=>{
  if(!shown.length)return;
  const pool=shown.length===1?shown:shown.filter(q=>q!==last);
  last=pool[Math.floor(Math.random()*pool.length)];
  for(const q of shown)q.open=false;
  last.scrollIntoView({block:'center'});
  last.querySelector('summary').focus({preventScroll:true});
 };
 filter();
}
