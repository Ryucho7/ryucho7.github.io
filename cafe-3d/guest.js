// 키오스크, 테이블, 휴대폰에서 같은 메뉴와 수량 제한을 보여준다. 장부의 금액은 서버가 다시 계산한다.
'use strict';
const MenuView=(()=>{
  const won=n=>n.toLocaleString('ko-KR')+'원';
  const pictures=new Map();
  function picture(kind){
    if(pictures.has(kind))return pictures.get(kind);
    const c=document.createElement('canvas');c.width=240;c.height=184;
    const p=c.getContext('2d');
    function oval(color,x,y,w,h,angle=0){
      p.fillStyle=color;p.beginPath();p.ellipse(x,y,w,h,angle,0,Math.PI*2);p.fill();
    }
    const colors={coffee:'#814027',latte:'#c67740',matcha:'#83a856',berry:'#e88189',lemon:'#ffc434'};
    const dark='#29473d',milk='#fff8e8',gold='#ef9e42';
    oval('#4f2a1a22',124,159,77,12);
    if(colors[kind]){
      const col=colors[kind];
      p.fillStyle=col;p.beginPath();p.moveTo(62,39);p.lineTo(75,148);p.quadraticCurveTo(120,171,165,148);p.lineTo(178,39);p.fill();
      oval(col,120,40,58,18);
      for(let i=0;i<4;i++)oval('#fff6df99',90+i*19,39-i%2*8,14,9,.45);
      p.fillStyle='#fff8ec77';p.fillRect(79,54,7,82);
      p.fillStyle=dark;p.beginPath();p.roundRect(62,79,116,50,10);p.fill();
      oval(milk,120,104,19,19);oval(col,115,103,6,10,-.63);oval(col,125,103,6,10,.63);
      oval('#ffffff44',120,41,64,19);
      p.lineWidth=6;p.strokeStyle=milk;p.stroke();
    }else{
      oval('#e4bc91',120,115,93,46);oval(milk,120,107,94,47);oval('#f3dcc0',120,106,77,33);
      if(kind==='bread'){
        for(let i=0;i<7;i++){
          const a=(i-3)*.43;
          oval('#a44b21',120+66*Math.sin(a),126-56*Math.cos(a),21,39-5*Math.abs(i-3),a);
          oval(gold,120+64*Math.sin(a),120-53*Math.cos(a),19,37-5*Math.abs(i-3),a);
          oval('#ffd07b',120+63*Math.sin(a),110-54*Math.cos(a),13,6,a);
        }
      }else if(kind==='cake'){
        for(let i=0;i<5;i++){
          p.fillStyle=[gold,milk,'#f77e70',gold,milk][i];
          p.fillRect(58,94-i*12,125,14);
        }
        oval(milk,120,48,63,13);
        for(let i=0;i<3;i++){
          oval('#e74839',85+i*34,39,14,17);oval('#559351',92+i*34,24,9,4,-.52);
        }
      }else{
        const t=kind==='salad'?'#69a245':kind==='pasta'?'#d55427':kind==='cream'?'#e9ba7d':'#f4aa2d';
        oval(t,120,96,72,35);
        for(let i=0;i<22;i++){
          const a=i*2.4,d=Math.sqrt(i)*13;
          oval(i%5===0?'#e64429':i%4===0?'#608c38':i%2?t:kind==='salad'?'#b2d276':'#ffdb81',
            120+Math.cos(a)*d,92+Math.sin(a)*d*.49,kind==='salad'?16:14,kind==='salad'?11:5,a);
        }
      }
    }
    const src=c.toDataURL();pictures.set(kind,src);return src;
  }
  function menu(shop,items){
    return '<div class="menuGrid">'+Town.menus[shop].map(([name,price,kind],i)=>
      '<article class="dish"><button data-plus="'+i+'" aria-label="'+name+' 추가"><img alt="" src="'+picture(kind)+'"><strong>'+name+'</strong><span>'+won(price)+'</span></button>'+
      '<div><button data-minus="'+i+'" aria-label="'+name+' 빼기">−</button><b data-count="'+i+'">'+items[i]+'</b><button data-plus="'+i+'" aria-label="'+name+' 한 개 추가">+</button></div></article>').join('')+
      '</div><div class="checkout"><button id="emptyCart">비우기</button><button class="primary" id="checkout"></button></div>';
  }
  // 3D 메뉴 그림과 서버 상품 순서·금액이 일치할 때만 주문할 수 있다.
  function verify(shop,store){
    if(store.menu.length!==Town.menus[shop].length||store.menu.some((m,i)=>m.slot!==i||
      m.name!==Town.menus[shop][i][0]||m.price!==Town.menus[shop][i][1]))throw Error('메뉴 버전 확인 필요');
  }
  function bind(view,shop,items,send,locked=false,store=null){
    const stopped=i=>store&&(!store.accepting||!store.menu[i].available);
    if(store)view.querySelectorAll('article.dish').forEach((el,i)=>{
      if(stopped(i))el.querySelector('span').textContent=store.accepting?'품절':'접수 중지';
    });
    const button=view.querySelector('#checkout'),empty=view.querySelector('#emptyCart');
    let busy=false;
    function update(){
      const count=items.reduce((a,b)=>a+b,0),sum=items.reduce((s,n,i)=>s+n*Town.menus[shop][i][1],0);
      view.querySelectorAll('[data-count]').forEach(el=>{
        el.textContent=items[+el.dataset.count];el.closest('article').classList.toggle('chosen',el.textContent!=='0');
      });
      view.querySelectorAll('[data-plus]').forEach(el=>el.disabled=busy||locked||count>=10||!!stopped(+el.dataset.plus));
      view.querySelectorAll('[data-minus]').forEach(el=>el.disabled=busy||locked||!items[+el.dataset.minus]);
      empty.disabled=button.disabled=!count||busy;empty.disabled||=locked;
      if(!locked&&items.some((n,i)=>n&&stopped(i)))button.disabled=true;
      button.textContent=!locked&&store&&!store.accepting?'신규 주문 중지':busy?'접수 확인 중…':locked?'같은 번호로 확인':count?count+'개 · '+won(sum)+' 주문':'메뉴를 골라 주세요';
    }
    view.querySelectorAll('[data-plus]').forEach(el=>el.onclick=()=>{items[+el.dataset.plus]++;update()});
    view.querySelectorAll('[data-minus]').forEach(el=>el.onclick=()=>{items[+el.dataset.minus]--;update()});
    empty.onclick=()=>{items.fill(0);update()};
    button.onclick=async()=>{
      if(busy)return;
      busy=true;update();
      try{await send()}catch(e){locked=locked||!e.rejected;busy=false;update()}
    };
    update();
  }
  return {menu,bind,won,verify};
})();

// 실제 QR 손님 페이지는 관리 기능을 로드하지 않고 본인의 접수 번호와 진행 단계만 표시한다.
if(document.body.hasAttribute('data-guest')){
  const shop=Number(document.body.dataset.guest),main=document.querySelector('main'),note=document.querySelector('#guestNote');
  document.querySelector('h1').textContent=Town.stores[shop];
  const spring=document.documentElement.hasAttribute('data-spring');
  document.body.dataset.shop=shop;
  // 휴대폰에서 새로고침해도 같은 탭에서는 접수 번호로 먼저 조회한다. 저장이 막힌 브라우저는 메모리만 쓴다.
  const cloud=window.StreetCloud;
  const slot='street-guest:'+location.pathname+(cloud?location.hash:'');
  function remember(value){
    if(!spring)return;
    try{if(value)sessionStorage.setItem(slot,JSON.stringify(value));else sessionStorage.removeItem(slot)}catch{}
  }
  function restore(){
    if(!spring)return;
    try{
      const data=JSON.parse(sessionStorage.getItem(slot));
      if(/^[0-9a-f]{32}$/.test(data?.id)&&Array.isArray(data.items)&&data.items.length===6&&
          data.items.every(n=>Number.isInteger(n)&&n>=0&&n<=10))return data;
    }catch{}
  }
  async function next(){
    let store=null;
    if(spring){
      main.textContent='메뉴 확인 중…';
      try{
        const res=cloud?await cloud.guest({type:'catalog'}):await fetch(location.pathname+'/catalog',{cache:'no-store',signal:AbortSignal.timeout(5000)});
        if(res.status===410){main.textContent='체험 시간이 끝났어요. 매장의 새 QR을 찍어 주세요.';return}
        if(!res.ok)throw Error();
        store=await res.json();MenuView.verify(shop,store);
      }catch{
        main.textContent='메뉴를 확인하지 못했어요. 새로고침해 주세요.';return;
      }
    }
    const saved=restore(),id=saved?.id||Town.code(),items=saved?.items||Town.menus[shop].map(()=>0);
    main.innerHTML=MenuView.menu(shop,items);
    async function post(type){
      try{
        if(type==='order')remember({id,items});
        const res=cloud?await cloud.guest({type,id,items}):await fetch(location.pathname,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,id,items}),signal:AbortSignal.timeout(8000)});
        if(cloud&&res.status===410){
          main.textContent='체험 시간이 끝났어요. 주문 여부는 매장에 확인해 주세요.';return;
        }
        if(cloud&&res.status===409&&type==='status'){
          remember(null);note.textContent='매장에서 주문을 받지 못했어요. 메뉴를 다시 확인해 주세요.';return next();
        }
        if(spring&&type==='order'&&[400,409].includes(res.status)){
          const data=await res.json();remember(null);throw Object.assign(Error(data.error),{rejected:true});
        }
        if(type==='status'&&saved&&res.status===404&&!main.querySelector('.pickup')){
          note.textContent='접수 내역이 아직 없어요. 같은 번호로 다시 요청할 수 있어요.';
          main.innerHTML=MenuView.menu(shop,items);
          MenuView.bind(main,shop,items,()=>post('order'),true,store);return;
        }
        if(!res.ok)throw Error();
        const row=await res.json();
        if(row.pending){
          main.innerHTML='<div class="pickup"><h2>매장 접수 확인 중</h2><p>매장 PC에서 주문을 확인하고 있어요. 다시 주문하지 마세요.</p></div>';
          setTimeout(()=>post('status').catch(()=>{}),1200);return;
        }
        note.textContent='모의 주문 · 실제 결제 없음';
        const summary=items.map((n,i)=>n?Town.menus[shop][i][0]+' × '+n:'').filter(Boolean).join(', ');
        if(!main.querySelector('.pickup strong')){
          main.innerHTML='<div class="pickup"><h2>주문 '+row.number+'번</h2><p>'+summary+' · '+MenuView.won(row.sum)+'</p><strong role="status"></strong></div>';
          window.scrollTo(0,0);
        }
        const stage=main.querySelector('.pickup strong');
        if(stage.textContent!==Town.stages[row.stage])stage.textContent=Town.stages[row.stage];
        if(row.stage<3)setTimeout(()=>post('status').catch(()=>{}),1200);
        else{
          remember(null);
          const button=document.createElement('button');button.className='primary wide';button.textContent='다시 주문';button.onclick=next;main.append(button);
        }
      }catch(e){
        if(e.rejected){note.textContent=e.message;throw e}
        note.textContent='결과를 확인하지 못했어요. 같은 번호로 확인해 주세요.';
        if(type==='status'){
          const retry=document.createElement('button');retry.className='wide';retry.textContent='상태 다시 보기';
          retry.onclick=()=>{retry.remove();post('status').catch(()=>{})};main.append(retry);
        }
        throw e;
      }
    }
    if(saved){
      main.replaceChildren();
      note.textContent='이전 주문 확인 중…';
      await post('status').catch(()=>{});
    }else MenuView.bind(main,shop,items,()=>post('order'),false,store);
  }
  next();
}
