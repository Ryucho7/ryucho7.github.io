// 단계 이동, 코드 복사, 예측 문제는 학습 문서 안에서만 처리한다.
'use strict';
const $=s=>document.querySelector(s);
$('#jump').onchange=e=>location.href=e.target.value+'.html';
for(const button of document.querySelectorAll('.copy')){
  button.onclick=async()=>{
    const code=button.closest('.source').querySelector('code');
    try{
      await navigator.clipboard.writeText(code.textContent);
      button.textContent='복사 완료';
    }catch{
      getSelection().selectAllChildren(code);
      button.textContent='직접 복사';
    }
    setTimeout(()=>button.textContent='코드 복사',1800);
  };
}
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
