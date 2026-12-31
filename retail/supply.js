// 원두와 면의 기존 매장 입고를 유지하면서 마트 자체 브랜드의 별도 작업을 표시한다.
(function(){
  const origin='https://ryucho7.github.io',plant=location.pathname.startsWith('/smart-factory/');
  if(parent===window||!new URLSearchParams(location.search).has('street'))return;
  const panel=document.createElement('section');
  panel.id='retailSupply';panel.hidden=true;panel.setAttribute('aria-label','마트 발주 현황');
  document.getElementById('source').parentElement.after(panel);
  let current=null,sending=false,result='';
  function draw(){
    panel.replaceChildren();
    panel.hidden=sample||!current;
    if(panel.hidden)return;
    const heading=document.createElement('strong');
    heading.textContent='대형마트 · '+(plant?'생산 검사':'창고 '+current.rack+'개')+' · 미입고 '+current.jobs.length+'건';
    panel.append(heading);
    for(const j of current.jobs){
      const row=document.createElement('div');
      row.className='source';
      row.textContent='#'+j.no+' '+j.option+' '+j.qty+'개 · '+(j.ready?'검사 통과':'생산 대기');
      if(plant!==j.ready){
        const button=document.createElement('button');
        button.textContent=plant?'마트 생산 검사':'마트 입고 확정';
        button.disabled=sending;
        button.onclick=()=>{
          if(sending)return;
          sending=true;result='기록 대조 중';
          parent.postMessage({type:'retail-supply',no:j.no,sku:j.sku,version:current.version,plant},origin);
          draw();
        };
        row.append(button);
      }
      panel.append(row);
    }
    const state=document.createElement('p');
    state.className='note';state.setAttribute('role','status');state.textContent=result;panel.append(state);
  }
  window.addEventListener('message',e=>{
    if(e.origin!==origin||e.source!==parent)return;
    if(e.data?.type==='retail-jobs'){current=e.data.data;draw()}
    if(e.data?.type==='retail-result'){sending=false;result=e.data.message;draw()}
    if(e.data?.type==='industry-open'){sending=false;result='';draw()}
  });
  document.getElementById('sample').addEventListener('click',()=>queueMicrotask(draw));
  parent.postMessage({type:'retail-jobs-ready'},origin);
})();
