// 기존 글의 주소를 유지하고 필터 조합은 URL에 저장해 공유와 뒤로 가기를 지원한다.
'use strict';
const panel=document.querySelector('#browse'),search=panel.querySelector('input'),tag=panel.querySelector('select');
const buttons=[...panel.querySelectorAll('#topics button')],entries=[...document.querySelectorAll('.entries li')];
const normalize=s=>s.normalize('NFC').toLocaleLowerCase('ko-KR').replaceAll('#','');
const index=entries.map(li=>({li,tags:li.dataset.tags.split(','),text:normalize(li.dataset.category+' '+li.textContent)}));
const recent=document.querySelector('#recent');
let topic='',newOnly=false;
recent.addEventListener('click',()=>{newOnly=!newOnly;filter()});
function filter(write=true){
  const words=normalize(search.value.trim()).split(/\s+/);
  let count=0;
  for(const {li,text,tags} of index){
    li.hidden=Boolean((newOnly&&li.dataset.new!=='true')||(topic&&li.dataset.category!==topic)||(tag.value&&!tags.includes(tag.value))||!words.every(w=>text.includes(w)));
    if(!li.hidden)count++;
  }
  recent.setAttribute('aria-pressed',String(newOnly));
  recent.textContent=newOnly?'새 글 필터 해제':'새 글 23편만 보기';
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.value===topic)));
  document.querySelector('#empty').hidden=!!count;
  document.querySelector('#count').textContent=count===index.length?'전체 '+count+'편':'검색 결과 '+count+'편 / 전체 '+index.length+'편';
  if(write&&location.protocol!=='file:'){
    const url=new URL(location.href);
    for(const [key,value] of Object.entries({q:search.value.trim(),topic,tag:tag.value,new:newOnly?'1':''})){
      if(value)url.searchParams.set(key,value);else url.searchParams.delete(key);
    }
    history.replaceState(null,'',url);
  }
}
function restore(){
  const params=new URLSearchParams(location.search);
  search.value=(params.get('q')||'').slice(0,120);
  newOnly=params.get('new')==='1';
  topic=buttons.find(b=>b.value===params.get('topic'))?.value||'';
  tag.value=[...tag.options].find(o=>o.value===params.get('tag'))?.value||'';
  filter(false);
}
buttons.forEach(b=>b.addEventListener('click',()=>{topic=b.value;filter()}));
search.addEventListener('input',()=>filter());
tag.addEventListener('change',()=>filter());
document.querySelector('#clear').addEventListener('click',()=>{
  search.value=tag.value=topic='';newOnly=false;filter();search.focus();
});
window.addEventListener('pageshow',restore);
window.addEventListener('popstate',restore);
restore();
panel.hidden=recent.hidden=false;
