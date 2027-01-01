// 단계 이동, 예측 문제는 학습 문서 안에서만 처리한다.
'use strict';
(()=>{
const $=s=>document.querySelector(s);
// 각 구간을 따로 열어 보거나 해설만 이어 읽는다. 복습 문항의 열림 상태는 건드리지 않는다.
const toggle=$('#toggleSteps');
if(toggle){
  const fragments=[...document.querySelectorAll('#steps details')];
  const allOpen=()=>fragments.every(d=>d.open);
  const sync=()=>{toggle.textContent=allOpen()?'코드 모두 접기':'코드 모두 펼치기'};
  toggle.hidden=false;
  toggle.onclick=()=>{
    const open=!allOpen();
    for(const detail of fragments)detail.open=open;
    sync();
  };
  for(const detail of fragments)detail.addEventListener('toggle',sync);
  sync();
}

// 세부 실습은 접기만 제공하며 본편 단계와 진도를 공유하지 않는다.
if(!$('#jump'))return;
// 본문 URL을 바꾸지 않고 14단계와 15단계 사이의 디렉터리만 전환한다.
$('#jump').onchange=e=>{
  const n=e.target.value;
  location.href=Number(n)<15?'../order-study/'+n.padStart(2,'0')+'.html':'../lessons/'+n+'.html';
};
for(const button of document.querySelectorAll('[data-answer]')){
  button.onclick=()=>{
    const right=button.dataset.answer==='true';
    for(const b of document.querySelectorAll('[data-answer]'))b.setAttribute('aria-pressed',String(b===button));
    $('#feedback').textContent=right?'정답입니다.':'다시 생각해 보세요.';
    $('#reason').hidden=false;
  };
}
// 기존 진도 배열에서 현재 단계만 변경한다. 다른 탭과 뒤로 가기에서 저장된 최신 진도를 다시 읽는다.
const done=$('#done'), key='ryucho7:study:steps:v1', step=document.body.dataset.step;
function progress(){
  const value=JSON.parse(localStorage.getItem(key)??'[]');
  if(!Array.isArray(value))throw new Error('진도 형식 오류');
  return new Set(value);
}
function warn(){
  $('#notice').textContent='이 브라우저에서 진도를 저장할 수 없습니다. 현재 화면에만 표시합니다.';
}
function restore(){
  $('#jump').value=step;
  if(done)try{done.checked=progress().has(step)}catch{warn()}
}
if(done)done.onchange=()=>{
  try{
    const values=progress();
    if(done.checked)values.add(step);
    else values.delete(step);
    localStorage.setItem(key,JSON.stringify([...values]));
    $('#notice').textContent=done.checked?'목차에도 완료로 표시했습니다.':'완료 표시를 해제했습니다.';
  }catch{warn()}
};
// 뒤로 가기로 복원된 폼 값이 최신 진도를 덮지 않게 다음 작업에서 동기화한다.
window.addEventListener('pageshow',()=>setTimeout(restore,0));
window.addEventListener('storage',e=>{if(e.key===key||e.key===null){$('#notice').textContent='';restore()}});
restore();
})();
