// 같은 거리의 두 매장과 주문을 수행하는 손님, 바리스타, 조리사를 만든다.
'use strict';
function buildStreet({T,root,scene,group,box,cyl,ball,rod,shade,cup,plant,table,disc,mat,label,pack,lit,glass,cat,head,paws,PI}){
  const gap=12.8,cream='#fff1ce',wood='#784438',brick='#b6402e',teal='#13564f',gold='#ffb64d',ink='#392227',peach='#f6b083';
  const front=group(root,gap,0,0);
  // 둥근 처마, 격자문과 테라스가 있는 옆 식당
  shade(front,0,0,1,12,5);
  box(front,'#ffd69b',0,2.28,-1.57,8.35,4.56,4.75,.08);
  box(front,brick,0,.69,-1.35,8.46,1.34,5.15,.06);
  box(front,wood,0,.14,-1.32,8.55,.27,5.28,.04);
  for(let i=0;i<17;i++)box(front,'#d26b42',-3.91+i*.49,.73,1.24,.46,.84,.05,.02);
  box(front,wood,0,4,-1.31,8.78,1.17,5.01,.095);
  box(front,brick,0,4,1.2,8.52,.988,.13,.061);
  label(front,'BUNNY BISTRO',cream,0,4,1.28,6.81,.876,'Georgia');
  for(const side of [-1,1]){
    ball(front,cream,side*3.77,3.95,1.288,.168,.148,.042);
    for(const t of [-1,1])ball(front,cream,side*3.77+t*.077,4.124,1.289,.053,.148,.033).rotation.z=-t*.2;
  }
  box(front,wood,0,4.64,-1.31,9.04,.23,5.62,.063);
  for(let i=0;i<30;i++){
    const x=-4.359+i*.30;
    box(front,i%2?'#ab3927':'#c85031',x,5.16,-.056,.316,.31,3.35,.128).rotation.x=.29;
    box(front,brick,x,5.16,-2.99,.315,.265,3.04,.1).rotation.x=-.29;
  }
  box(front,'#eb7644',0,5.64,-1.61,9.17,.24,.31,.095);
  box(front,wood,2.74,5.83,-1.13,.818,1.13,.83,.06);
  box(front,brick,2.74,6.42,-1.13,1,.195,1,.03);
  for(let i=-7;i<=7;i++){
    box(front,i%2?gold:cream,i*.563,3.312,1.41,.563,.1,1.07,.027).rotation.x=.34;
    ball(front,i%2?gold:cream,i*.563,3.119,1.885,.28,.173,.065);
  }
  box(front,'#9d4a30',-1.225,2.31,.885,5.17,2.17,.09);
  box(front,wood,-1.24,1.26,1.42,5.43,.19,.955,.048);
  box(front,'#f5b870',-1.24,1.354,1.41,5.441,.078,1.042,.03);
  for(const x of [-3.87,1.47,3.884])box(front,wood,x,2.18,1.063,.232,2.45,.46,.046);
  for(let i=0;i<3;i++){
    const x=1.96+i*.69;
    box(front,wood,x,1.594,1.18,.703,3.16,.217,.02);
    box(front,glass,x,1.779,1.32,.557,2.442,.06);
    for(let j=0;j<5;j++)box(front,'#94462c',x,.86+j*.425,1.362,.566,.038,.054);
  }
  box(front,cream,2.625,1.91,1.436,1.016,.47,.06,.041);
  label(front,'OPEN',brick,2.625,1.912,1.472,.845,.32);
  for(const x of [-3.39,-2.38,.88]){
    rod(front,wood,[x,2.85,1.48],[x,3.4,1.48],.018);
    ball(front,lit,x,2.66,1.48,.219,.258,.219);
    cyl(front,brick,x,2.856,1.48,.143,.091,.25);
  }
  for(let i=0;i<2;i++){
    box(front,wood,-2.75,1.65+i*.49,1.114,1.83,.081,.35);
    for(let j=0;j<4;j++){
      cyl(front,cream,-3.43+j*.426,1.793+i*.49,1.135,.18,.18,.09);
      ball(front,i?'#86a54d':'#ff653a',-3.43+j*.426,1.896+i*.49,1.135,.144,.082,.13);
    }
  }
  for(let z of [-2.6,-.57]){
    box(front,wood,4.21,2.33,z,.181,1.954,1.571,.051);
    box(front,glass,4.32,2.33,z,.074,1.693,1.35);
    box(front,wood,4.38,2.33,z,.082,.08,1.36);
    box(front,wood,4.38,2.33,z,.082,1.711,.08);
  }
  for(let x of [-3.72,1.66,4.21])plant(front,x,0,1.93,.96,brick,true);
  for(let i=0;i<3;i++){
    const x=[-3.73,.66,4.06][i];
    table(gap+x,4.51);
    box(front,teal,x,1.14,4.717,.458,.316,.088,.046);
    label(front,'T'+(i+1),cream,x,1.142,4.768,.35,.25);
  }
  box(front,ink,.734,1.691,1.38,.718,.503,.123,.039);
  label(front,'POS',cream,.734,1.69,1.449,.471,.241);
  const bunny=group(scene,gap-1.01,1.28,1.16),ears=[];
  ball(bunny,cream,0,.24,0,.42,.45,.34);
  ball(bunny,cream,0,.723,0,.555,.502,.419,28);
  for(let side of [-1,1]){
    for(let i=0;i<2;i++)ears.push(ball(bunny,i?'#ffa7a5':cream,side*.226,1.245,i*.091,i?.084:.143,i?.262:.355,i?.052:.117));
    ball(bunny,ink,side*.217,.722,.393,.043,.056,.034);
    ball(bunny,'#ff9382',side*.318,.641,.336,.071,.037,.028);
    ball(bunny,cream,side*.365,.194,.337,.134);
  }
  ball(bunny,'#b55c44',0,.641,.42,.051,.035,.027);
  box(bunny,brick,0,.26,.312,.49,.16,.082,.044);
  // 실물 단말기를 누르면 같은 매장의 주문 도구가 열린다.
  const screens=[];
  for(let shop=0;shop<2;shop++){
    const p=group(root,shop*gap,0,0);
    const x=shop?-2.89:1.96;
    shade(p,x,.02,2.8,1.313,.747);
    box(p,teal,x,.096,2.765,.756,.17,.53,.054);
    box(p,cream,x,.659,2.765,.462,1.167,.32,.05);
    box(p,teal,x,1.56,2.77,.887,1.19,.253,.083);
    box(p,cream,x,1.56,2.91,.733,1.026,.045,.044);
    label(p,shop?'WAIT':'ORDER',teal,x,1.889,2.94,.646,.178);
    disc(p,shop?brick:teal,x,1.598,2.944,.176,.037);
    label(p,shop?'01':'GO',cream,x,1.574,2.971,.237,.154);
    box(p,gold,x,1.235,2.944,.558,.111,.035,.026);
    box(p,teal,-.941,.753,1.299,1.947,.581,.184,.072);
    const display=label(p,'PICK UP',cream,-.94,.754,1.399,1.758,.387);
    screens.push(display.material.map);
  }
  function board(shop,txt){
    const tex=screens[shop];if(tex.name===txt)return;
    const c=tex.image,ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);
    ctx.fillText(txt,c.width/2,c.height*.55,c.width*.98);tex.name=txt;tex.needsUpdate=true;
  }
  // 팔과 다리의 회전 중심을 어깨와 골반에 둔다. 걸음과 발의 수평 이동을 같은 주기로 맞춘다.
  function customer(shop){
    const g=group(scene),body=group(g),legs=[],arms=[],cap=shop?'#ca513b':'#30685c';
    const coat=shop?'#9cbee4':'#ffb835';
    shade(g,0,.015,0,1.139,.824);
    for(let side of [-1,1]){
      const leg=group(body,side*.135,.723,0);legs.push(leg);
      cyl(leg,'#384765',0,-.298,0,.122,.565,.091);
      box(leg,cream,0,-.611,.046,.219,.171,.345,.08);
      box(leg,cap,0,-.664,.048,.222,.062,.349,.029);
      const arm=group(body,side*.305,1.189,0);arms.push(arm);
      cyl(arm,coat,0,-.231,0,.129,.454,.095);
      ball(arm,peach,0,-.489,.01,.101);
      pack(leg);pack(arm);
    }
    const suit=group(body);
    cyl(suit,coat,0,.982,0,.273,.669,.324);
    ball(suit,coat,0,1.235,0,.337,.177,.292);
    box(suit,cap,0,.986,-.27,.49,.598,.219,.091);
    box(suit,wood,0,.937,-.381,.43,.312,.045,.045);
    box(suit,gold,0,.999,-.412,.092,.065,.022,.01);
    const hair='#4c2c2b';
    ball(suit,hair,0,1.641,-.052,.401,.41,.369);
    ball(suit,peach,0,1.583,.087,.37,.326,.317,24);
    for(let side of [-1,1]){
      ball(suit,peach,side*.36,1.56,.056,.086,.099,.085);
      ball(suit,ink,side*.134,1.604,.38,.028,.04,.022);
      ball(suit,'#e67e65',side*.203,1.547,.336,.045,.026,.02);
      ball(suit,hair,side*.299,1.756,.187,.073,.166,.122);
    }
    ball(suit,hair,-.094,1.826,.29,.198,.081,.088).rotation.z=.2;
    ball(suit,cap,0,1.909,-.012,.414,.259,.391);
    ball(suit,cap,0,1.88,.298,.401,.046,.285);
    ball(suit,gold,0,2.163,0,.048);
    disc(suit,cream,0,1.999,.362,.07,.028);
    pack(suit);g.traverse(o=>o.castShadow=false);
    return {g,legs,arms,body};
  }
  const visitors=[customer(0),customer(1)];
  // 이용 중인 테이블 옆 의자에 손님을 배치하고 퇴장하면 숨긴다.
  const seatedGuests=Array.from({length:3},(_,i)=>{
    const person=customer(1);
    person.g.position.set(gap+[-3.73,.66,4.06][i]+.95,.001,4.71);
    person.g.rotation.y=-1.82;person.g.scale.setScalar(.867);
    person.legs.forEach(leg=>leg.rotation.x=-1.18);person.arms.forEach(arm=>arm.rotation.x=-1.32);
    person.g.visible=false;
    return person.g;
  });
  const drinks=group(scene),steam=group(scene),pour=group(scene);
  for(let i=0;i<5;i++)ball(steam,cream,0,0,0,.039,.049,.038);
  cyl(pour,'#79351e',0,0,0,.018,.29);
  const carry=group(scene);
  box(carry,'#d5995b',0,0,0,.835,.082,.464,.038);
  const clamp=x=>Math.max(0,Math.min(x,1));
  const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
  const mix=(a,b,t)=>a+(b-a)*t;
  let shop=0,orders=[],clock=0,previous='';
  function sync(index,rows,now,seats){
    seatedGuests.forEach((guest,i)=>guest.visible=seats.includes(i+1));
    shop=index;orders=rows;clock=now-performance.now();
    const ready=rows.filter(o=>Town.status(o,now)===2);
    board(shop,ready.length?'No. '+ready[0].number:'PICK UP');
  }
  function fill(o){
    if(previous===o?.id)return;
    drinks.clear();previous=o?.id;
    if(!o)return;
    const types=o.items.flatMap((n,i)=>Array(n).fill(Town.menus[o.shop][i][2]));
    types.forEach((kind,i)=>{
      const x=(i-(types.length-1)/2)*.364;
      if(['coffee','matcha','latte','berry','lemon'].includes(kind)){
        const g=cup(drinks,x,.05,0);
        const c={coffee:teal,latte:'#c88056',berry:'#e1748f',matcha:'#7b9741',lemon:gold}[kind];
        cyl(g,c,0,.179,0,.15,.194,.13);
      }else{
        cyl(drinks,cream,x,.081,0,.173,.064,.124);
        ball(drinks,{salad:'#779c52',pasta:brick,cream:'#ffdc99',rice:gold,bread:'#c86a22',cake:'#ffe2d2'}[kind],x,.16,0,.151,.084,.151);
        ball(drinks,kind==='cake'?brick:teal,x,.244,0,.044);
      }
    });
    drinks.traverse(o=>o.castShadow=false);
  }
  function animate(now,freeze){
    const ms=now+clock;
    const row=orders.filter(o=>o.at<=ms&&(o.auto?ms-o.at<15100:o.step<3||ms-o.at<3710))
      .sort((a,b)=>b.at-a.at)[0];
    visitors.forEach(v=>v.g.visible=false);drinks.visible=steam.visible=pour.visible=carry.visible=false;
    cat.position.x=-1.01;bunny.position.x=gap-1.01;
    ears.forEach((ear,i)=>ear.rotation.z=(i>1?-1:1)*(.128+(freeze?0:.071*Math.sin(now*.003))));
    paws[0].position.y=.143;paws[1].position.z=.414;fill(row);
    if(!row)return;
    const {g,body,legs,arms}=visitors[shop],base=shop*gap;
    const stage=Town.status(row,ms);
    const relative=(ms-row.at)/1000;
    const t=freeze?[2.7,5.6,9.5,14.96][stage]:row.auto?relative:
      [Math.min(relative,3),3.1+Math.min(relative,5.1),8.4+Math.min(relative,1.84),11.3+relative][stage];
    const approach=clamp(t/2.77),exit=clamp((t-11.75)/3.25),turn=ease((t-11.33)/.96);
    const walk=freeze?0:Math.min(1,(1-approach)*7+exit*14);
    const step=t*9.1;
    // 공동 매장에서는 이미 동물 아바타가 창구에 서 있다. 전달이 끝나면 소품도 함께 치운다.
    g.visible=!row.shared;
    // 좌석 사이 통로를 따라 걷다가 창구에 도착하면 바리스타 쪽으로 돌아선다.
    const dx=shop?-2.98:3.09,travel=1-approach;
    const incoming=shop?2.54:3.78;
    g.position.set(base+.055+travel*dx-exit*2.98,0,2.345+travel*4.44+exit*4.29);
    g.rotation.y=mix(mix(incoming,3.92,ease((t-2.38)/.46)),5.675,turn);
    body.position.y=Math.abs(Math.cos(step))*.065*walk;
    legs.forEach((leg,i)=>leg.rotation.x=(i?-1:1)*Math.sin(step)*.58*walk);
    const receive=ease((t-9.8)/1.36),gesture=ease((t-2.59)/.27)*(1-ease((t-3.06)/.33));
    arms.forEach((arm,i)=>arm.rotation.x=(i?1:-1)*Math.sin(step)*.46*walk*(1-receive)-receive*1.84-(!i?gesture*1.92:0));
    // 커피를 받는 위치, 추출 후 창구 위를 지나는 위치, 손님의 양손 위치를 잇는다.
    const prep=ease((t-3.18)/1.18)*(1-ease((t-6.52)/1.86));
    const chef=shop?bunny:cat;chef.position.x-=prep*.957;
    if(!shop){
      head.rotation.y-=.79*prep;head.rotation.z-=.11*prep;
      paws[0].position.y+=prep*(.29+Math.sin(t*8)*.071);
      const push=ease((t-7.6)/.78)*(1-receive);
      paws[1].position.y+=.138*push;paws[1].position.z+=.227*push;
    }
    pour.visible=shop===0&&t>4.15&&t<6.17;
    pour.position.set(-2.65,1.779,1.685);
    steam.visible=t>4.58&&t<8.3;
    steam.position.set(base-2.47,1.798,1.73);
    steam.children.forEach((s,i)=>{
      const phase=(t*.971+i*.2)%1;
      s.position.set(.092*Math.sin(i+t),phase*.61,.026*i);s.scale.setScalar(.042*(1-phase));
    });
    const hand=ease((t-10.2)/1.12),slide=ease((t-6.36)/2.28);
    const traySize=Math.min(1,2.15/row.qty);
    carry.visible=drinks.visible=t>4.18&&(!row.shared||stage<3);
    carry.position.set(base+mix(mix(-2.524,-.813,slide),g.position.x-base+.51*Math.sin(g.rotation.y),hand),
      mix(1.43,1.31+body.position.y,hand)+Math.sin(slide*PI)*.19,
      mix(1.762,g.position.z+.51*Math.cos(g.rotation.y),hand));
    carry.rotation.y=drinks.rotation.y=(g.rotation.y-PI)*hand;
    carry.scale.x=Math.max(1,row.qty*.45*traySize);
    drinks.position.copy(carry.position);drinks.scale.setScalar(traySize);
  }
  return {animate,sync,gap};
}
