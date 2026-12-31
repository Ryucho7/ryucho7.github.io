// 공개 운영실의 임시 장부는 주문 키나 주소에 연결하지 않는다. 시간 만료 후 옛 요청을 새 장부로 넘기지 않는다.
'use strict';
window.OperationsCloud=(()=>{
  const url='https://wvhj3lfgwh.execute-api.ap-southeast-2.amazonaws.com/operations/v1';
  const key='street.operations.v1';
  const read=()=>{
    try{
      const data=JSON.parse(localStorage.getItem(key));
      if(data?.until>Date.now()&&/^[a-f0-9]{64}$/.test(data.secret)&&/^[a-f0-9]{32}$/.test(data.id))return data;
    }catch{}
  };
  // 공개 화면에서는 운영실을 열기 전까지 AWS에 요청하지 않는다.
  let room=read(),ms=0,expired=false;
  const id=room?.id||Town.code();
  const post=(body,signal)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(body),credentials:'omit',redirect:'error',cache:'no-store',signal:signal||AbortSignal.timeout(8500)});
  const init=async signal=>{
    if(room)return;
    const reply=await post({op:'open'},signal);
    if(!reply.ok)throw Error();
    const data=await reply.json();
    if(!/^[a-f0-9]{64}$/.test(data.secret)||!Number.isSafeInteger(data.until))throw Error();
    room={id,secret:data.secret,until:data.until};
    localStorage.setItem(key,JSON.stringify(room));
  };
  return {
    // 운영실을 실제로 연 경우에만 정적 파일을 저장한다. 홈페이지와 손님 주문은 가로채지 않는다.
    prepare(){
      if(location.pathname.startsWith('/cafe-3d/')&&'serviceWorker' in navigator)
        navigator.serviceWorker.register('./ops-worker.js',{scope:'./'}).catch(()=>{});
    },
    storage:'street-ops-'+id,
    get expired(){return expired||!!room&&room.until<=Date.now()},
    get ms(){return ms},
    async call(path,opts={}){
      if(path==='source')return post({op:path});
      if(this.expired)throw Error();
      await init(opts.signal);
      const data={op:path,secret:room.secret};
      if(path==='action')data.command=JSON.parse(opts.body);
      const start=performance.now(),r=await post(data,opts.signal);
      if(path==='state')ms=Math.round(performance.now()-start);
      if(r.status===410){
        expired=true;
        if(read()?.id===id)localStorage.removeItem(key);
      }
      return r;
    }
  };
})();
