// 명령 응답이 유실된 경우에도 같은 멱등 키로 조회한다. 초대 코드는 서버 접근 로그에 남기지 않는다.
'use strict';
window.CityOps=(()=>{
 const V=window.OpsViews;
 const s={fmt:'json',ver:'v1',ext:'',payload:'{"sku":0,"qty":1}',size:10000000,dr:0,rate:200,seq:0,invite:'',draft:'',play:false};
 let d,tab='',generation=0,working=false,ws,watching=false,twin,m,f,policy,animation,noteTimer,readingState=0;
 function notify(){
  const box=$('opNote');
  if(!box||$('msg').getBoundingClientRect().top>=0)return;
  clearTimeout(noteTimer);box.textContent=$('msg').textContent;box.hidden=false;
  noteTimer=setTimeout(()=>{box.hidden=true},4500)
 }
 const read=(task='state')=>call({op:'evolve',task});
 const json=async url=>{const r=await fetch(url);if(!r.ok)throw Error('실험 파일 확인 필요');return r.json()};
 const pending=()=>JSON.parse(sessionStorage.juneOpsPending||'null');
 function close(){
  generation++;tab='';stop();$('twinHost').hidden=true;$('opsLink').removeAttribute('aria-current');
  if(ws){ws.close();ws=null}watching=false
 }
 function stop(){clearInterval(animation);s.play=false}
 function socketText(){if($('socket'))$('socket').textContent=watching?'WebSocket 연결됨':'HTTP 재조회 대기'}
 function watch(){
  if(tab!=='team'||!d?.room)return;
  if(!ws||ws.readyState>=2){
   const conn=ws=new WebSocket('wss://8ajm9oycj6.execute-api.ap-southeast-2.amazonaws.com/live');
   conn.onopen=()=>{if(ws===conn)watch()};
   conn.onmessage=e=>{
    if(ws!==conn)return;
    const v=JSON.parse(e.data);
    if(v.watch){watching=true;socketText()}
    if(v.notice)poll().catch(fail)
   };
   conn.onclose=()=>{if(ws===conn){watching=false;socketText()}}
  }else if(ws.readyState===1)ws.send(JSON.stringify({op:'watch',key}))
 }
 async function poll(){
  if(!d||working||view!=='ops'||document.hidden||pause||!(tab==='team'||tab==='cash'))return;
  const turn=generation,id=++readingState;
  const next=await read();
  if(turn!==generation||id!==readingState||working)return;
  if(next.rev!==d.rev||next.room!==d.room||next.thread.seq!==d.thread.seq||next.cash!==d.cash){
   const drafts=['chat','draft','invite','amount','src','dst'].map(k=>[k,val(k)]);
   const focused=document.activeElement?.id;
   d=next;paint();
   for(const [k,v] of drafts)if($(k)&&v!=null)$(k).value=v;
   $(focused)?.focus({preventScroll:true})
  }
 }
 setInterval(()=>poll().catch(()=>{watching=false;socketText()}),9000);
 setInterval(()=>{if(!document.hidden&&!pause)watch()},45000);
 async function open(){
  close();
  const turn=generation;
  const name=onHome().slice(4);
  tab=Object.hasOwn(V.labels,name)?name:'partner';
  message('운영 센터 · '+V.labels[tab]+' · 조회 중');
  if(name.startsWith('invite=')){
   s.invite=name.slice(7);history.replaceState(null,'',base+'#ops-team');tab='team'
  }
  if(!s.ext)s.ext='J-'+rng(5);
  $('opsLink').setAttribute('aria-current','page');html('work',V.shell(tab));
  try{
   if(tab==='lab')m??=await json('measure.json');
   if(turn!==generation)return;
   if(tab==='cloud'){
    policy=await json('policy.json');
    const r=await fetch('https://t5uw1axnk6.execute-api.ap-southeast-2.amazonaws.com/fleet/v1',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"op":"view"}',signal:AbortSignal.timeout(8000)}).catch(()=>null);
    f=r?.ok?await r.json():null
   }
   const data=await read();
   if(turn!==generation)return;
   d=data;paint();watch();
   message('운영 센터 · '+V.labels[tab]+' · 가상 거래 전용')
  }catch(e){
   if(turn===generation){html('opBody',panel('운영 기록을 확인할 수 없습니다',V.x('refresh','다시 조회')));fail(e)}
  }
 }
 function paint(){
  if(!tab||!$('opBody'))return;
  const warn=pending()?'<div class="panel warn">이전 요청의 결과를 확인해야 합니다. '+V.x('retry','같은 번호로 확인')+'</div>':'';
  const content=tab==='lab'?V.lab(m,s):tab==='cloud'?V.cloud(d,f,policy):tab==='twin'?V.twin(s):V[tab](d,s);
  html('opBody',warn+content);
  if(tab==='team'){
   if($('talk'))$('talk').scrollTop=$('talk').scrollHeight;
   socketText()
  }
  if(tab==='twin'){
   const t=V.picked(s);
   $('twinHost').hidden=false;
   twin??=window.juneTown('twinHost');
   if(!twin){$('twinHost').textContent='WebGL 사용이 필요합니다.';return}
   twin.show(t?{stock:t.stock,orders:[{state:t.stage}]}:w,live);
   // 지도 핀에 선택 시점의 품목별 재고와 현재 선택한 이벤트를 표시한다.
   const pins=$('twinHost').querySelectorAll('.pin');
   if(t&&pins.length===9){
    pins[2].textContent='물류 '+t.stock.reduce((a,b)=>a+b,0);
    pins[4].textContent='진행 '+t.active;
    pins[6].textContent='카페 '+t.stock[0];
    pins[8].textContent=t.adapter?'마트 #'+t.order:'마트';
    pins[8].classList.toggle('hot',!!t.adapter)
   }
  }
 }
 function changed(){
  if(!$('opBody'))return open().catch(fail);
  if(tab==='twin'&&d&&!s.seq)paint();
  if(tab==='trace')message('새 주문 기록이 있습니다. 최신 기록을 눌러 확인하세요.')
 }
 function remember(){
  Object.assign(s,{fmt:val('fmt'),ver:val('ver'),ext:val('ext'),payload:val('payload')})
 }
 async function signed(cmd,action){
  remember();
  const {fmt,ver,ext,payload}=s,enc=new TextEncoder();
  const k=await crypto.subtle.importKey('raw',enc.encode(d.secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const mac=await crypto.subtle.sign('HMAC',k,enc.encode([fmt,ver,ext,cmd.at,payload].join('\n')));
  const sign=Array.from(new Uint8Array(mac),b=>b.toString(16).padStart(2,'0')).join('');
  Object.assign(cmd,{format:fmt,version:ver,external:ext,payload,sign:action==='invalid'?'0'.repeat(64):sign,fault:action==='timeout',lost:action==='lost'})
 }
 async function submit(task,fields={},action=''){
  if(pause||!connected)throw Error('연결을 복구하고 상태를 확인하세요.');
  if(task!=='retry'&&pending())throw Error('이전 요청부터 확인하세요.');
  const cmd=task==='retry'?pending():{op:'evolve',task,rev:d.rev,token:token(),at:now(),...fields};
  if(task==='partner'){
   if(!d.secret)throw Error('연동 키를 먼저 발급하세요.');
   await signed(cmd,action)
  }
  const turn=generation;
  let out;
  ++readingState;
  sessionStorage.juneOpsPending=JSON.stringify(cmd);
  try{
   out=await call(cmd);
   delete sessionStorage.juneOpsPending
  }catch(e){
   if(e.status&&e.status<500)delete sessionStorage.juneOpsPending;
   if(turn===generation){
    d=await read().catch(()=>d);if(turn===generation)paint()
   }
   throw e.status?e:Error('결과 미확정 · 같은 번호로 확인해 주세요.')
  }
  if(cmd.task==='request')s.draft='';
  if(cmd.task==='join')s.invite='';
  if(turn!==generation)return;
  const result=await read();
  if(turn!==generation)return;
  d=result;paint();
  if(tab==='team'&&d.room)watch();
  if(out.invite)share(base+'#ops-invite='+out.invite,'검토자 일회 초대 · 10분');
  if(cmd.task==='partner')await sync(true);
  if(turn!==generation)return;
  message((V.kinds[cmd.task]||cmd.task)+' · '+V.status(out.outcome)+(out.no?' #'+out.no:'')+(out.ack?' · 웹훅 '+V.status(out.ack):'')+(out.replay?' · 이전 결과':''),out.ack==='unknown'||['invalid','timeout','isolated'].includes(out.outcome));notify()
 }
 function report(){
  const text=$('opsAnswer').textContent;
  const lines=text.split('\n').flatMap(l=>l.match(/.{1,62}/gu)||[]);
  payReport('pdf',[['검토 항목','처리 근거 · 모델 응답은 사람이 대조해야 합니다.'],['관찰 시각',new Date(now()).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' KST'],...lines.map((l,i)=>[i+1,l]),['후속 절차','담당자가 원본 근거를 확인한 후 별도 기안']],w.day,'장애분석')
 }
 async function act(value){
  const [a,id]=value.split(':');
  if(a==='refresh')return open();
  if(a==='fresh'){remember();s.ext='J-'+rng(5);return paint()}
  if(a==='sample')return popup('소비자 계약',obj(d.contract.rows[id]));
  if(a==='plan')return popup('PostgreSQL 실행 계획','<pre>'+esc(m.results[id].plan.flat().join('\n'))+'</pre>');
  if(a==='dr'){s.dr=Number(id);return paint()}
  if(a==='latest'){stop();s.seq=0;return paint()}
  if(a==='spin')return twin?.rotate();
  if(a==='play'){
   if(s.play){stop();return paint()}
   const list=V.traces().reverse();let i=0;
   s.play=true;s.seq=list[0].seq;paint();
   animation=setInterval(()=>{if(++i>=list.length){stop()}else s.seq=list[i].seq;paint()},1500);
   return
  }
  if(a==='code')return popup('배포 코드 · '+id,'<pre>'+esc((await read('source'))[id])+'</pre>');
  if(a==='event')return popup('커밋 이벤트',obj(w.events.find(r=>r.seq===V.picked(s).seq)));
  if(a==='guide'||a==='ai')return consult(a==='ai',V.evidence(d,s));
  if(a==='pdf')return report();
  if(a==='handoff'){s.draft=V.evidence(d,s).slice(0,132)+' 검토 요청';return go('ops-team')}
  if(a==='history')return popup('결재 이력',obj(d.thread.history[id]));
  if(a==='schema')return submit(a,{mode:val('contract')});
  if(['shift','fault','reset'].includes(a))return submit('shift',{fault:a==='fault',reset:a==='reset'});
  if(['partner','invalid','timeout','lost'].includes(a))return submit('partner',{},a);
  if(a==='delivery'){
   const v=await call({op:'evolve',task:'delivery',event:id});
   return popup('웹훅 수신 기록',v.received?'수신 확인 · '+new Date(v.received).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' KST':'아직 수신이 확인되지 않았습니다.')
  }
  if(a==='resend')return submit(a,{event:id});
  if(a==='link')return submit(a,{account:Number(id),consent:!d.linked[id]});
  if(a==='transfer'){
   const src=number('src'),dst=number('dst'),n=number('amount');
   if(!Number.isInteger(n)||n<=0||n>50000||src===dst)throw Error('서로 다른 출금·입금 계좌와 1~50,000원 사이의 정수 금액을 확인하세요.');
   if(!confirm(V.accounts[src]+' → '+V.accounts[dst]+' 가상 '+won(n)+'을 이체할까요?'))return;
   return submit(a,{src,dst,amount:n})
  }
  if(a==='subscribe'||a==='decline')return submit('subscribe',{fault:a==='decline'});
  if(a==='join')return submit(a,{invite:val('invite').trim().split('=').pop()});
  if(a==='leave'&&!confirm('두 사람의 상담과 문서 열람을 종료할까요?'))return;
  if(['chat','request','leave','invite','approve','reject'].includes(a)){
   const room=d.room,version=d.thread.doc?.version||0;
   if(a==='approve'||a==='reject')return submit('decide',{room,version,approve:a==='approve'});
   return submit(a,{room,version,text:a==='chat'?val('chat'):a==='request'?val('draft'):undefined})
  }
  return submit(a)
 }
 document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-x]');
  if(!b||working||view!=='ops')return;
  working=true;b.disabled=true;
  try{await act(b.dataset.x)}catch(e){fail(e);notify()}finally{working=false;b.disabled=false}
 });
 document.addEventListener('change',e=>{
  if(view!=='ops')return;
  const id=e.target.id;
  if(id==='fmt'||id==='ver'){
   remember();if(s.fmt==='fixed')s.ver='v1';
   const [a,b]=s.ver==='v1'?['sku','qty']:['product','count'];
   s.payload=s.fmt==='json'?JSON.stringify({[a]:0,[b]:1}):s.fmt==='fixed'?'00001':`<order><${a}>0</${a}><${b}>1</${b}></order>`;
   paint()
  }
  if(id==='rate'||id==='size'){s[id]=number(id);paint()}
  if(id==='traceId'){s.seq=Number(val(id).slice(1));paint()}
  if(id==='scrub'){stop();s.seq=V.traces().reverse()[number(id)].seq;paint();$('scrub').focus({preventScroll:true})}
 });
 return {open,changed,close}
})();
