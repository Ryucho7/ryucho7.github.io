// 카페를 이루는 도형과 조명을 직접 구성한다. 정적 물체는 재질별로 합치고 움직이는 부분은 따로 둔다.
'use strict';
function createCafe(canvas) {
  const T=THREE, PI=Math.PI, {sin,cos}=Math;
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-8,8,5,-5,.1,105);
  scene.fog=new T.Fog(0xffe7c8,35,54);
  const dayLight=new T.HemisphereLight(0xfff6e8,0xffdabb,1.95);
  const sun=new T.DirectionalLight(0xfff1cb,2.3);
  sun.position.set(-7,12,7);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-12,right:12,top:11,bottom:-10,near:.1,far:42});
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.bias=-.00035;sun.shadow.normalBias=.022;
  scene.add(dayLight,sun);
  const counterLamp=put(scene,new T.PointLight(0xffbc76,0,5,1.6),-.97,2.8,2.57);
  const signLamp=put(scene,new T.PointLight(0xffb463,0,6,1.7),2,4.75,2.6);
  const root=new T.Group();scene.add(root);
  let seed=202;
  function rand(){seed=seed*16807%2147483647;return seed/2147483647}
  const pick=a=>a[Math.floor(rand()*a.length)];
  const mats=new Map(), geos=new Map();
  const geo=(k,fn)=>{if(!geos.has(k))geos.set(k,fn());return geos.get(k)};
  function mat(color){
    if(typeof color!=='string')return color;
    if(!mats.has(color))mats.set(color,new T.MeshLambertMaterial({color}));
    return mats.get(color);
  }
  function put(p,obj,x=0,y=0,z=0){p.add(obj);obj.position.set(x,y,z);return obj}
  const group=(p,...xyz)=>put(p,new T.Group(),...xyz);
  function mesh(p,g,m,x,y,z){
    const o=put(p,new T.Mesh(g,mat(m)),x,y,z);
    o.castShadow=!o.material.transparent;o.receiveShadow=true;return o;
  }
  function box(p,c,x,y,z,w,h,d,r=0){
    const g=r?geo([w,h,d,r].join(),()=>new T.RoundedBoxGeometry(w,h,d,1,r)):geo('b',()=>new T.BoxGeometry());
    const o=mesh(p,g,c,x,y,z);if(!r)o.scale.set(w,h,d);return o;
  }
  function ball(p,c,x,y,z,w,h=w,d=w,detail=16){
    const o=mesh(p,geo('s'+detail,()=>new T.SphereGeometry(1,detail,Math.ceil(detail*.72))),c,x,y,z);
    o.scale.set(w,h,d);return o;
  }
  function cyl(p,c,x,y,z,r,h,b=r,n=20){
    const o=mesh(p,geo('c'+[n,b/r].join(),()=>new T.CylinderGeometry(1,b/r,1,n)),c,x,y,z);
    o.scale.set(r,h,r);return o;
  }
  function rod(p,c,a,b,r,n=10){
    const v=new T.Vector3(...a),u=new T.Vector3(...b),mid=u.clone().lerp(v,.5);
    const o=cyl(p,c,...mid.toArray(),r,v.distanceTo(u),r,n);
    o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),u.sub(v).normalize());return o;
  }
  function ring(p,c,x,y,z,r,t){
    return mesh(p,geo('r'+[r,t].join(),()=>new T.TorusGeometry(r,t,8,32)),c,x,y,z);
  }
  function paint(w,h,draw){
    const el=document.createElement('canvas');el.width=w;el.height=h;
    const ctx=el.getContext('2d');draw(ctx,w,h);
    const tex=new T.CanvasTexture(el);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
  }
  function decal(p,x,y,z,w,h,draw){
    const size=w>4?2048:512;
    const map=paint(size,Math.round(size*h/w),draw);
    const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
    return mesh(p,new T.PlaneGeometry(w,h),material,x,y,z);
  }
  function label(p,text,c,x,y,z,w,h,font='Arial',weight=900){
    return decal(p,x,y,z,w,h,(ctx,W,H)=>{
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=c;
      ctx.font=weight+' '+Math.round(H*.86)+'px '+font;ctx.fillText(text,W/2,H*.55,W*.98);
    });
  }
  const shadeMap=paint(128,128,ctx=>{
    const g=ctx.createRadialGradient(64,64,2,64,64,64);
    g.addColorStop(0,'#432023af');g.addColorStop(.52,'#47202263');g.addColorStop(1,'#47192100');
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  });
  const shadeMat=new T.MeshBasicMaterial({map:shadeMap,transparent:true,depthWrite:false,opacity:.66});
  function shade(p,x,y,z,w,d){
    const o=mesh(p,geo('plane',()=>new T.PlaneGeometry()),shadeMat,x,y+.008,z);
    o.scale.set(w,d,1);o.rotation.x=-PI/2;return o;
  }
  const dark='#183f39',green='#146052',mint='#398473',oak='#bd6a38',wood='#79432d',gold='#ecac4d',cream='#fff1ca',red='#ef5430',ink='#34212a',terra='#cf5f39';
  const lit=new T.MeshBasicMaterial({color:0xffe49b});
  const inside=new T.MeshLambertMaterial({color:0xf6bc6d,emissive:0xff9529,emissiveIntensity:.4});
  const glass=new T.MeshLambertMaterial({color:0x38585b,emissive:0xff9a43,emissiveIntensity:.08});
  const glows=[];
  const halo=paint(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'#fff0b0');g.addColorStop(.22,'#ffb95190');g.addColorStop(1,'#ff8d2400');
    c.fillStyle=g;c.fillRect(0,0,128,128);
  });
  function glow(x,y,z,size){
    const o=put(scene,new T.Sprite(new T.SpriteMaterial({map:halo,transparent:true,depthWrite:false,blending:T.AdditiveBlending})),x,y,z);
    o.scale.setScalar(size);glows.push(o);
  }
  // 거리와 인근 주택은 시점이 움직일 때 전경보다 천천히 흘러가도록 뒤쪽에 놓는다.
  box(root,'#9da593',0,-.46,23,124,.4,64);
  box(root,'#9c9992',0,-.21,12,85,.12,12);
  box(root,'#e8c19e',0,-.14,-2,70,.22,8);
  for(let i=-22;i<=22;i++){
    for(let j=0;j<6;j++)box(root,pick(['#eacbab','#f1d3b6','#edd1b4','#eac6a5']),i*1.14+j%2*.57,-.09,1.74+j*.78,1.132,.18,.772,.012);
    box(root,'#ffdfbc',i*1.14,-.1,6.21,1.128,.22,.35,.028);
    if(i%2===0)box(root,cream,i*1.14,-.14,6.79,1.24,.02,.075);
  }
  for(let i=0;i<13;i++)box(root,'#fff3d5',4,-.14,7.52+i*.78,2.55,.02,.4);
  const far=group(scene);
  // 세로 화면의 보도 끝까지 이어지는 건너편 화단은 낮은 시점에서 창구를 가리지 않게 별도 배치한다.
  const verge=group(scene);
  box(verge,'#dfba9b',0,-.12,29,80,.16,22);
  for(let i=-11;i<=11;i++){
    box(verge,cream,i*1.7,-.05,17.9,1.685,.21,.44);
    for(let j=0;j<6;j++){
      const d=.6+.3*sin(i+j);
      ball(verge,j%3?'#8ead51':'#669259',i*1.7+cos(j),.12+.1*j,19.51+sin(j),d,d,d,9);
    }
  }
  for(let i=-10;i<=10;i++){
    const x=i*3.9,z=-12-rand()*7,h=2.3+rand()*1.48;
    box(far,pick(['#f6ceb2','#e5b09a','#ffdea9','#bacebc','#daada3']),x,h/2,z,3.83,h,4);
    box(far,'#ffebc9',x,h,z,4,.23,4.2);
    box(far,'#c78968',x,h+.11,z,3.96,.14,4.13);
    for(let k=1;k<h-.4;k+=1.45)for(let d=-1;d<=1;d++){
      box(far,glass,x+d*1.12,k,z+2,.66,.9,.06);
      box(far,'#fff1ce',x+d*1.12,k-.45,z+2.06,.86,.12,.2);
    }
  }
  const clouds=[];
  for(let i=-5;i<=5;i++){
    const g=group(scene,7*i,4.3+rand()*2.8,-10-rand()*7);
    for(let j=-2;j<=2;j++)ball(g,'#fff9eb',j*.81,0,0,1.36,1.27-Math.abs(j)*.36,1,10);
    clouds.push(g);
  }
  function crown(p,x,y,z,r,colors){
    for(let i=0;i<24;i++){
      const a=i*2.4,dy=i/12-1,w=r*Math.sqrt(1-dy*dy)*.75;
      const size=r*(.35+rand()*.24);
      ball(p,pick(colors),x+w*cos(a),y+r*.74*dy,z+w*sin(a),size,size*.92,size,8);
    }
  }
  function tree(p,x,z,h,r,colors){
    shade(p,x,0,z,3,2.1);
    cyl(p,'#875339',x,h*.46,z,.13,h*.92,.24,9);
    for(let i of [-1,1])rod(p,'#875339',[x,h*.36,z],[x+i*.85,h*.86,z+.18],.113);
    crown(p,x,h,z,r,colors);
  }
  const leaves=['#588756','#75a653','#95b64c','#acc556','#71973b'];
  const bloom=['#ffa4a4','#ffb6ae','#f5838b','#ffccd0','#ff9a97'];
  for(let i=-8;i<=8;i++)tree(far,i*3.6,-6-rand()*2,2.46+rand()*1.19,1.69,i%4?leaves:bloom);
  tree(root,-6.7,1.13,3.94,1.86,bloom);
  tree(root,7.88,-.47,4.18,1.86,leaves);
  tree(root,19.32,.9,4.2,1.74,bloom);
  tree(root,-10.1,1.1,3.76,1.87,leaves);
  // 1층 창구는 안쪽 선반, 바깥 카운터와 깊이를 달리해 가까이서도 입체감을 남긴다.
  shade(root,0,0,1,13,4);
  box(root,'#f6d299',0,2.24,-1.64,8.2,4.48,3.75,.07);
  box(root,green,0,.62,-1.42,8.32,1.23,4.44,.035);
  box(root,dark,0,.12,-1.32,8.45,.23,4.65,.035);
  box(root,inside,-1.16,2.19,.27,5.24,2.21,.06);
  for(let x=-3.6;x<1.5;x+=.31)box(root,'#ce884c',x,2.2,.313,.023,2.3,.03);
  for(let x of [-3.91,1.55,3.91]){
    box(root,cream,x,2.14,.65,.4,2.64,.86,.04);
    box(root,green,x,2.26,1.09,.24,2.53,.17,.025);
    box(root,dark,x,1.25,1.13,.34,.21,.23,.02);
  }
  for(let i=0;i<30;i++)box(root,green,-3.91+i*.27,.69,.9,.258,1,.43,.017);
  box(root,dark,-1.2,1.09,1.1,5.63,.21,.78,.045);
  box(root,oak,-1.2,1.25,1.15,5.73,.17,1,.05);
  box(root,'#f4b570',-1.2,1.34,1.15,5.72,.05,.99,.02);
  box(root,dark,2.74,1.62,.67,1.99,3.28,.75,.04);
  box(root,mint,2.74,1.54,1.09,1.77,3.01,.15,.025);
  box(root,glass,2.74,1.91,1.2,1.52,1.95,.1);
  for(let x of [2.74])box(root,green,x,1.92,1.27,.065,2,.07);
  for(let y of [1.66,2.42])box(root,green,2.74,y,1.27,1.57,.068,.07);
  box(root,dark,2.74,.53,1.18,1.48,.65,.07,.04);
  box(root,green,2.74,.53,1.23,1.34,.53,.06,.03);
  box(root,gold,2.06,1.33,1.36,.09,.52,.085,.04);
  box(root,'#94614a',2.74,.055,1.63,1.82,.11,.8,.055);
  for(let i=0;i<13;i++)box(root,'#c28a50',1.96+i*.13,.114,1.63,.103,.018,.7);
  const open=group(root,2.79,1.96,1.38);open.rotation.z=.08;
  for(let sign of [-1,1])rod(open,wood,[0,.56,0],[.4*sign,.15,0],.015);
  box(open,cream,0,0,0,1.08,.45,.07,.05);label(open,'OPEN',green,0,0,.04,.9,.35);
  for(let z=-3.2;z<.36;z+=.33)box(root,'#e8b57c',4.101,2.46,z,.04,2.5,.035);
  for(let z of [-2.3,-.4]){
    box(root,cream,4.13,2.27,z,.2,1.94,1.53,.04);
    box(root,glass,4.26,2.27,z,.08,1.68,1.28);
    for(let i of [-1,1])box(root,green,4.33,2.27,z+i*.65,.1,1.79,.12);
    box(root,green,4.33,2.27,z,.1,1.79,.07);
    box(root,green,4.33,2.51,z,.1,.08,1.4);
    box(root,oak,4.36,1.39,z,.41,.14,1.62,.025);
  }
  // 분할 차양은 둥근 끝단과 접힌 경사를 각각 모델링한다.
  box(root,dark,0,3.91,-1.06,8.58,1.27,4.57,.085);
  box(root,green,0,3.94,1.23,8.3,1.16,.12,.055);
  for(let y of [3.44,4.42])box(root,gold,0,y,1.313,8.19,.044,.04);
  for(let x of [-4.08,4.08])box(root,gold,x,3.93,1.313,.04,.99,.04);
  label(root,'CATNAP COFFEE','#fff2cd',0,3.975,1.322,6.73,.89,'Georgia,serif');
  for(let x of [-3.74,3.74]){
    ball(root,gold,x,3.91,1.326,.115,.091,.041);
    for(let j of [-1,0,1])ball(root,gold,x+j*.114,4.048-.05*Math.abs(j),1.334,.047,.062,.037);
  }
  box(root,'#f6bd74',0,4.57,-1.05,8.87,.21,4.97,.085);
  // 옥상 전구는 처마선을 따라 달고 밤에만 빛 번짐을 더한다.
  for(let i=-8;i<=8;i++){
    const x=i*.502,y=4.606-.043*cos(i*PI*.5);
    if(i>-8)rod(root,wood,[x-.502,4.606-.043*cos((i-1)*PI*.5),1.48],[x,y,1.48],.011);
    cyl(root,wood,x,y-.024,1.48,.029,.052);
    ball(root,lit,x,y-.084,1.48,.053,.064,.053,10);glow(x,y-.08,1.52,.56);
  }
  box(root,dark,0,4.73,-1.11,8.93,.19,5.12,.07);
  box(root,'#287265',0,4.91,-1.23,8.55,.29,4.58,.075);
  for(let i=0;i<27;i++)box(root,green,-4.16+i*.32,5.05,-1.22,.057,.075,4.54,.025);
  for(let i=0;i<17;i++){
    const x=(i-8)*.5,c=i%2?cream:red;
    box(root,c,x,3.325,1.64,.501,.097,1.23,.025).rotation.x=.42;
    box(root,c,x,3.015,2.182,.501,.158,.098,.015);
    ball(root,c,x,2.943,2.18,.25,.18,.05);
  }
  // 작은 간판은 건물 옆 골목에서도 찾을 수 있게 내민다.
  box(root,dark,4.83,4.33,.76,1.5,.1,.13,.035);
  for(let x of [4.79,5.25])cyl(root,wood,x,4.07,.76,.026,.51);
  const disc=(p,c,x,y,z,r,d)=>{const o=cyl(p,c,x,y,z,r,d,r,48);o.rotation.x=PI/2;return o};
  disc(root,gold,5,3.52,.77,.696,.17);disc(root,cream,5,3.52,.88,.61,.09);
  ring(root,green,5.15,3.48,.958,.122,.04);
  ball(root,green,4.94,3.49,.943,.238,.19,.052);
  box(root,cream,4.94,3.7,1,.54,.29,.02);
  box(root,green,4.96,3.26,.974,.58,.042,.04,.02);
  for(let x of [4.87,5.02])rod(root,terra,[x,3.68,.979],[x+.04,3.83,.979],.026);

  // 바리스타의 얼굴과 앞발은 서로 독립적으로 움직인다.
  const fur='#ff922f',stripe='#bf5225',white='#fff4d7';
  function catHead(p){
    const head=group(p);
    for(const side of [-1,1]){
      const ear=group(head,.396*side,.363,0);
      ear.rotation.z=-side*.36;
      cyl(ear,fur,0,.064,0,.047,.52,.272,24).scale.z=.169;
      cyl(ear,'#fe9683',0,.095,.098,.015,.344,.17).scale.z=.085;
    }
    ball(head,fur,0,0,0,.69,.557,.519,36);
    ball(head,white,0,-.142,.336,.523,.347,.208,32);
    for(let i of [-1,0,1]){
      const o=ball(head,stripe,i*.15,.406,.321-Math.abs(i)*.03,.053,.147,.051,14);
      o.rotation.x=-.88;
    }
    const eyes=[];
    for(const side of [-1,1]){
      const eye=group(head,side*.239,.006,.508);eyes.push(eye);
      ball(eye,ink,0,0,0,.05,.071,.039);
      ball(eye,'#ffffff',.011,.022,.036,.013);
      ball(head,'#ff9982',side*.373,-.096,.49,.078,.04,.021);
      for(let i=0;i<2;i++){
        rod(head,wood,[side*.464,-.142+.063*i,.414],[side*.766,-.204+.129*i,.36],.012);
        ball(head,stripe,side*.571,.112-.137*i,.255,.085,.035,.073).rotation.z=side*.23;
      }
      const mouth=mesh(head,new T.TorusGeometry(.064,.012,6,16,PI),ink,side*.063,-.129,.551);
      mouth.rotation.z=PI;
    }
    ball(head,'#742f28',0,-.085,.556,.043,.027,.028);
    return {head,eyes};
  }
  const cat=group(scene,-1.01,1.28,1.11),{head,eyes}=catHead(cat);
  head.position.y=.78;
  ball(cat,white,0,.183,0,.427,.436,.342);
  box(cat,green,0,.12,.274,.51,.28,.1,.05);
  ball(cat,gold,0,.228,.35,.064);
  const paws=[];
  for(const i of [-1,1]){
    const paw=group(cat,i*.376,.143,.414);
    ball(paw,white,0,0,0,.152,.128,.157);paws.push(paw);
    for(let d of [-1,1])ball(paw,'#e7b697',d*.039,-.012,.154,.008,.033,.007);
    shade(root,-1.01+i*.376,1.37,1.51,.5,.31);
  }
  // 커피 머신, 원두 통, 메뉴판과 수령대
  for(let y of [1.65,2.26]){
    box(root,wood,-2.42,y,.543,2.28,.1,.43,.028);
    for(let i=0;i<6;i++){
      const x=-3.33+i*.365;
      cyl(root,pick([cream,red,mint,wood]),x,y+.214,.56,.124,.321,.125);
      cyl(root,wood,x,y+.384,.56,.134,.062);
      box(root,cream,x,y+.21,.686,.143,.118,.012);
    }
  }
  box(root,'#462f27',.56,2.162,.42,1.39,1.45,.128,.05);
  box(root,dark,.56,2.162,.497,1.27,1.32,.045);
  label(root,'MENU',cream,.56,2.53,.526,1,.3,'Georgia');
  for(let i=0;i<3;i++){
    box(root,cream,.39,2.25-i*.216,.528,.68-i*.066,.024,.01);
    box(root,gold,.982,2.25-i*.216,.528,.185,.034,.01);
  }
  for(let x of [-3.26,-1.98,.97]){
    cyl(root,wood,x,2.905,1.04,.019,.64);
    cyl(root,green,x,2.656,1.04,.102,.221,.256);
    cyl(root,gold,x,2.558,1.04,.264,.038);
    ball(root,lit,x,2.493,1.04,.114);
    glow(x,2.45,1.15,.96);
  }
  box(root,'#b83524',-2.89,1.729,1.14,1.26,.698,.578,.098);
  box(root,'#f85b3b',-2.89,1.994,1.34,1.29,.273,.447,.074);
  box(root,'#59322a',-2.89,1.659,1.442,1.07,.358,.14,.036);
  box(root,cream,-2.89,1.451,1.454,1.19,.111,.41,.023);
  for(let i=0;i<3;i++)disc(root,gold,-3.26+i*.36,2,1.578,.058,.055);
  for(let x of [-3.12,-2.67]){
    cyl(root,cream,x,1.621,1.56,.109,.215,.083);
    cyl(root,wood,x,1.819,1.56,.087,.112);
    cyl(root,cream,x,2.227,1.27,.121,.208,.094);
  }
  const pos=group(root,.845,1.38,1.35);
  cyl(pos,dark,0,.16,0,.069,.38);
  box(pos,dark,0,.422,0,.775,.527,.095,.05).rotation.x=-.229;
  box(pos,mint,0,.425,.049,.688,.441,.02,.014).rotation.x=-.229;
  label(pos,'POS',cream,0,.449,.1,.488,.239).rotation.x=-.229;
  const tray=group(scene,-.68,1.381,1.739);
  function cup(p,x,y,z,s=1){
    const g=group(p,x,y,z);g.scale.setScalar(s);
    cyl(g,white,0,.168,0,.148,.336,.11);
    cyl(g,green,0,.17,0,.144,.169,.123);
    cyl(g,dark,0,.356,0,.168,.065);
    cyl(g,dark,0,.396,0,.136,.033);
    disc(g,cream,0,.166,.139,.056,.022);
    shade(g,0,0,0,.5,.43);return g;
  }
  // 컵을 받치도록 창구 선반을 앞으로 내밀고 접수한 수량에 맞춰 한 잔씩 올린다.
  box(root,oak,-.87,1.28,1.73,3.68,.166,.427,.059);
  box(root,'#f4b570',-.87,1.35,1.726,3.61,.032,.362,.016);
  // 식재와 꽃은 색과 길이만 바꿔 반복해도 가벼운 저다각형으로 만든다.
  function plant(p,x,y,z,s,c=terra,flowers=false){
    const pot=group(p,x,y,z);pot.scale.setScalar(s);
    shade(pot,0,0,0,1.5,1.2);
    cyl(pot,c,0,.328,0,.394,.65,.272);cyl(pot,c,0,.638,0,.438,.136);
    cyl(pot,wood,0,.71,0,.368,.018);
    for(let i=0;i<16;i++){
      const a=i*2.4,l=.15+rand()*.29;
      const g=group(pot);g.rotation.y=a;
      ball(g,pick(leaves),l,.939+rand()*.15,0,.114,.24+rand()*.281,.158,8).rotation.z=-l*2.31;
      if(flowers&&i%2===0){
        const col=pick([cream,'#ffaa12','#ff5734','#ff8f83']);
        ball(g,col,l*1.16,1.298+rand()*.26,0,.133,.108,.13,8);
      }
    }
  }
  for(let x of [-4.17,1.58,4.18])plant(root,x,0,1.75,x<0?1.19:.86,terra,x>0);
  for(let x of [-3.52,1.38])plant(root,x,1.37,1.32,.357,cream,true);
  for(let i=0;i<12;i++){
    const x=i*.71-3.91;
    if(Math.abs(x)<1.66)continue;
    plant(root,x,4.99,.12,.55+rand()*.33,terra,i%2===0);
  }
  // 옥상의 큼직한 테이크아웃 컵 조형물
  const roof=group(root,0,5.069,-.708);
  roof.rotation.z=-.105;
  cyl(roof,cream,0,.628,0,.645,1.27,.487,48);
  cyl(roof,terra,0,.628,0,.613,.681,.528,48);
  cyl(roof,dark,0,1.298,0,.734,.146,.734,48);
  cyl(roof,green,0,1.422,0,.584,.134,.653,48);
  disc(roof,cream,0,.639,.573,.241,.049);
  for(let i of [-1,1])ball(roof,terra,i*.058,.64,.611,.073,.12,.016).rotation.z=-i*.72;
  const board=group(root,-2.62,.01,2.405);board.rotation.y=.135;
  shade(board,0,0,0,1.69,1.13);
  for(let i of [-1,1]){
    for(let j of [-1,1])box(board,oak,.53*i,.747,.157*j,.09,1.53,.1,.021).rotation.x=-j*.206;
  }
  box(board,oak,0,.89,.152,1.15,1.321,.123,.048).rotation.x=-.114;
  box(board,dark,0,.89,.226,1.011,1.175,.086,.03).rotation.x=-.114;
  label(board,'Coffee',cream,0,1.22,.245,.857,.298,'Georgia').rotation.x=-.114;
  label(board,'3,500',cream,0,.549,.32,.692,.234).rotation.x=-.114;
  ball(board,cream,-.022,.867,.303,.178,.153,.054);
  ring(board,cream,.136,.893,.31,.087,.021);
  box(board,cream,0,.714,.323,.48,.021,.016);
  // 노천 테이블과 의자, 화단, 가로등이 보도의 실제 크기를 가늠하게 해 준다.
  function table(x,z){
    const g=group(root,x,0,z);
    shade(g,0,0,0,2.26,1.7);
    cyl(g,dark,0,.385,0,.078,.77);
    cyl(g,dark,0,.074,0,.318,.135,.36);
    cyl(g,oak,0,.836,0,.714,.107,.714,36);
    cyl(g,'#ffc276',0,.902,0,.696,.036,.696,36);
    cup(g,.153,.93,0,.88);plant(g,-.22,.93,.017,.32,cream,true);
    for(let i of [-1,1]){
      const o=group(g,i*.962,0,.19);o.rotation.y=-i*1.82;
      cyl(o,green,0,.501,0,.341,.106);
      for(let a of [-1,1]){
        for(let b of [-1,1])rod(o,dark,[.233*a,0,b*.223],[.198*a,.491,b*.187],.033);
        rod(o,dark,[.21*a,.501,-.161],[.241*a,1.01,-.259],.037);
      }
      box(o,mint,0,.994,-.248,.689,.265,.119,.079);
    }
  }
  table(5.22,3.13);table(-5.304,3.71);
  function lamp(x,z){
    shade(root,x,0,z,1,1);
    cyl(root,dark,x,1.683,z,.049,3.361,.097);
    cyl(root,dark,x,.26,z,.147,.54,.192);
    for(let y of [.496,2.98,3.155])cyl(root,gold,x,y,z,.113,.116);
    cyl(root,dark,x,3.189,z,.25,.178,.103);
    cyl(root,lit,x,3.611,z,.298,.701,.211,8);
    for(let i of [-1,1])for(let j of [-1,1])rod(root,dark,[x+i*.151,3.263,z+j*.151],[x+i*.217,3.965,z+j*.217],.023);
    cyl(root,dark,x,4.08,z,.048,.346,.46,8);
    ball(root,gold,x,4.291,z,.077);
    glow(x,3.58,z+.284,2.2);
  }
  lamp(-7.22,4.044);lamp(7.21,3.96);lamp(18.41,3.21);
  for(let i of [-1,1]){
    box(root,wood,i<0?-9.2:20.3,.373,2,i<0?4:3,.75,1,.074);
    for(let j=0;j<5;j++)crown(root,i*(7.35+j*.927)+(i>0?11.6-j*.26:0),1,2,.647,leaves);
  }
  for(let i=0;i<130;i++){
    const x=rand()*19-9.5,z=rand()*5+1.4;
    if(Math.abs(x)<2.5&&rand()>.15)continue;
    ball(root,pick([...bloom,'#ffc969']),x,.023,z,.06,.014,.035,6).rotation.y=rand()*PI;
  }

  // 장식의 위치와 색을 정점에 미리 반영한다. 움직이지 않는 장면의 그림자도 조명이 바뀔 때만 갱신한다.
  const vertexMat=new T.MeshLambertMaterial({vertexColors:true});
  function pack(parent,cast=true){
    parent.updateWorldMatrix(true,true);
    const batches=new Map(),inv=parent.matrixWorld.clone().invert();
    parent.traverse(o=>{
      if(!o.isMesh)return;
      const m=o.material,plain=m.isMeshLambertMaterial&&!m.emissive.getHex();
      const key=plain?vertexMat:m;
      if(!batches.has(key))batches.set(key,[]);
      const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
      g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,o.matrixWorld));
      if(plain){
        const a=new Float32Array(g.attributes.position.count*3);
        for(let i=0;i<a.length;i+=3)m.color.toArray(a,i);
        g.setAttribute('color',new T.BufferAttribute(a,3));
      }
      batches.get(key).push(g);
    });
    parent.clear();
    for(const [material,parts] of batches){
      const o=mesh(parent,T.mergeGeometries(parts),material,0,0,0);
      o.castShadow=cast&&!material.transparent;
    }
  }
  const street=buildStreet({T,root,scene,group,box,cyl,ball,rod,shade,cup,plant,table,disc,mat,label,pack,lit,glass,cat,head,paws,PI});
  // 공동 매장 페이지에서만 접속자 캐릭터를 만들고 개인 체험의 3D 자산은 그대로 유지한다.
  const crowd=window.sharedVisitors?.({scene,group,box,cyl,ball,shade,label,pack,camera,gap:street.gap});
  let shop=0,followUntil=0;
  // 식당 옆 블록의 본사. POS의 매장 인덱스와 분리하고, 유리문 안쪽에 실제 상담실을 만든다.
  const hqX=street.gap*2,hall=group(scene,hqX),doors=[],screens=[];
  const jade='#14565a',navy='#12373e',aqua='#71bdb1',ivory='#ffeac2';
  for(let i=-33;i<=33;i++){
    if(i>=-22&&i<=22)continue;
    for(let j=0;j<6;j++)box(root,(i+j)%2?'#f1d3b6':'#eacbab',i*1.14+j%2*.57,-.09,1.74+j*.78,1.132,.18,.772,.012);
    box(root,'#ffdfbc',i*1.14,-.1,6.21,1.128,.22,.35,.028);
    if(i%2===0)box(root,cream,i*1.14,-.14,6.79,1.24,.02,.075);
  }
  tree(root,hqX+6,1.32,4.13,1.96,leaves);
  lamp(hqX+5.41,3.83);
  shade(hall,0,0,1,12,5);
  box(hall,ivory,0,3.58,-2.32,8.86,7.12,3.23,.17);
  box(hall,jade,0,1.9,-.68,8.67,3.8,.18);
  // 2층 연속창, 모서리 기둥, 옥상 공조기와 통신 안테나
  box(hall,navy,0,5.52,.14,8.86,2.91,2.02,.13);
  for(let i=-4;i<=4;i++){
    box(hall,glass,i*.94,5.79,1.17,.84,1.98,.1,.04);
    box(hall,i%3? '#5b9193':lit,i*.94,5.99,1.23,.76,1.39,.045);
    box(hall,navy,i*.94,5.68,1.27,.83,.077,.04);
  }
  for(const side of [-1,1]){
    for(let j=0;j<4;j++)box(hall,glass,side*4.43,5.7,-3.08+j*1.12,.07,1.97,.98,.025);
    box(hall,ivory,side*4.24,1.96,.32,.45,3.98,2.43,.09);
    box(hall,jade,side*3.19,1.9,1.08,1.77,3.79,.29);
    for(let i=0;i<6;i++)box(hall,aqua,side*(2.53+i*.27),1.9,1.26,.083,3.78,.15,.026);
    plant(hall,side*3.49,.04,1.99,1.29,ivory,true);
    box(hall,lit,side*3.28,2.79,1.41,.16,.66,.21,.07);
    box(hall,'#90aaa1',side*2.92,7.52,-1.56,1.51,.91,1.14,.09);
    for(let j=0;j<5;j++)box(hall,jade,side*2.92,7.33+j*.1,-.98,1.26,.051,.07);
  }
  box(hall,jade,0,7.05,-1.23,9.44,.34,5.65,.13);
  box(hall,ivory,0,7.24,-1.23,9.49,.14,5.69,.06);
  cyl(hall,navy,-3.53,7.99,-1.98,.048,1.65);
  ball(hall,'#ff6246',-3.53,8.83,-1.98,.13);
  box(hall,ivory,0,4.18,-1.08,9.36,.92,6.14,.14);
  box(hall,navy,0,4.26,1.99,6.02,1.21,.22,.1);
  label(hall,'FLOW  본사',cream,.32,4.29,2.111,4.18,.92,'Arial, sans-serif');
  for(let i=0;i<3;i++)box(hall,[aqua,lit,cream][i],-2.48+i*.21,4.12+i*.087,2.12,.146,.31+i*.175,.06,.025);
  for(let i=-2;i<=2;i++)box(hall,lit,i*1.6,3.7,1.63,.68,.05,.16);
  box(hall,wood,0,.06,.51,4.76,.12,2.59);
  box(hall,jade,0,.04,2.21,3.19,.09,1.07,.04);
  for(const side of [-1,1]){
    box(hall,cream,side*.19,.094,2.21,.51,.013,.094).rotation.y=-side*.54;
    const door=group(scene,hqX+side*1.16,0,1.42);
    doors.push({side,door});
    box(door,navy,0,1.91,0,2.32,3.68,.14,.04);
    box(door,'#497f82',0,1.99,.08,2.16,3.25,.06);
    for(let i=0;i<2;i++)box(door,'#80afab',.43-i*.27,2.81,.121,.12+i*.13,1.38,.025).rotation.z=-.57;
    box(door,aqua,0,1.31,.13,2.16,.15,.05);
    box(door,lit,-side*.31,1.58,.2,.086,.77,.12,.042);
    pack(door);
  }
  // 본사 모니터는 선택한 실습명만 비춘다. 응답을 받기 전 임의의 성공 수치를 그리지 않는다.
  box(hall,navy,0,2.97,-.49,4.34,1.15,.16,.09);
  for(const [i,name] of ['SyncFlow','StockFlow','TrafficFlow','SearchFlow','DeployFlow'].entries()){
    const screen=label(scene,name,cream,hqX,3.02,-.393,3.19,.74);
    screen.visible=i===0;screens.push(screen);
  }
  // 본사 현황판은 한 장의 캔버스만 갱신한다. 장부 확인 전에는 0원을 표시하지 않는다.
  const salesDisplay=decal(scene,hqX,3.02,-.393,3.84,.74,()=>{});
  salesDisplay.visible=false;
  box(hall,oak,0,.62,.54,4.42,1.07,.8,.09);
  box(hall,ivory,0,1.15,.54,4.49,.16,.91,.056);
  box(hall,jade,0,.64,.96,2.13,.65,.09,.055);
  label(hall,'FLOW HQ',cream,0,.65,1.02,1.76,.44);
  const clerk=group(hall,-.31,1.16,.06);
  clerk.scale.setScalar(.87);
  const host=catHead(clerk).head;host.position.y=.77;
  ball(clerk,white,0,.16,0,.45,.39,.34);
  for(const side of [-1,1]){
    ball(clerk,navy,side*.65,.78,.01,.119,.255,.24);
    ball(clerk,fur,side*.35,.15,.57,.15,.14,.15);
  }
  rod(clerk,navy,[.67,.74,.08],[.34,.55,.61],.032);
  ball(clerk,navy,.34,.55,.61,.074);
  cup(hall,-1.32,1.23,.61,1.18);
  box(hall,navy,1,1.57,.66,1.21,.72,.084,.049).rotation.x=-.23;
  box(hall,aqua,1,1.59,.718,.19,.19,.02,.01);
  plant(hall,1.94,1.23,.45,.51,ivory);
  pack(hall);
  // 카페 서쪽의 데이터센터. 내부 모니터는 선택한 층만 보여 주고 실측값을 꾸며내지 않는다.
  let liveDisplay,loadBars,indicators;
  const dcX=-18.6,tower=group(scene,dcX),displays=[],blue='#203858',sky='#7de5db',coral='#ff885f';
  shade(tower,0,0,1,12,5);
  box(tower,blue,0,5.54,-2.32,8.76,11.08,3.23,.14);
  box(tower,'#36587d',0,2,-.57,8.66,4,.26);
  for(let floor=1;floor<=4;floor++){
    const y=3.13+floor*1.74;
    box(tower,blue,0,y,.23,8.89,1.76,2.18,.1);
    for(let col=-4;col<=4;col++){
      box(tower,glass,col*.93,y,1.36,.85,1.57,.08,.06);
      box(tower,(floor+col)%4?'#5489a6':lit,col*.93,y+.09,1.42,.72,1.16,.057,.028);
      box(tower,blue,col*.93,y-.34,1.47,.83,.052,.04);
    }
    for(const side of [-1,1])for(let j=0;j<4;j++)
      box(tower,glass,4.43*side,y,-3.12+j*1.16,.088,1.41,.97,.04);
    box(tower,ivory,0,y+.86,-1.14,9.15,.21,5.72,.08);
    box(tower,blue,-3.24,y,1.5,1.62,1.55,.23);
    label(tower,(floor+1)+'F',sky,-3.24,y,1.63,1.01,.74);
  }
  for(const side of [-1,1]){
    box(tower,ivory,side*4.24,2,.36,.45,4,2.5,.09);
    box(tower,blue,side*3.22,2,1.06,1.68,4,.32);
    for(let i=0;i<4;i++)box(tower,sky,side*(2.65+i*.34),2,1.23,.092,3.74,.14,.015);
    plant(tower,side*3.37,.02,2,1.33,ivory,true);
    // 양쪽 서버 랙과 점등된 장비 포트
    box(tower,blue,side*1.83,1.66,.21,1.06,3.26,1.22,.06);
    for(let i=0;i<11;i++){
      box(tower,'#43638b',side*1.83,.31+i*.268,.84,.93,.22,.052,.02);
      for(let j=0;j<4;j++)box(tower,j===0&&i%3===0?coral:sky,side*(1.56+j*.13),.31+i*.268,.88,.074,.074,.04);
    }
    const door=group(scene,dcX+side*1.16,0,1.42);
    doors.push({side,door,dc:true});
    box(door,blue,0,1.91,0,2.32,3.68,.14,.04);
    box(door,'#467994',0,1.99,.08,2.16,3.25,.06);
    box(door,sky,0,1.29,.14,2.13,.15,.05);
    box(door,lit,-side*.31,1.63,.2,.085,.79,.12,.04);
    pack(door);
  }
  box(tower,ivory,0,3.94,-1,9.34,.53,6.13,.1);
  box(tower,blue,0,4,2.09,6.7,1.07,.21,.11);
  label(tower,'IT  데이터센터',cream,.3,4.01,2.21,4.65,.81);
  for(let i=0;i<3;i++)box(tower,[sky,coral,sky][i],-2.65,3.77+i*.23,2.21,.51,.14,.06,.03);
  box(tower,ivory,2.08,11.45,-1.7,3.41,1.24,2.02,.12);
  for(let i=0;i<4;i++)box(tower,blue,2.08,11.26+i*.16,-.66,2.89,.09,.067);
  for(let i=0;i<2;i++){
    cyl(tower,blue,-2.86+i,11.92,-1.6,.064,2.81-i*.87);
    ball(tower,coral,-2.86+i,13.34-i*.435,-1.6,.16);
  }
  box(tower,blue,0,.051,.56,4.72,.1,2.63);
  box(tower,sky,0,.053,2.18,3.72,.11,.97,.05);
  box(tower,blue,0,2.81,-.3,2.65,1.32,.16,.06);
  for(const [i,name] of ['GatewayFlow','EventFlow','NotifyFlow','DataFlow','ObserveFlow'].entries()){
    const screen=label(scene,name,sky,dcX,2.83,-.205,2.34,.53);
    screen.visible=i===0;displays.push(screen);
  }
  // 안내 로봇의 얼굴과 연결 상태등
  box(tower,ivory,0,.73,.52,1.04,1.12,.93,.21);
  box(tower,ivory,0,1.58,.52,1.47,.97,1.07,.23);
  box(tower,blue,0,1.59,1.055,1.22,.69,.12,.058);
  for(const side of [-1,1]){
    ball(tower,sky,.29*side,1.62,1.13,.085,.15,.047);
    ball(tower,coral,.63*side,.83,.57,.18,.37,.26);
  }
  box(tower,coral,0,.83,1,.54,.17,.04);
  pack(tower);
  lamp(dcX+5.68,3.92);tree(root,dcX-5.86,1.3,3.54,1.92,leaves);
  // 배달센터, 상점 두 곳과 주거 블록을 잇는다. 도로 거리는 서버의 m 단위와 구분한다.
  // 서쪽 산업단지. 창고 앞에 트럭을 세우고 발주 공급처와 매장까지 이어진 도로를 놓는다.
  // 산업단지 안의 설비를 처음 입장할 때만 만든다. 원래 매장과 같은 빛과 정사영 카메라를 쓴다.
  // 도심은 광장에 입장할 때만 구성한다. 장식 건물과 도로는 정적으로 합치고 차량과 보행자만 움직인다.
  // 독립된 금융센터에 금고와 다섯 창구를 둔다. 금액과 조명은 확정한 실습 장부에서만 바꾼다.
  // 마트는 독립된 절개 모형이다. 선반과 냉장고는 묶어서 그리고 가격과 재고만 따로 갱신한다.
  const martX=240;
  let shopping=false,marketRoom=null,aisle=0;
  function buildMart(){
    const room=group(scene,martX,0,0),base=group(room),boards=[],packs=[],lights=[];
    const green='#155c49',pine='#123c38',butter='#ffcf65',red='#d44b37',cream='#fff5dc',
      steel='#81a4a1',wood='#b97444',slate='#32454c',sky='#7ddbd2';
    const colors=['#83c8ec','#ffc147','#86b161',red,'#804234',sky,'#de4531','#e5e2ae'];
    const names=['흰우유','순한 라면','도시락','홍로 사과','원두','생수','매운 라면','저지방'];
    box(base,'#9cbc88',0,-.46,-2,68,.6,60);
    for(let i=-8;i<=8;i++){
      let x=i*2.1;
      cyl(base,wood,x,1.63,-7,.24,3.5);
      ball(base,i%2?'#638c59':'#699f7a',x,3.5+i%3*.32,-7,1.95,2.3,1.5,9);
    }
    box(base,wood,0,0,.25,17.2,.48,12,.15);
    for(let i=-7;i<=7;i++)for(let j=-4;j<=5;j++)
      box(base,(i+j)%2?'#f5e4c9':'#f0d8b5',i*1.12,.24,j*1.13,1.1,.045,1.11);
    box(base,pine,0,3,-4.35,17,5.72,.4,.18);
    box(base,green,0,5.4,-4,17,.95,.52,.1);
    label(base,'F L O W    M A R K E T',cream,0,5.42,-3.71,8.7,.69);
    for(const x of [-6.8,6.8]){
      for(let i=0;i<4;i++)box(base,cream,x-.75+i*.5,5.4,-3.7,.25,.58,.02);
      box(base,green,Math.sign(x)*8.25,1.2,.65,.34,2,10);
      box(base,butter,Math.sign(x)*8.25,2.28,.65,.42,.16,10);
    }
    for(let i=-12;i<=12;i++){
      const x=i*.68,c=i%2?cream:'#df5a3e';
      box(base,c,x,4.87,-3.62,.68,.13,1.46).rotation.x=.23;
      box(base,c,x,4.6,-2.93,.68,.31,.14,.06);
    }
    function product(parent,sku,x,y,z){
      const c=colors[sku];
      if(sku===3){
        ball(parent,red,x,y+.17,z,.183,.19,.17,9);
        ball(parent,green,x+.042,y+.36,z,.1,.045,.05,7);
      }else if(sku===5){
        cyl(parent,c,x,y+.22,z,.128,.44,.13,8);
        cyl(parent,green,x,y+.47,z,.076,.09,.08,8);
        cyl(parent,cream,x,y+.2,z,.131,.14,.131,8);
      }else{
        const h=sku===2?.26:sku===0||sku===7?.56:.43;
        box(parent,c,x,y+h/2,z,.335,h,.29);
        box(parent,cream,x,y+h*.61,z+.15,.26,h*.32,.012);
        if(sku===0||sku===7)box(parent,cream,x,y+h+.055,z,.335,.12,.24);
        if(sku===2)box(parent,slate,x,y+.04,z,.38,.1,.33);
      }
    }
    for(let i=0;i<8;i++){
      const x=(i-3.5)*2;
      box(base,steel,x,2.26,-3.72,1.97,4,.19);
      box(base,cream,x-.95,2.24,-3.11,.09,4,1.27);
      box(base,green,x,4.04,-3.03,1.95,.54,1.23);
      label(base,names[i],cream,x,4.05,-2.396,1.76,.38);
      const stock=[];
      for(let j=0;j<3;j++){
        const y=1.09+j*.85;
        box(base,cream,x,y,-3.06,1.91,.11,1.23);
        box(base,steel,x,y,-2.42,1.91,.12,.04);
        for(let k=0;k<4;k++){
          const g=group(room,x+(k-1.5)*.425,y+.058,-2.78);
          product(g,i,0,0,0);stock.push(g);
        }
      }
      packs.push(stock);
      box(base,pine,x,.68,-2.94,1.95,.77,1.18);
      box(base,pine,x,3.64,-2.38,1.94,.39,.12);
      boards.push(label(room,'0,000',butter,x,3.64,-2.29,1.64,.35));
      lights.push(box(room,butter,x,3.39,-2.38,1.86,.09,.12));
    }
    // 앞쪽 시장 가판대와 스트라이프 차양
    for(const side of [-1,1]){
      let x=side*5.66;
      box(base,wood,x,.8,.54,3.88,1.09,2.28,.08);
      for(let k=0;k<3;k++){
        let px=x+(k-1)*1.25;
        box(base,'#714630',px,1.38,.54,1.18,.12,2);
        for(let j=0;j<15;j++)ball(base,side===1?[red,'#87b444',butter][k]:['#eb8d34','#f4cd59','#91bd55'][k],
          px+(j%3-1)*.342,1.56+(j%2)*.06,.55+(Math.floor(j/3)-2)*.36,.18,.19,.18,8);
        for(let z of [-.47,1.55])box(base,'#d9a363',px,1.52,z,1.22,.33,.08);
      }
      for(let dx of [-1.9,1.9])cyl(base,green,x+dx,1.74,.04,.06,2.94);
      for(let i=-4;i<=4;i++){
        let c=i%2?cream:side===1?green:'#e67838';
        box(base,c,x+i*.48,3.22,.23,.48,.12,1.45).rotation.x=.26;
        box(base,c,x+i*.48,2.89,.93,.48,.32,.12,.055);
      }
      box(base,green,x,.99,1.73,3.4,.68,.09);
      label(base,side===1?'오늘의 과일':'산지 직송',cream,x,1,1.79,2.9,.44);
    }
    // 셀프 계산대의 표시창, 벨트와 스캐너
    box(base,green,0,.84,.3,4.65,1.16,1.92,.13);
    box(base,cream,0,1.43,.3,4.88,.18,2.07,.07);
    box(base,slate,-.6,1.53,.29,3.35,.08,1.5);
    for(let i=0;i<10;i++)box(base,steel,-2+i*.32,1.58,.29,.04,.02,1.4);
    box(base,pine,0,1.94,-.45,.22,1.08,.18);
    box(base,pine,0,2.6,-.43,3.38,1.23,.27,.12);
    const till=label(room,'0원',butter,0,2.62,-.28,3.03,.72);
    box(base,red,1.6,1.6,.24,.89,.15,1.27,.04);
    label(base,'SELF CHECKOUT',cream,0,1,1.28,3.61,.4);
    for(let i=0;i<4;i++)product(base,[1,0,2,5][i],i*.57-1.72,1.61,.24);
    box(base,green,0,.29,5.29,5.7,.05,1.1);
    label(base,'FLOW',cream,0,0,6.28,2,.34);
    // 문 앞 보행로와 차도, 가로수를 모형에 배치한다.
    box(base,'#7b9294',0,-.12,10.9,42,.18,4.3);
    box(base,'#f1d9b9',0,-.06,7.54,18,.18,2.58,.06);
    for(let j=-4;j<=4;j++)box(base,cream,j*.56,-.016,10.9,.34,.04,3.52);
    for(let side of [-1,1]){
      for(let j=0;j<6;j++){
        const x=side*(3.2+j*1.12);
        box(base,'#c6b297',x,.13,8.18,1.13,.34,.8,.08);
        ball(base,j%2?'#628c57':'#7da25b',x,.44,8.16,.68,.47,.53,9);
        if(j===4){
          cyl(base,wood,x,1.27,8.1,.18,2.5);
          ball(base,'#507a47',x,2.72,8.1,1.17,1.47,1.14,11);
          ball(base,'#749552',x+.21,3.36,8,1.02,1.01,1.04,10);
        }
      }
      for(let j=0;j<7;j++)box(base,'#f5d37e',side*(3.48+j*1.86),0,10.9,1.12,.03,.085);
    }
    for(let i=0;i<2;i++)box(base,'#dba875',0,.11-i*.094,6.46+i*.33,5.6,.14,.42,.04);
    pack(base,false);
    const trolley=group(room,0,0,4.37);
    for(let dx of [-.73,.73])for(let dz of [-.41,.41]){
      const wheel=cyl(trolley,slate,dx,.47,dz,.19,.12);
      wheel.rotation.x=PI/2;
      rod(trolley,steel,[dx,.46,dz],[dx*1.16,1.66,dz*1.26],.054);
    }
    box(trolley,pine,0,.88,0,1.7,.11,1.05);
    for(let i=0;i<4;i++)for(let z of [-.49,.49])box(trolley,i===3?green:steel,0,.95+i*.23,z,1.76,.056,.06);
    for(let i=0;i<7;i++)for(let z of [-.49,.49])box(trolley,steel,(i-3)*.264,1.26,z,.03,.7,.04);
    for(let x of [-.84,.84])for(let y of [1.1,1.4,1.63])box(trolley,steel,x,y,0,.04,.062,1);
    rod(trolley,red,[-.89,1.72,-.58],[-.89,1.72,.58],.095);
    const groceries=Array.from({length:8},(_,i)=>{
      const g=group(trolley,(i%4-1.5)*.39,1.2+Math.floor(i/4)*.19,i<4?.23:-.21);
      return Array.from({length:8},(_,sku)=>{
        const unit=group(g);product(unit,sku,0,0,0);unit.visible=false;return unit;
      });
    });
    function print(obj,value){
      const map=obj.material.map,canvas=map.image,{width:w,height:h}=canvas,ctx=canvas.getContext('2d');
      ctx.clearRect(0,0,w,h);ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=butter;
      ctx.font='bold '+Math.round(h*.82)+'px Arial';ctx.fillText(value,w/2,h*.52,w*.97);map.needsUpdate=true;
    }
    let goal=0;
    function show(index,s){
      if(!s)return;
      goal=index===2?0:(s.sku-3.5)*1.68;
      print(till,s.total.toLocaleString('ko-KR')+'원');
      // 작은 모형에는 실제 담은 순서 대신 SKU순으로 앞 8개를 펼친다.
      groceries.forEach((options,i)=>options.forEach((g,j)=>g.visible=j===s.cart?.[i]));
      boards.forEach((o,i)=>{
        print(o,index===3||index===4?s.items[i].available+'개':s.items[i].price.toLocaleString('ko-KR'));
        lights[i].material=mat(s.items[i].alert?red:i===s.sku?butter:sky);
        packs[i].forEach((g,j)=>g.visible=j<s.items[i].available);
      });
    }
    return {room,show,tick(dt){trolley.position.x+=(goal-trolley.position.x)*(dt?1-Math.exp(-dt*4):1)}};
  }
  const bankX=179;
  let banking=false,branch=null,deskIndex=0;
  function buildBank(){
    const room=group(scene,bankX,0,0),shell=group(room);
    const ivy='#10594f',pine='#163e3d',brass='#e4ad54',shine='#ffd880',marble='#f7e4ba',
      linen='#fff7df',oak='#ae6340',night='#233c49',clay='#cc6341',metal='#77969b',aqua='#7dd4bc';
    const signs=['예금','송금','지갑','정산','심사'],lamps=[],bars=[],staff=[];
    box(shell,'#82a67e',0,-.46,-4,60,.58,54);
    for(let i=-6;i<=6;i++){
      const h=5+(i*i+3)%7;
      box(shell,i%2?'#87aeac':'#719a9b',i*3.1,h/2,-12,2.86,h,3,.09);
      for(let k=0;k<6;k++)box(shell,'#bad5cc',i*3.1,h-.7-k*.92,-10.47,2.36,.46,.04);
    }
    box(shell,marble,0,0,.5,17.4,.44,11.7,.18);
    for(let i=-7;i<=7;i++)for(let j=-2;j<=4;j++)
      box(shell,(i+j)%2?'#ecd8b6':'#f8eace',i*1.1,.22,j*1.2,1.08,.06,1.18);
    // 후면의 아치형 금고와 금괴 선반
    box(shell,ivy,0,3.33,-3.9,16.5,6.55,.6,.15);
    for(const x of [-7.7,-2.73,2.73,7.7]){
      cyl(shell,linen,x,3.28,-3.26,.25,5.85,.31);
      for(const y of [.56,5.97])cyl(shell,brass,x,y,-3.26,.39,.34);
    }
    box(shell,pine,0,6.26,-3.4,17,.46,1.35,.12);
    box(shell,brass,0,6,-3.4,16.8,.09,1.22);
    label(shell,'FLOW    BANK',linen,0,6.32,-2.695,5.6,.44);
    const disc=(p,x,y,z,r,d,c)=>{const o=cyl(p,c,x,y,z,r,d,r,48);o.rotation.x=Math.PI/2;return o};
    disc(shell,0,3.15,-3.41,2.49,.38,brass);
    disc(shell,0,3.15,-3.16,2.28,.36,night);
    disc(shell,0,3.15,-2.95,2.04,.11,pine);
    for(let j=0;j<3;j++){
      box(shell,oak,0,1.8+j*.74,-2.64,2.85,.09,.47);
      for(let k=-2;k<=2;k++)box(shell,k%2?shine:brass,k*.49,2.04+j*.74,-2.65,.45,.32,.32,.05);
    }
    const hinge=group(room,-2.14,3.15,-2.34),door=group(hinge,2.14,0,0);
    disc(door,0,0,0,2.07,.34,metal);disc(door,0,0,.19,1.88,.15,pine);disc(door,0,0,.28,1.56,.14,ivy);
    const wheel=group(door,0,0,.44);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      disc(door,1.73*cos(a),1.73*sin(a),.3,.068,.05,shine);
      if(!(i%2)){
        rod(wheel,brass,[0,0,0],[1.18*cos(a),1.18*sin(a),0],.065);
        ball(wheel,shine,1.18*cos(a),1.18*sin(a),0,.11);
      }
    }
    disc(wheel,0,0,.04,.43,.2,shine);label(wheel,'₩',pine,0,.01,.15,.57,.56);
    // 뒤쪽의 두 전광판은 실제 잔액과 보류 수를 보여 준다.
    function board(x,title){
      box(shell,brass,x,3.83,-3.25,3.94,2,.4,.13);
      box(shell,night,x,3.83,-3,3.71,1.78,.14,.08);
      label(shell,title,aqua,x,4.24,-2.91,2.84,.35);
      return label(room,'0',linen,x,3.58,-2.9,3.38,.62);
    }
    const walletBoard=board(-5.16,'가상 지갑'),pendingBoard=board(5.16,'심사 보류');
    function write(obj,text){
      const tex=obj.material.map,canvas=tex.image,ctx=canvas.getContext('2d'),{width:w,height:h}=canvas;
      ctx.clearRect(0,0,w,h);ctx.fillStyle=linen;ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='bold '+Math.round(h*.8)+'px Arial, sans-serif';ctx.fillText(text,w/2,h*.54,w*.98);tex.needsUpdate=true;
    }
    for(const sign of [-1,1]){
      for(let i=0;i<6;i++)box(shell,oak,sign*(3.24+i*.75),1.31,-3.29,.14,1.9,.15);
      for(const z of [-.8,4.74]){
        const x=7.52*sign;
        cyl(shell,clay,x,.73,z,.54,.93,.36);
        cyl(shell,oak,x,1.5,z,.086,.8);
        for(let i=-1;i<=1;i++)ball(shell,i?'#66aa6f':'#46875a',x+i*.32,1.95-Math.abs(i)*.34,z,.51,.72,.55);
      }
    }
    // 다섯 창구에 테두리 조명, 직원, 모니터, 금액 단말기를 놓는다.
    for(let i=0;i<5;i++){
      const x=(i-2)*2.71;
      box(shell,pine,x,.86,1.98,2.59,1.24,1.19,.09);
      box(shell,ivy,x,.9,2.59,2.25,.84,.07,.05);
      box(shell,oak,x,1.53,1.98,2.69,.2,1.38,.055);
      lamps.push(box(room,shine,x,1.38,2.63,2.43,.08,.06,.018));
      label(shell,signs[i],linen,x,.92,2.645,1.1,.42);
      const teller=group(room,x+.3,0,.98);
      staff.push(teller);
      cyl(teller,i%2?night:ivy,0,1.48,0,.27,.86,.44);
      ball(teller,'#f7c194',0,2.15,0,.385,.405,.38);
      ball(teller,i%2?oak:'#503830',0,2.33,-.063,.41,.29,.4);
      for(let s of [-1,1]){
        ball(teller,night,s*.144,2.12,.35,.036,.053,.04,8);
        rod(teller,linen,[s*.29,1.77,0],[s*.34,1.63,.46],.104);
      }
      box(shell,night,x-.48,1.98,1.96,.84,.58,.11,.04);
      box(shell,metal,x-.48,1.7,1.96,.12,.34,.14);
      box(shell,brass,x+.48,1.67,2.22,.7,.09,.4,.03);
      const pad=group(room,x,.28,3.75);
      for(let j=0;j<5;j++)bars.push(box(pad,brass,(j-2)*.32,.04,0,.28,.13,.63,.04));
    }
    // 1층의 투명 이송로는 잔액을 바꾸지 않는 시각적 안내다.
    for(let side of [-1,1])rod(shell,brass,[-5.5,.39,4.84+side*.22],[5.5,.39,4.84+side*.22],.04);
    const carrier=group(room,0,.52,4.84);
    for(let i=0;i<4;i++)cyl(carrier,shine,0,i*.072,0,.27,.063);
    for(let i=0;i<3;i++)box(shell,marble,0,.13-i*.12,6.1+i*.4,7.5,.22,.6,.04);
    pack(shell,false);
    // 가상 결제 화면에서는 확정 이벤트 순번이 바뀔 때만 이송한다. 기존 은행의 연출은 유지한다.
    let payment=null,launch=0;
    let clock=0,active=0,doorGoal=0,open=0,danger=false;
    function show(index,s){
      active=index;doorGoal=index===0||index===3 ? .83 : 0;
      if(s?.payment?.seq!==payment?.seq)launch=clock;
      payment=s?.payment||null;
      if(s){write(walletBoard,s.wallet.toLocaleString('ko-KR')+'원');write(pendingBoard,s.hold+'건');danger=s.hold>0}
      lamps.forEach((o,i)=>o.material=mat(i===4&&danger?clay:i===active?shine:metal));
      bars.forEach((o,j)=>o.material=mat(Math.floor(j/5)===active?brass:'#c5b799'));
    }
    function tick(dt){
      clock+=dt;open+=(doorGoal-open)*(dt?1-Math.exp(-dt*3):1);
      hinge.rotation.y=-open;wheel.rotation.z=open*2;
      if(payment){
        const t=dt?Math.min(1,(clock-launch)/2.4):1;
        carrier.position.x=(payment.kind==='refund'?-1:1)*5.36*(2*t-1);
        carrier.visible=payment.seq>0&&payment.kind!=='declined';
        if(payment.score>=30)lamps[4].material=mat(clay);
      }else{carrier.visible=true;carrier.position.x=dt?5.36*sin(clock*.64):(active-2)*2.68}
      staff.forEach((o,i)=>o.rotation.y=dt&&i===active?sin(clock*1.4)*.22:0);
      bars.forEach((o,j)=>{o.position.y=Math.floor(j/5)===active ? .2+.08*sin(clock*3+j):.04});
    }
    return {room,show,tick};
  }
  const metroX=118;
  let district=null,metro=false,districtTab=0;
  function buildDistrict(){
    const block=group(scene,metroX,0,0),base=group(block);
    const dark='#224657',teal='#087967',leaf='#6cad65',tile='#e9d6b0',sunny='#ffb82d',ice='#97ced9',iv='#fff5d9',rose='#ed663d',blueBus='#307ab0';
    const slab=(x,z,w,d,c=tile,h=.11)=>box(base,c,x,h/2,z,w,h,d,.04);
    box(base,'#91b986',0,-.24,-1,88,.35,76);
    box(base,'#676f78',0,-.02,-1,26,.1,20);
    slab(0,-1,19,13.3);
    for(let i=-9;i<=9;i++){
      for(const z of [-9.15,7.17])slab(i*1.22,z,.64,.068,iv,.05);
      if(i>-6&&i<7)for(const x of [-11.12,11.12])slab(x,i*1.2,.07,.67,iv,.05);
    }
    for(let i=0;i<7;i++)slab(3.32,5.94+i*.4,1.63,.19,iv,.052);
    // 원경과 가로수
    for(let i=-7;i<=7;i++){
      const h=4+((i+9)*7)%6,x=i*3.8;
      box(base,[ice,'#82adbb','#6299ae'][Math.abs(i)%3],x,h/2,-15,3.5,h,4,.15);
      for(let j=1;j<h;j++)for(let k=-1;k<=1;k++)box(base,j%4===0?'#fff0b3':'#c3e3df',x+k,j,-12.96,.61,.49,.05);
    }
    function tree(x,z,h){
      cyl(base,'#935737',x,h*.43,z,.11,h*.84);
      ball(base,leaf,x,h*.86,z,h*.42,h*.55,h*.42,9);
      ball(base,'#8ec461',x-.11,h*1.18,z,h*.31,h*.35,h*.31,9);
    }
    for(const s of [-1,1]){
      for(let i=0;i<9;i++)tree(s*(13.9+(i%2)),i*2.4-10,1.76+(i%3)*.36);
      for(const x of [5.35,7.25,8.74])tree(s*x,-6,2.21);
      for(const z of [-1,4.64]){
        cyl(base,dark,9.21*s,1.68,z,.063,3.2);
        cyl(base,sunny,9.21*s,3.21,z,.26,.35);
        cyl(base,dark,9.21*s,3.44,z,.31,.12);
      }
    }
    // 공연장 캐노피, 유리 출입구, 대형 행사용 표지와 입장 게이트
    const venue=group(base,0,.12,-4.52);
    box(venue,'#df6a4a',0,2.4,0,9.1,4.8,4.8,.33);
    box(venue,dark,0,1.52,2.35,8.3,3,.27);
    for(let j=-4;j<=4;j++){
      box(venue,ice,j*.86,1.33,2.53,.72,2.6,.1);
      box(venue,'#448195',j*.86,1,2.6,.72,.12,.05);
      if(j%2===0)box(venue,iv,j*.97,2.95,2.46,.22,3.61,.25,.08);
    }
    box(venue,teal,0,4.93,0,9.6,.39,5.3,.15);
    box(venue,iv,0,3.03,2.76,9.42,.22,1.9,.08);
    box(venue,dark,0,4.01,2.68,7.12,1.54,.41,.1);
    label(venue,'FLOW   공연장',iv,0,4.01,2.905,5.36,.9);
    for(const x of [-3.17,3.17])for(const y of [3.65,4.02,4.39])ball(venue,sunny,x,y,2.93,.087);
    for(let j=-2;j<=2;j++){
      box(base,teal,j, .68,-.95,.36,1.1,.83,.08);
      box(base,iv,j,1.23,-.95,.32,.12,.72,.04);
    }
    const gate=group(block,-.81,1.01,-.54);
    box(gate,sunny,.31,0,0,.62,.12,.11);
    const indicator=box(block,rose,0,1.35,-.86,.29,.1,.26,.04);
    // 주차면 여섯 칸과 태양광 충전소
    slab(-5.71,1.69,6.97,7.16,'#89a8aa',.17);
    const slots=[];
    function car(color){
      const o=group(block);
      box(o,color,0,.52,0,1.21,.62,2.14,.19);
      box(o,dark,0,.92,-.14,1.06,.52,1.21,.16);
      box(o,color,0,1.16,-.14,1.07,.16,1.11,.1);
      for(const side of [-1,1]){
        box(o,iv,.35*side,.59,1.08,.31,.14,.05,.02);
        for(const z of [-.66,.66])cyl(o,dark,.55*side,.34,z,.24,.19).rotation.z=PI/2;
      }
      pack(o);return o;
    }
    for(let i=0;i<6;i++){
      const x=-7.68+(i%3)*1.99,z=i<3?-.03:3.32;
      for(const s of [-1,1])slab(x+s*.93,z,.062,2.88,iv,.2);
      slab(x,z-1.38,1.81,.07,iv,.2);
      slots.push({x,z,car:car([sunny,iv,rose,teal,blueBus,iv][i])});
    }
    box(base,teal,-6.85,2.92,-2.25,4.55,.35,1.36,.1);
    label(base,'P   ·   EV',iv,-6.85,2.94,-1.55,3,.31);
    for(const x of [-8.46,-5.26])box(base,teal,x,1.47,-2.36,.16,2.86,.2);
    box(base,iv,-8.55,1.01,-1.12,.56,1.64,.53,.08);
    const charger=box(block,teal,-8.55,1.22,-.82,.38,.58,.04);
    const arm=group(block,-5.34,1.07,5.01);
    box(base,rose,-5.34,.65,5.01,.35,1.12,.35,.05);
    box(arm,iv,1.33,0,0,2.66,.12,.13);
    for(let i=0;i<5;i++)box(arm,rose,.19+i*.55,0,.07,.26,.13,.025);
    // 원형 분수, 파빌리온과 정류장
    cyl(base,'#e2a05c',4.88,.32,.18,1.33,.47,1.53,32);
    cyl(base,'#5bbbd6',4.88,.56,.18,1.27,.08);
    cyl(base,iv,4.88,.86,.18,.2,.71);
    cyl(base,'#65c6de',4.88,1.21,.18,.66,.13);
    for(const s of [-1,1])tree(5+s*2.46,.22,1.5);
    box(base,teal,6.88,2.59,4.19,3.91,.26,1.24,.11);
    box(base,ice,6.88,1.31,3.79,3.71,2.38,.11);
    for(const x of [5.16,8.6])box(base,dark,x,1.31,4.18,.16,2.51,.14);
    box(base,sunny,6.88,.67,4.11,2.88,.19,.56,.06);
    box(base,dark,6.88,2.28,4.73,3.91,.62,.19);
    label(base,'도시 순환버스',iv,6.88,2.27,4.84,3.04,.4);
    // 행사용 가판과 차양
    for(let k=0;k<2;k++){
      const x=5.9+k*2.22;
      box(base,iv,x,.67,-3.28,2,1.13,1.42,.07);
      for(let i=0;i<5;i++)box(base,i%2?iv:k?rose:sunny,x-.82+i*.41,2.01,-3.23,.41,.19,1.81,.04).rotation.x=.17;
      for(const s of [-1,1])cyl(base,dark,x+s*.83,1.35,-3.31,.05,1.18);
    }
    pack(base);
    const buses=[sunny,blueBus].map(color=>{
      const o=group(block);
      box(o,color,0,.96,0,4.57,1.74,1.57,.21);
      box(o,iv,0,1.84,0,4.26,.13,1.52,.08);
      box(o,dark,2.26,1.26,0,.11,.77,1.3,.04);
      for(const s of [-1,1]){
        for(let j=-2;j<=2;j++)box(o,dark,.8*j,1.32,s*.785,.68,.63,.065,.04);
        for(const x of [-1.45,1.45]){
          cyl(o,dark,x,.37,s*.74,.36,.2).rotation.x=PI/2;
          cyl(o,iv,x,.37,s*.85,.165,.04).rotation.x=PI/2;
        }
        box(o,iv,2.29,.64,s*.55,.08,.21,.19);
      }
      pack(o);return o;
    });
    const walkers=Array.from({length:36},(_,i)=>{
      const o=group(block),outfit=[rose,sunny,teal,blueBus,'#985f99'][i%5];
      cyl(o,outfit,0,.59,0,.152,.48,.196,9);
      ball(o,i%3?'#ffd1a0':'#cc8d62',0,1.01,0,.231,.25,.225,10);
      ball(o,dark,0,1.115,-.03,.245,.18,.226,10);
      if(i%2)box(o,outfit,0,1.15,.115,.48,.07,.42,.035);
      for(const s of [-1,1])ball(o,dark,.08*s,.99,.22,.023,.029,.02,6);
      pack(o);
      const legs=[-1,1].map(s=>{
        const joint=group(o,s*.08,.42,0);
        box(joint,dark,0,-.18,0,.1,.36,.12,.03);
        box(joint,iv,0,-.34,.035,.135,.12,.195,.03);
        cyl(joint,outfit,s*.126,.16,0,.06,.33);
        return joint;
      });
      o.scale.setScalar(.79+i%4*.037);return {o,legs};
    });
    const light=group(block,1.72,.13,5.31);
    cyl(light,dark,0,1.23,0,.06,2.46);
    box(light,dark,0,2.54,0,.49,1.13,.34,.11);
    const lamps=[0,1,2].map(i=>ball(light,dark,0,2.9-i*.35,.18,.135));
    const road=[[-10.94,7.25],[10.94,7.25],[10.94,-9.2],[-10.94,-9.2]];
    let data=null,t=0,open=0,admit=0,last=0,oldFree=6;
    function show(d){
      if(!d)return;
      // 동작 줄이기에서도 다음 검표가 거절되면 문을 닫고, 승인된 순간에만 연다.
      if(d.last!=='입장 승인')admit=0;
      else if(d.access.admitted>last)admit=3;
      if(d.parking.free!==oldFree)open=2.6;
      else if(!['입차 완료','출차 완료','주변 차량 입차','주변 차량 출차'].includes(d.last))open=0;
      oldFree=d.parking.free;last=d.access.admitted;data=d;
      slots.forEach(({car,x,z},i)=>{
        const v=d.parking.spots[i];car.visible=v!==null;car.position.set(x,.17,z);
        if(v===0&&d.last==='입차 완료'&&open>0)car.position.z=5.2;
      });
      charger.material=mat(!d.charge.connected?rose:d.charge.running?'#90ff83':teal);
    }
    function tick(dt){
      t+=dt;open=Math.max(0,open-dt);admit=Math.max(0,admit-dt);
      arm.rotation.z=open>0?1.32:0;gate.rotation.z=admit>0?1.36:0;
      indicator.material=mat(admit>0?'#8efa76':rose);
      slots.forEach(s=>s.car.position.z+=(s.z-s.car.position.z)*(dt?1-Math.exp(-dt*2.3):1));
      lamps.forEach((lamp,i)=>lamp.material=mat((t%12<5?0:t%12<6?1:2)===i?[rose,sunny,'#51e681'][i]:dark));
      const transit=data?.transit;
      buses.forEach((bus,i)=>{
        const pos=transit?.buses[i];bus.visible=!!pos;
        if(!pos)return;
        const a=road[pos.index],b=road[(pos.index+1)%4],u=pos.fraction;
        const x=a[0]+(b[0]-a[0])*u,z=a[1]+(b[1]-a[1])*u;
        const k=dt&&bus.userData.seen?1-Math.exp(-dt*2.7):1;
        bus.position.x+=(x-bus.position.x)*k;bus.position.z+=(z-bus.position.z)*k;
        bus.rotation.y=Math.atan2(a[1]-b[1],b[0]-a[0]);bus.userData.seen=true;
      });
      const exiting=data?.crowd.phase==='exit',split=data?.crowd.spread;
      const n=Math.min(36,Math.ceil((data?.crowd.total||0)/5)+4);
      walkers.forEach(({o,legs},i)=>{
        o.visible=i<n;if(i>=n)return;
        const u=(t*.082+i*.193)%1,lane=split?i%3:1;
        const dest=lane===0?-1.91:lane===2?7.23:2.68;
        const from=(i%5-2)*.63;
        o.position.set(from+(dest-from)*u+.28*sin(i*6.1),.14,-.61+u*(4.6+i%3*.53));
        o.rotation.y=Math.atan2(dest-from,4.6)+(exiting?0:PI);
        if(!exiting)o.position.set(dest+(from-dest)*u,.14,4.25-u*4.7);
        legs.forEach((leg,j)=>leg.rotation.x=sin(t*6+i)*.52*(j?1:-1));
      });
    }
    return {block,show,tick};
  }
  const plantX=-116;
  let factoryScene=null,inPlant=false;
  function buildPlant(){
    const room=group(scene,plantX,0,0),shell=group(room),belt=group(room),pi=Math.PI;
    const navy='#244756',sea='#157669',iron='#436573',gold='#ffaf39',paper='#fff3d8',brick='#d75936',mint='#9addb7';
    // 바닥 격자, 안전선, 공장 벽면과 집진 배관
    box(shell,'#9ab8b6',0,-.31,2,60,.4,50);
    box(shell,'#bdd3cd',0,6,-4,50,14,.3);
    for(let k=-10;k<=10;k++){
      for(let j=-2;j<=6;j++)box(shell,(k+j)%2?'#c3d3c6':'#b9cbc0',k*2,-.06,j*2,1.98,.1,1.98);
      box(shell,iron,k*4,3.6,-3.7,.22,8,.24);
      box(shell,'#7098aa',k*4+2,3.9,-3.79,3.45,3.7,.18);
      for(let h=0;h<3;h++)box(shell,'#c6edef',k*4+2,2.83+h*1.12,-3.66,3.21,.99,.12);
    }
    for(const k of [0,1]){
      const pipe=cyl(shell,k?gold:sea,0,5.1+k*.42,-2.95,.145,33);pipe.rotation.z=pi/2;
      for(let j=-5;j<=5;j++)cyl(shell,iron,j*2.9,5.1+k*.42,-2.95,.19,.16).rotation.z=pi/2;
      box(shell,'#ffdd7c',0,.01,2.87+k*3,25,.022,.11);
    }
    box(shell,navy,0,4.67,-1.85,8.1,1.18,.32,.11);
    const boards=['01    원두 로스팅','02    파스타 제면'].map((name,i)=>label(room,name,paper,.35,4.67,-1.66,5.05,.69));
    for(let i=0;i<3;i++)box(shell,gold,-3+i*.23,4.67,-1.66,.11,.49,.03).rotation.z=-.3;
    // 투입 탱크와 회전 드럼
    for(const [x,z] of [[-5,-.4],[-3.6,-1]]) {
      cyl(shell,iron,x,1.45,z,.51,2.7);
      cyl(shell,paper,x,2.95,z,.82,2.05);
      cyl(shell,sea,x,4.05,z,.32,.31,.83);
      for(const h of [2.1,3.76])cyl(shell,sea,x,h,z,.85,.18);
    }
    box(shell,sea,-3.64,1.42,-.85,2.95,2.55,1.78,.16);
    for(const [r,z,c] of [[1.16,1.61,navy],[1,1.83,gold],[.83,1.97,iron],[.5,2.08,navy]]){
      cyl(shell,c,-3.64,2.63,z-1.66,r,.35,r,32).rotation.x=pi/2;
    }
    const drum=group(room,-3.64,2.63,.64);
    for(let i=0;i<6;i++)box(drum,paper,.63*Math.cos(i*pi/3),.63*Math.sin(i*pi/3),0,.19,.09,.08).rotation.z=i*pi/3;
    box(shell,navy,-.4,1.02,1.65,10.4,.48,1.65,.1);
    box(shell,iron,-.4,1.27,1.65,10.25,.07,1.51);
    for(let i=0;i<6;i++){
      for(const z of [1,2.28])box(shell,navy,-5+i*1.84,.5,z,.19,1,.19);
      box(shell,gold,-5+i*1.84,.94,2.5,.65,.1,.05);
    }
    const ribs=[],packs=[];
    for(let i=0;i<23;i++)ribs.push(box(belt,'#83a2a9',0,1.32,1.65,.11,.038,1.34));
    for(let i=0;i<6;i++){
      const item=group(belt),wrap=box(item,'#ffcd7e',0,.39,0,.82,.77,.75,.065);
      box(item,paper,0,.39,.385,.46,.49,.025);
      box(item,paper,0,.79,0,.18,.02,.72);
      const emblem=box(item,sea,0,.4,.41,.24,.22,.03,.025);
      packs.push({item,wrap,emblem});
    }
    // 검사 게이트와 분류 상자
    for(const z of [.71,2.55])box(shell,sea,.2,1.6,z,.26,3.2,.23,.05);
    box(shell,sea,.2,3.13,1.64,.61,.57,2.18,.08);
    box(shell,navy,.2,2.78,1.64,.38,.23,.83);
    const lamp=box(room,mint,.2,3.14,2.78,.34,.22,.1,.04);
    box(shell,brick,.42,.39,3.38,1.7,.76,1.12,.07);
    label(shell,'격리',paper,.42,.41,3.96,.93,.38);
    // 로봇팔은 두 관절과 그리퍼를 각각 회전시킨다.
    const robot=group(room,2.53,0,-.14);
    cyl(robot,navy,0,.51,0,.65,1.02);
    const shoulder=group(robot,0,1.09,0);
    box(shoulder,gold,0,.97,0,.65,1.94,.63,.14);
    const elbow=group(shoulder,0,1.91,0);
    box(elbow,gold,0,0,.9,.49,.54,1.92,.09);
    cyl(elbow,navy,0,0,0,.44,.86).rotation.z=pi/2;
    const grip=group(elbow,0,0,1.87);
    box(grip,iron,0,-.15,0,.85,.35,.5,.06);
    for(const s of [-1,1])box(grip,navy,s*.43,-.49,0,.13,.53,.42);
    cyl(shell,iron,4.67,1.97,1.7,.08,3.94);
    const beacon=cyl(room,mint,4.67,4,1.7,.22,.46);
    // 완제품 상차 구역의 포크와 바퀴
    const lift=group(room,4.15,0,4.5);
    box(lift,gold,.16,.73,0,1.96,.81,1.12,.13);
    box(lift,navy,.04,1.18,0,.63,.33,.73,.08);
    for(const x of [-.49,.67])for(const z of [-.46,.46]){
      box(lift,navy,x,1.61,z,.08,1.18,.08);
      cyl(lift,navy,x,.38,z,.37,.32).rotation.x=pi/2;
      cyl(lift,paper,x,.38,z,.16,.36).rotation.x=pi/2;
    }
    box(lift,gold,.09,2.25,0,1.47,.17,1.23,.06);
    for(const z of [-.37,.37]){
      box(lift,iron,-.92,1.24,z,.16,2.41,.15);
      box(lift,navy,-1.58,.32,z,1.49,.12,.16);
    }
    const cargo=group(lift,-1.61,.94,0);
    box(cargo,'#d28141',0,0,0,1.2,1.1,1.14,.06);
    box(cargo,paper,0,0,.58,.27,1.08,.03);
    pack(shell);
    let phase='plan',line=0,t=0;
    return {room,show(p,l){phase=p;line=l;boards.forEach((o,i)=>o.visible=i===l)},
      tick(dt){
        const run=phase==='run',alarm=['alarm','hold','missing'].includes(phase);
        if(run)t+=dt;
        drum.rotation.z=-t*2.1;
        ribs.forEach((o,i)=>o.position.x=-5.3+(i*.433+t*1.3)%9.96);
        packs.forEach(({item,wrap,emblem},i)=>{
          item.position.set(-5.24+(i*1.65+t*1.3)%9.9,1.36,1.64);
          if(phase==='hold'&&i===3)item.position.set(.4,.78,3.37);
          wrap.material=mat(phase==='hold'&&i===3?brick:line?'#f2c653':'#cd844f');
          emblem.material=mat(line?brick:sea);
        });
        shoulder.rotation.x=.15+.13*Math.sin(t*2.4);
        elbow.rotation.x=.12+.14*Math.cos(t*2.4);grip.rotation.x=-elbow.rotation.x-shoulder.rotation.x;
        robot.rotation.y=-.55+.43*Math.sin(t*2.4);
        beacon.material=lamp.material=mat(alarm?'#ff482d':run||phase==='ready'?mint:gold);
        cargo.visible=phase==='ready';
        lift.position.x=phase==='ready'?Math.min(6.2,lift.position.x+dt*1.1):4.48;
        return run||phase==='ready'&&lift.position.x<6.2;
      }};
  }
  const depot=-48;
  let industrial=false,focusX=depot;
  const freight=(()=>{
    const farm=-77,mill=-62,skyBlue='#508ba3',metal='#304e60',red='#be5034',wheat='#ffc664';
    const ground=group(scene);
    box(ground,'#a9b685',-77,-.55,5,84,.23,84);
    box(ground,'#9c9992',-86,-.23,12,44,.12,12);
    for(let j=-89;j<=-49;j++){
      box(ground,'#e9cdb2',j*1.14,-.12,1.91,1.137,.22,8.4);
      box(ground,cream,j*1.14,-.1,6.21,1.128,.22,.35,.028);
      if(j%2===0)box(ground,cream,j*1.14,-.14,6.79,1.24,.024,.075);
    }
    for(let i=0;i<13;i++){
      const x=-40-i*4.2;
      ball(ground,i%2?'#9dbb7a':'#88ae7b',x,0,-13,6,3.7+sin(i)*1.35,6,10);
    }
    pack(ground);
    const wh=group(scene,depot);
    box(wh,ivory,0,3,-1.51,10.5,6,5.91,.12);
    box(wh,metal,0,6.07,-1.52,10.96,.35,6.36,.12);
    for(let i=-4;i<=4;i++){
      box(wh,skyBlue,1.1*i,5.3,1.45,1.02,1.19,.11);
      box(wh,glass,1.1*i,5.4,1.52,.92,.81,.09);
    }
    for(const side of [-1,1]){
      const x=side*2.47;
      box(wh,metal,x,1.82,1.51,4.17,3.6,.35,.08);
      for(let i=0;i<7;i++)box(wh,skyBlue,x,3.26-i*.245,1.74,3.89,.209,.13,.02);
      box(wh,wheat,x,.17,2.11,4,.33,1.59,.05);
      for(let i=0;i<3;i++){
        const cx=x+(i-1)*1.06;
        box(wh,i===0?'#d78043':'#e8a45c',cx,.89,2.1,1.01,1,1.07,.05);
        box(wh,cream,cx,.88,2.65,.15,.95,.05);
        box(wh,ivory,cx+.21,1.07,2.67,.25,.19,.04);
      }
      box(wh,lit,x,3.64,1.84,1.64,.09,.24);
      box(wh,metal,x,6.32,-1.65,3.96,.12,2.69).rotation.x=.23;
      for(let k=-2;k<=2;k++)box(wh,'#507d98',x+.77*k,6.39,-1.62,.71,.056,2.55).rotation.x=.23;
    }
    box(wh,jade,0,4.28,1.79,10.94,1.12,1.68,.12);
    label(wh,'상점가   물류센터',cream,0,4.34,2.65,6.61,.86);
    for(let i=0;i<3;i++)box(wh,wheat,-4.47+i*.265,4.29,2.65,.16,.53,.055).rotation.z=-.37;
    pack(wh);
    // 원두 농장과 온실, 제면소 사일로를 서로 다른 외곽선으로 구분한다.
    const field=group(scene,farm);
    box(field,'#b5c970',0,-.01,-.5,14,.19,8.2,.08);
    box(field,red,0,2,-1.2,6.5,4,4.92,.09);
    for(const side of [-1,1]){
      box(field,'#784d40',side*1.69,4.81,-1.2,4.19,.29,5.67,.1).rotation.z=-side*.51;
      box(field,ivory,side*1.08,1.64,1.35,2.08,3.27,.18,.05);
      box(field,'#b47649',side*1.08,1.64,1.48,1.86,3.02,.11);
      for(const tilt of [-1,1])box(field,ivory,side*1.08,1.64,1.57,.133,3.28,.09).rotation.z=tilt*.51;
      for(let k=0;k<3;k++)for(let j=0;j<4;j++){
        const x=side*(3.36+k*1.28),z=-.6+j*1.23;
        ball(field,'#57935a',x,.56,z,.67,.62,.63,9);
        for(let q=0;q<3;q++)ball(field,'#ed7540',x-.31+q*.31,.63+.1*(q%2),z+.56,.103);
      }
    }
    box(field,jade,0,3.91,1.54,5.04,1.08,.29,.08);
    label(field,'원두 농장',ivory,0,3.93,1.72,3.73,.75);
    pack(field);
    const factory=group(scene,mill);
    box(factory,ivory,-1.1,2.23,-1.1,7.84,4.45,5.64,.13);
    for(let j=0;j<3;j++){
      const x=-3.7+2.52*j;
      box(factory,metal,x,4.95,-1.16,2.69,.26,5.97,.07).rotation.z=.31;
      box(factory,skyBlue,x,4.42,1.66,2.36,.55,.13);
      box(factory,jade,x,1.32,1.76,1.93,2.61,.17,.05);
      for(let k=0;k<6;k++)box(factory,glass,x,2.21-.33*k,1.88,1.76,.26,.13);
    }
    for(let i=0;i<2;i++){
      const x=4.16-i*1.92;
      cyl(factory,cream,x,3.46,-.7,.89,6.57);
      cyl(factory,red,x,7.04,-.7,.16,.75,.94);
      for(const y of [1,5.47,6.37])cyl(factory,metal,x,y,-.7,.92,.19);
    }
    box(factory,red,-1.16,3.39,1.84,7.92,1.12,.87,.12);
    label(factory,'파스타 제면소',cream,-1.16,3.41,2.3,5.59,.79);
    pack(factory);
    for(const x of [-85,-70,-55,-41]){tree(root,x,1.4,3.65,1.93,leaves);lamp(x+1.11,4.48)}
    // 축, 냉장 탑, 운전석, 미등과 측면 표식을 따로 만든다.
    const truck=group(scene,depot,-.14,8.08),cab=group(truck),wheels=[];
    box(cab,metal,0,.51,0,4.24,.38,1.48,.11);
    box(cab,ivory,-.7,1.58,0,3.05,2.09,1.78,.14);
    box(cab,jade,-.7,1.28,0,3.07,.92,1.8,.05);
    box(cab,wheat,-.7,2.48,0,3.06,.13,1.79,.04);
    box(cab,red,1.55,1.24,0,1.41,1.73,1.7,.21);
    box(cab,metal,1.68,1.65,0,1.16,.78,1.78,.08);
    box(cab,glass,1.75,1.69,0,1.04,.58,1.8,.08);
    box(cab,cream,2.23,.73,0,.23,.24,1.72,.07);
    for(const side of [-1,1]){
      label(cab,'FLOW',cream,-.69,1.31,side*.92,2.25,.53).rotation.y=side<0?PI:0;
      ball(cab,lit,2.24,1.03,side*.57,.1,.16,.17);
      box(cab,red,-2.21,.96,side*.6,.13,.24,.17);
      box(cab,metal,1.98,1.59,side*1.01,.16,.36,.19,.06);
      for(const x of [-1.36,1.49]){
        const wh=group(truck,x,.43,side*.79);wheels.push(wh);
        cyl(wh,'#22333b',0,0,0,.43,.31).rotation.x=PI/2;
        cyl(wh,ivory,0,0,0,.265,.33).rotation.x=PI/2;
        box(wh,metal,0,0,side*.175,.39,.081,.028);
      }
    }
    pack(cab);truck.traverse(o=>o.castShadow=false);shade(truck,0,.02,0,5,2.45);
    return pos=>{
      const next=pos===null?depot:pos;
      wheels.forEach(w=>w.rotation.z-=(next-truck.position.x)/.43);
      if(next!==truck.position.x)truck.rotation.y=next<truck.position.x?PI:0;
      if(pos===null)truck.rotation.y=0;
      truck.position.x=focusX=next;
    };
  })();
  const hubX=-32;
  let courier=false,rideX=hubX;
  const {bike,setRide}=(()=>{
  const hub=group(scene,hubX),roof='#d45536',post='#ffb84d',ink='#234345';
  box(hub,ivory,0,3,-1.42,9,6,5.64,.17);
  box(hub,roof,0,6.05,-1.42,9.48,.43,6.11,.14);
  for(let j=-3;j<=3;j++){
    box(hub,ink,1.16*j,4.83,1.4,1,1.76,.13,.04);
    box(hub,glass,1.16*j,4.88,1.47,.89,1.56,.08);
    box(hub,cream,1.16*j,4.81,1.53,.94,.08,.08);
  }
  for(const s of [-1,1]){
    box(hub,ink,s*2.08,1.51,1.48,3.61,3.03,.23,.08);
    for(let i=0;i<8;i++)box(hub,'#629992',s*2.08,2.89-i*.21,1.63,3.38,.18,.088,.025);
    for(let j=0;j<4;j++){
      const x=s*2.1+(j-1.5)*.78;
      box(hub,j%2?post:'#e59e6a',x,.47,1.72,.74,.92,.86,.045);
      box(hub,cream,x,.62,2.17,.31,.19,.03);
    }
    plant(hub,s*4.26,.01,2.22,1.05,ivory,true);
  }
  box(hub,roof,0,3.63,1.89,9.46,1.05,1.45,.15);
  label(hub,'상점가  배달센터',cream,0,3.66,2.64,6.3,.82);
  for(let i=0;i<3;i++){
    box(hub,post,-.9+i*.9,6.89,-.82,.85,1.19,1.4,.11);
    box(hub,cream,-.9+i*.9,6.89,-.11,.21,1.2,.05);
  }
  pack(hub);
  const toStreet=m=>m<=640?m*.02:12.8+(m-640)*.03;
  const blocks=group(scene);
  box(blocks,'#9da593',10,-.58,20,154,.4,80);
  box(blocks,'#9c9992',12,-.23,12,130,.12,12);
  for(let i=-48;i<=62;i++){
    if(i>=-33&&i<=33)continue;
    box(blocks,'#efcbaa',i*1.14,-.12,2.02,1.137,.22,8.19);
    box(blocks,cream,i*1.14,-.1,6.21,1.128,.22,.35,.02);
    if(i%2===0)box(blocks,cream,i*1.14,-.14,6.79,1.24,.02,.075);
  }
  for(const [i,m] of [1460,1830,2170].entries()){
    const x=toStreet(m),color=[jade,roof,'#506f9d'][i],levels=[3,2,4][i];
    box(blocks,ivory,x,levels+1,-1.2,7.7,levels*2+2,5,.14);
    for(let f=0;f<levels;f++){
      for(let j=-2;j<=2;j++){
        box(blocks,color,x+j*1.4,3.23+f*2,1.34,1.13,1.44,.14,.05);
        box(blocks,(j+f)%3?glass:lit,x+j*1.4,3.27+f*2,1.44,.95,1.21,.07);
        box(blocks,white,x+j*1.4,3.28+f*2,1.49,.062,1.24,.07);
      }
      box(blocks,color,x,4.15+f*2,.82,8,.19,2.16,.05);
    }
    box(blocks,ink,x,1,1.39,2.81,2.1,.12);
    box(blocks,color,x,2.32,1.75,4.14,.85,1.07,.12);
    label(blocks,(101+i)+'동',cream,x,2.34,2.31,2,.58);
    for(const s of [-1,1]){
      plant(blocks,x+s*2.63,.02,2.1,1.18,color,true);
      box(blocks,glass,x+s*.64,.96,1.5,1.2,1.91,.06);
    }
    tree(root,x-4.68,1.23,3.37,1.6,leaves);
    lamp(x+3.42,4.05);
  }
  pack(blocks);
  // 보호모와 운반함을 갖춘 기사. 차체와 바퀴를 분리해 실제 이동량만큼 바퀴를 굴린다.
  const bike=group(scene,hubX,-.14,7.81),body=group(bike),wheels=[];
  for(const x of [-.9,.93]){
    const wheel=group(bike,x,.44,0);wheels.push(wheel);
    ring(wheel,ink,0,0,0,.324,.114);
    cyl(wheel,ivory,0,0,0,.26,.19).rotation.x=PI/2;
    for(let i=0;i<3;i++)box(wheel,roof,0,0,.1,.43,.055,.02).rotation.z=i*PI/3;
    cyl(wheel,ink,0,0,0,.11,.25).rotation.x=PI/2;
  }
  box(body,roof,-.17,.68,0,1.81,.18,.63,.084);
  box(body,post,-.64,.91,0,1.46,.58,.75,.21);
  box(body,ink,-.42,1.22,0,1.1,.21,.79,.1);
  box(body,post,.77,1.01,0,.39,.96,.71,.18).rotation.z=.21;
  rod(body,ink,[.73,1.16,0],[.95,.47,0],.067);
  box(body,post,.76,1.59,0,.48,.38,.58,.125);
  ball(body,lit,1.006,1.59,0,.072,.157,.218);
  rod(body,ink,[.69,1.61,-.52],[.69,1.61,.52],.041);
  box(body,roof,-1.18,1.6,0,1.02,1.01,1.07,.11);
  box(body,cream,-1.18,1.97,0,1.06,.11,1.11,.047);
  label(body,'GO',cream,-1.18,1.55,.544,.67,.34);
  ball(body,jade,-.07,1.69,0,.42,.53,.41);
  ball(body,'#ffcc9e',.05,2.27,0,.41,.43,.43);
  ball(body,post,.01,2.48,0,.53,.42,.51);
  box(body,roof,.18,2.45,0,1,.08,1,.04);
  for(const s of [-1,1]){
    ball(body,ink,.35,2.27,s*.31,.048,.073,.046);
    ball(body,roof,-.21,2.24,s*.39,.144,.2,.1);
    rod(body,jade,[-.07,1.94,s*.31],[.63,1.61,s*.44],.114);
    ball(body,ink,.65,1.61,s*.44,.121);
    rod(body,blue,[-.21,1.32,s*.26],[.35,1.16,s*.38],.128);
    rod(body,blue,[.35,1.16,s*.38],[.24,.87,s*.38],.116);
    box(body,ivory,.32,.82,s*.38,.43,.16,.24,.07);
  }
  pack(body);
  bike.traverse(o=>o.castShadow=false);
  shade(bike,0,.022,0,3.11,1.24);
  function setRide(m){
    const next=m===null?hubX:toStreet(m);
    wheels.forEach(w=>w.rotation.z-=(next-rideX)/.44);
    if(Math.abs(next-rideX)>.0001)bike.rotation.y=next<rideX?-PI:0;
    rideX=next;bike.position.x=next;
  }
  return {bike,setRide};
  })();
  let headquarters=false,room=false,dataCenter=false;
  const center=()=>headquarters?(industrial?focusX:courier?rideX:dataCenter?dcX:hqX):shop*street.gap;
  function lightPosition(){
    const x=center();
    sun.position.x=x-7;sun.target.position.x=x;scene.add(sun.target);
    counterLamp.position.x=x-.97;signLamp.position.x=x+2;renderer.shadowMap.needsUpdate=true;
  }
  pack(verge,false);pack(far,false);pack(root);
  // 고양이와 컵은 정적 그림자에 잔상이 남지 않도록 바닥 접촉 그림자로 표현한다.
  cat.traverse(o=>o.castShadow=false);
  const petals=[];
  for(let i=0;i<32;i++){
    const p=ball(scene,pick(bloom),0,0,0,.047,.023,.066,7);p.castShadow=false;
    petals.push({p,x:rand()*17-10,y:rand()*7,z:rand()*5+1.5,s:.24+.27*rand()});
  }
  // 밤하늘의 작은 별은 건물과 구름 뒤에만 보인다.
  const stars=group(scene);
  const starlight=new T.MeshBasicMaterial({color:0xffedc6,fog:false});
  for(let i=0;i<166;i++){
    const size=.014+.028*rand();
    ball(stars,starlight,rand()*58-29,2+rand()*12,-23,size,size,size,6);
  }
  pack(stars,false);
  const times=[
    [0xfff6ed,0xffd5ab,1.79,0xffedcf,2.15,0xffe4c6,.18,.028,.08],
    [0xffd2d6,0xffa578,1.41,0xffa452,2.11,0xffbb8a,.65,.33,.46],
    [0xb0c9ff,0xffb28e,.84,0x94acff,.72,0x73668a,1.33,.74,.68]
  ];
  function time(i){
    stars.visible=i===2;
    const a=times[i];dayLight.color.set(a[0]);dayLight.groundColor.set(a[1]);dayLight.intensity=a[2];
    sun.color.set(a[3]);sun.intensity=a[4];sun.position.set(-7+center(),i===1?4:12,7);
    counterLamp.intensity=[.34,1.82,3.19][i];
    signLamp.intensity=[0,1.25,3.74][i];
    scene.fog.color.set(a[5]);inside.emissiveIntensity=a[6];glass.emissiveIntensity=a[7];
    glows.forEach(g=>g.material.opacity=a[8]);renderer.shadowMap.needsUpdate=true;dirty=true;
  }
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let paused=motion.matches;
  motion.addEventListener('change',e=>{paused=e.matches;dirty=true});
  let width,height,close=false,panel=false,angle=.33,pitch=.186,zoom=1,drag=null;
  let target=[0,2.78,1.5,10.15,.33,.186],now=target.slice(),dirty=true;
  const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
  function compose(){
    const narrow=width<=740,ratio=width/height;
    // 3D 운영실은 오른쪽 창 또는 모바일 하단 창에 가려지지 않는 영역에 맞춘다.
    if(room){
      // 직원 실험실이 열리면 그 창의 실제 폭을 제외한 공간에 카메라를 맞춘다.
      const pane=(document.querySelector('#opsDesk[open]')||document.getElementById('hqRoom')).getBoundingClientRect();
      const bottom=pane.width>=width-1;
      const w=bottom?width:width-pane.width,free=bottom?height-pane.height:height;
      if(shopping){
        const size=[18.6,17.9,12.7,17.9,17.9][aisle],tilt=aisle===2?.48:.38;
        const scale=Math.max(size*.64/Math.max(1,free),size/Math.max(1,w)),offset=(height-free)*scale/2;
        target=[martX+(width-w)*scale/2,(aisle===2?1.63:2.08)-offset*cos(tilt),(aisle===2?1.01:0)+offset*sin(tilt),height*scale,0,tilt];
        dirty=true;return;
      }
      if(banking){
        const shared=canvas.dataset.pay==='live';
        const size=shared?19.2:deskIndex===0?18.7:15.1,tilt=.39;
        const scale=Math.max(size*.67/Math.max(1,free),size/Math.max(1,w)),offset=(height-free)*scale/2;
        const cx=shared||deskIndex===0?0:(deskIndex-2)*1.45;
        target=[bankX+cx+(width-w)*scale/2,2.62-offset*cos(tilt),.33+offset*sin(tilt),height*scale,0,tilt];
        dirty=true;return;
      }
      if(metro){
        const [cx,z,size,tilt]=[[-4,1.55,17,.6],[-5,.05,14.7,.46],[0,-1,30,.92],[0,-1.65,14,.39],[1.5,.7,21,.77]][districtTab];
        const scale=Math.max(size*.67/Math.max(1,free),size/Math.max(1,w));
        // 아래 패널 높이를 카메라의 수직축 기준으로 옮겨 작은 화면에서도 도로를 노출한다.
        const offset=(height-free)*scale/2;
        target=[metroX+cx+(width-w)*scale/2,1.67-offset*cos(tilt),z+offset*sin(tilt),height*scale,0,tilt];
        dirty=true;return;
      }
      if(inPlant){
        const scale=Math.max(8.8/Math.max(1,free),13.3/Math.max(1,w));
        target=[plantX+(width-w)*scale/2,2.13-(height-free)*scale/2,1.28,height*scale,0,.34];
        dirty=true;return;
      }
      if(courier||industrial){
        const scale=Math.max(8.7/Math.max(1,free),11.7/Math.max(1,w));
        target=[(industrial?focusX:rideX)+(width-w)*scale/2,2.19-(height-free)*scale/2,6.1,height*scale,0,.24];
        dirty=true;return;
      }
      const scale=Math.max((bottom?3.72:4.23)/Math.max(1,free),(bottom?5.12:6.58)/Math.max(1,w));
      target=[center()+(width-w)*scale/2,(bottom?1.81:1.93)-(height-free)*scale/2,.5,height*scale,0,.045];
      dirty=true;return;
    }
    if(headquarters){
      target=[center(),dataCenter?5.74:3.42,1.35,Math.max(dataCenter?20.7:13.65,12.7/ratio)/hqZoom,hqAngle,hqPitch];
      dirty=true;return;
    }
    const tight=close||panel;
    if(followUntil>performance.now()&&!tight){
      target=[shop*street.gap-.57,1.8,2.27,Math.max(6.87,6.42/ratio),-.32,.175];
      dirty=true;return;
    }
    const h=crowd?Math.max(height<430?12.25:9.9,12.4/ratio):
      tight?(narrow?Math.max(6.6,4.8/ratio):Math.max(4.6,5.6/(ratio-380/height))):
      Math.max(10.8,(narrow?11.65:13.46)/ratio);
    const offset=(panel&&!narrow?h*203/height:0)+shop*street.gap;
    target=[(tight?-.85:narrow ? .34 : 0)+offset,tight?(narrow&&panel?2-h*.275:2.015):crowd&&height<430?2.65:3.09,1.54,
      h/zoom,angle,tight?pitch:Math.max(.065,pitch+(narrow ? .147 : 0))];
    dirty=true;
  }
  function resize(){
    width=canvas.clientWidth;height=canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.65,Math.sqrt(2600000/(width*height))));
    renderer.setSize(width,height,false);compose();
  }
  function view(counter,openPanel=false){
    followUntil=0;panel=openPanel;close=counter;zoom=1;angle=counter||panel ? .1 : .33;pitch=counter||panel ? .128 : .186;compose();
  }
  let hqAngle=.29,hqPitch=.18,hqZoom=1;
  function setZoom(factor){
    if(headquarters){hqZoom=clamp(hqZoom*factor,.8,1.75);compose();return}
    followUntil=0;zoom=clamp(zoom*factor,.75,1.92);compose()}
  function orbit(dx,dy){
    if(headquarters){hqAngle=clamp(hqAngle+dx,-1,1);hqPitch=clamp(hqPitch+dy,.055,.65);compose();return}
    followUntil=0;angle=clamp(angle+dx,-1.19,1.19);pitch=clamp(pitch+dy,.055,.79);compose()}
  // 투영된 고양이와 단말기를 눌러도 주문을 열 수 있다. 회전 동작이 끝나면 클릭을 무시한다.
  function hit(e){
    if(headquarters){
      // 경량 Three 번들에 없는 Raycaster 대신 직교 투영의 시선과 본관 직육면체의 교차 구간을 구한다.
      const start=new T.Vector3(e.clientX*2/width-1,1-e.clientY*2/height,-1).unproject(camera);
      const dir=camera.getWorldDirection(new T.Vector3());
      let near=0,far=camera.far;
      for(const [axis,min,max] of [['x',center()-4.47,center()+4.47],['y',0,dataCenter?11.3:7.28],['z',-4,1.79]]){
        if(Math.abs(dir[axis])<1e-7){
          if(start[axis]<min||start[axis]>max)return false;
          continue;
        }
        const a=(min-start[axis])/dir[axis],b=(max-start[axis])/dir[axis];
        near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));
        if(near>far)return false;
      }
      return 'headquarters';
    }
    const v=new T.Vector3();
    for(const [x,y,z,r,action] of [[shop?-2.89:1.96,1.55,2.864,.61,shop?'wait':'kiosk'],[-1,2,1.42,.72,'coffee'],[.845,1.82,1.4,.38,'pos'],[-.94,.75,1.4,.52,'did']]){
      v.set(x+shop*street.gap,y,z).project(camera);
      if(Math.hypot(e.clientX-(v.x+1)*width/2,e.clientY-(1-v.y)*height/2)<Math.max(22,r*height/now[3]))return action;
    }
    if(shop)for(const x of [-3.73,.66,4.06]){
      v.set(shop*street.gap+x,1.14,4.717).project(camera);
      if(Math.hypot(e.clientX-(v.x+1)*width/2,e.clientY-(1-v.y)*height/2)<Math.max(20,.42*height/now[3]))return 'table';
    }
    return false;
  }
  // 두 손가락 간격을 바꾼 뒤 손을 뗄 때 주문 창이 따라 열리지 않게 한다.
  const pointers=new Map();
  const distance=()=>{
    const [a,b]=pointers.values();
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
  };
  canvas.onpointerdown=e=>{
    if(room||panel&&!headquarters||e.button!==0||pointers.size>=2)return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    drag={tap:pointers.size===1&&hit(e),dist:0};
  };
  canvas.onpointermove=e=>{
    const pt=pointers.get(e.pointerId);
    if(!pt){canvas.style.cursor=hit(e)?'pointer':'';return}
    const dx=e.clientX-pt.x,dy=e.clientY-pt.y;
    const span=pointers.size===2?distance():0;
    pt.x=e.clientX;pt.y=e.clientY;
    drag.dist+=Math.hypot(dx,dy);
    if(span)setZoom(distance()/span);
    else orbit(-dx*.005,dy*.004);
  };
  canvas.onpointerup=e=>{
    if(pointers.has(e.pointerId)&&drag?.tap&&drag.dist<6&&drag.tap===hit(e))canvas.dispatchEvent(new Event(drag.tap));
  };
  canvas.onlostpointercapture=e=>{pointers.delete(e.pointerId);if(!pointers.size)drag=null};
  canvas.onwheel=e=>{if((!panel||headquarters)&&!room&&!e.ctrlKey){e.preventDefault();setZoom(Math.exp(-e.deltaY*.001))}};
  canvas.onkeydown=e=>{
    const k=e.key;
    if(k.startsWith('Arrow')){
      e.preventDefault();orbit(k==='ArrowLeft'?-.11:k==='ArrowRight' ? .11 : 0,k==='ArrowUp' ? .075:k==='ArrowDown'?-.075:0);
    }else if(k==='+'||k==='-')setZoom(k==='+'?1.1:1/1.1);
  };
  let brewed=0;
  const heart=group(scene);
  for(const side of [-1,1])ball(heart,'#ff4c42',side*.079,0,0,.1,.166,.073).rotation.z=-side*.67;
  heart.traverse(o=>o.castShadow=false);
  function serve(n){
    if(tray.children.length===n)return;
    tray.clear();brewed=performance.now();
    for(let i=0;i<n;i++){
      const g=cup(tray,(i-(n-1)*.5)*(n>5 ? .295 : .38),0,0,n>5 ? .78 : 1);
      g.traverse(o=>o.castShadow=false);
    }
    dirty=true;
  }
  resize();now=target.slice();time(0);
  window.addEventListener('resize',resize);
  // 60단계 전용 컨베이어. 상태 변화가 있을 때만 상자를 옮기고 재고·주문 자체는 변경하지 않는다.
  let conveyor;
  function makeConveyor(){
    const root=group(scene,dcX,0,1.57);
    box(root,blue,0,.28,0,4.85,.34,.66,.07);
    for(let i=-10;i<=10;i++){
      const roller=cyl(root,'#5d829e',i*.216,.46,0,.09,.55);
      roller.rotation.x=PI/2;
    }
    box(root,sky,0,.33,.35,4.56,.04,.03);
    const parcels=Array.from({length:8},(_,i)=>{
      const p=group(root,0,.565,0);
      box(p,i?'#f3af5b':coral,0,.185,0,.43,.37,.41,.03);
      box(p,cream,0,.19,0,.078,.39,.43,.01);
      box(p,blue,-.112,.23,.21,.10,.065,.012);
      return p;
    });
    const bank=group(root,2.12,.47,0);
    box(bank,blue,0,.31,0,.72,.62,.65,.07);
    box(bank,'#597f98',0,.31,.34,.59,.48,.045,.035);
    const dial=cyl(bank,'#ffcc65',0,.31,.39,.15,.065);
    dial.rotation.x=PI/2;
    const coin=cyl(bank,'#ffd554',0,.98,0,.16,.07);
    coin.rotation.x=PI/2;
    const beacon=ball(root,coral,-2.14,1.39,0,.14);
    cyl(root,blue,-2.14,.93,0,.052,.9);
    const bot=group(root,0,1.99,0);
    box(bot,cream,0,0,0,.44,.29,.37,.095);
    box(bot,blue,0,0,.17,.36,.17,.06,.025);
    for(const side of [-1,1]){
      ball(bot,sky,.09*side,0,.207,.027,.046,.014);
      box(bot,coral,side*.25,-.1,0,.08,.22,.14,.035);
    }
    const lamp=ball(bot,coral,0,.18,0,.055);
    return {root,parcels,coin,bot,lamp,beacon,phase:0};
  }
  function animateOps(dt,still){
    const r=conveyor;
    if(!r?.root.visible)return;
    r.phase=still?5:Math.min(5,r.phase+dt);
    const f=r.phase;
    r.parcels.forEach((parcel,i)=>{
      parcel.visible=i<r.count;
      parcel.position.x=i?1.28-i*.43:-1.8+3.48*Math.min(1,f/3);
      if(i===0&&r.count>1)parcel.position.x=Math.min(1.28,parcel.position.x);
      if(!i&&r.count===1&&f>3)parcel.visible=false;
    });
    r.bot.visible=r.bad||r.fix;
    r.bot.position.set(-1.12+.23*sin(f*2),1.48+.13*sin(f*3),.54);
    r.bot.rotation.z=.13*sin(f*2);
    r.lamp.material=mat(r.fix?sky:coral);
    r.beacon.material=mat(r.bad?coral:sky);
    r.beacon.scale.y=r.bad?.165+.06*sin(f*5):.13;
    r.coin.visible=r.paid&&f>2.3;
    r.coin.position.y=.91+.32*Math.abs(sin(Math.min(PI,(f-2.3)*2)));
    r.coin.rotation.z=f*3;
    if(!still&&f<5)dirty=true;
  }
  let last=-100,elapsed=0;
  function frame(ts){
    requestAnimationFrame(frame);
    if(document.hidden||(!dirty&&(paused||room))||ts-last<30)return;
    if(followUntil&&ts>=followUntil){followUntil=0;compose()}
    const dt=Math.min(.085,(ts-last)/1000);last=ts;
    const still=paused;
    if(!still)elapsed+=dt;
    const t=elapsed;
    dirty=false;
    for(let i=0;i<now.length;i++){
      const diff=target[i]-now[i];
      now[i]=still||Math.abs(diff)<.0005?target[i]:now[i]+diff*(1-Math.exp(-dt*(drag?25:8)));
      if(now[i]!==target[i])dirty=true;
    }
    for(const {side,door,dc=false} of doors){
      const dest=(dc?dcX:hqX)+side*(room&&!courier&&!industrial&&dc===dataCenter?3.48:1.16),delta=dest-door.position.x;
      door.position.x=still||Math.abs(delta)<.002?dest:door.position.x+delta*(1-Math.exp(-dt*10));
      if(delta)renderer.shadowMap.needsUpdate=true;
      if(door.position.x!==dest)dirty=true;
    }
    const [x,y,z,h,a,v]=now;
    camera.position.set(x+30*sin(a)*cos(v),y+30*sin(v),z+30*cos(a)*cos(v));
    camera.lookAt(x,y,z);
    camera.left=-h*width/height*.5;camera.right=-camera.left;camera.top=h/2;camera.bottom=-h/2;
    camera.updateProjectionMatrix();
    head.position.y=.787+sin(t*2.65)*.018;
    head.rotation.y=a*.64+sin(t*.93)*.088;head.rotation.z=sin(t*1.4)*.051;
    for(const e of eyes)e.scale.y=still?1:clamp(Math.abs(t%4.22-2.71)*12,.074,1);
    paws[1].position.y=.143+(still?0:Math.max(0,sin(t*1.29))**12*.147);
    const reaction=(ts-brewed)/2200;
    heart.visible=!still&&tray.children.length>0&&reaction<1;
    if(heart.visible){
      heart.position.set(-.33+.16*reaction,2.17+reaction*.55,1.82);
      heart.scale.setScalar(Math.sin(reaction*PI)**.56);
    }
    tray.children.forEach((g,i)=>{
      const phase=still?1:clamp((ts-brewed-i*153)/390,0,1);
      g.visible=phase>0;g.position.y=(1-phase)**2*.22;
      g.scale.setScalar((tray.children.length>5 ? .78 : 1)*(1-(1-phase)**3));
    });
    for(const {p,x,y,z,s} of petals){
      p.position.set(x+sin(t*s+y)*.94,7-(t*s+y)%7,z+sin(t*s+x)*.5);
      p.rotation.set(t*1.46+x,0,t+y);
    }
    clouds.forEach((g,i)=>g.position.x=(i-5)*7+sin(t*.076)*1.6);
    verge.visible=v>.24&&h>13;
    if(shopping){marketRoom.tick(still?0:dt);if(!still)dirty=true}
    if(banking){branch.tick(still?0:dt);if(!still)dirty=true}
    if(metro){district.tick(still?0:dt);if(!still)dirty=true}
    if(inPlant&&factoryScene.tick(still?0:dt)&&!still)dirty=true;
    animateOps(dt,still);
    street.animate(ts,still);
    crowd?.animate(ts,dt,still);
    renderer.render(scene,camera);
  }
  frame(performance.now());
  return {view,time,serve,setZoom,
    visitors(people){crowd?.update(people);dirty=true},
    events(rows,now,seats){street.sync(shop,rows,now,seats);dirty=true},
    operations(signal){
      if(!signal){if(conveyor?.root.visible){conveyor.root.visible=false;dirty=true}return}
      conveyor??=makeConveyor();
      if(!conveyor.root.visible||conveyor.key!==signal.key)conveyor.phase=0;
      Object.assign(conveyor,signal);
      conveyor.root.visible=true;dirty=true;
    },
    dataFloor(index){displays.forEach((s,i)=>s.visible=i===index);dirty=true},
    // 전용 운영실에서만 임시 전광판을 쓰고 퇴장 시 원래 층별 화면을 복원한다.
    liveFloor(value,usage=null,nodes=null){
      // 좌우 랙에 다섯 서버의 실제 준비 상태를 표시한다. 공용 재질의 색을 직접 덮어쓰지 않는다.
      if(nodes&&!indicators){
        indicators=nodes.map((_,i)=>{
          const root=group(scene,dcX+(i<3?-1:1)*1.83,2.65-(i%3)*.92,.96);
          box(root,'#142f35',0,0,0,1.05,.72,.05,.022);
          label(root,['ORDER','TICKET','SIX','STORE','STREAM'][i],cream,0,.12,.04,.88,.24);
          const light=box(root,'#b7c0c6',0,-.15,.04,.78,.085,.028);
          return {root,light};
        });
      }
      indicators?.forEach(({root,light},i)=>{
        root.visible=!!nodes;
        if(nodes)light.material=mat(nodes[i]);
      });
      // 공동 서버 화면에서만 왼쪽 랙은 CPU, 오른쪽 랙은 메모리 실측 비율로 점등한다.
      if(usage&&!loadBars){
        loadBars=[-1,1].map((side,index)=>{
          const root=group(scene,dcX+side*1.83,0,.94);
          label(root,index?'RAM':'CPU',cream,0,3.16,0,.75,.27);
          const bars=Array.from({length:10},(_,i)=>box(root,i>=8?coral:'#6dfed2',0,.31+i*.268,0,.86,.14,.042,.018));
          return {root,bars};
        });
      }
      loadBars?.forEach(({root,bars},index)=>{
        root.visible=!!usage;
        if(usage)bars.forEach((m,i)=>m.visible=i*10<usage[index]);
      });
      if(!value){
        if(liveDisplay)liveDisplay.visible=false;
        this.dataFloor(0);return;
      }
      if(!liveDisplay)liveDisplay=label(scene,'',sky,dcX,2.83,-.205,2.34,.53);
      displays.forEach(s=>s.visible=false);
      liveDisplay.visible=true;
      const map=liveDisplay.material.map,canvas=map.image,ctx=canvas.getContext('2d');
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=sky;
      ctx.font='bold 78px Pretendard, sans-serif';
      ctx.fillText(value,canvas.width/2,canvas.height/2,canvas.width*.98);
      map.needsUpdate=true;dirty=true;
    },
    ride(m){if(courier&&room){setRide(m);lightPosition();compose()}},
    retail(index,summary){
      if(!industrial||!room)return;
      const first=!shopping;
      if(!marketRoom)marketRoom=buildMart();
      shopping=true;aisle=index;focusX=martX;marketRoom.room.visible=true;
      marketRoom.show(index,summary);lightPosition();compose();
      if(first)now=target.slice();
    },
    finance(index,summary){
      if(!industrial||!room)return;
      const first=!banking;
      if(!branch)branch=buildBank();
      banking=true;deskIndex=index;focusX=bankX;branch.room.visible=true;
      branch.show(index,summary);lightPosition();compose();
      if(first)now=target.slice();
    },
    district(index,snapshot){
      if(!industrial||!room)return;
      const first=!metro;
      if(!district)district=buildDistrict();
      metro=true;districtTab=index;focusX=metroX;
      district.block.visible=true;district.show(snapshot);lightPosition();compose();
      if(first)now=target.slice();
    },
    plant(phase,line){
      if(!industrial||!room)return;
      inPlant=true;focusX=plantX;
      if(!factoryScene)factoryScene=buildPlant();
      factoryScene.room.visible=true;factoryScene.show(phase,line);lightPosition();compose();now=target.slice();
    },
    freight(x){if(industrial&&room){freight(x);lightPosition();compose()}},
    headquarters(active,inside=false,dc=false,delivery=false,industry=false){
      if(shopping)now[0]+=depot-martX;
      shopping=false;if(marketRoom)marketRoom.room.visible=false;
      if(banking)now[0]+=depot-bankX;
      banking=false;if(branch)branch.room.visible=false;
      if(metro)now[0]+=depot-metroX;
      metro=false;if(district)district.block.visible=false;
      if(inPlant)now[0]+=depot-plantX;
      inPlant=false;if(factoryScene)factoryScene.room.visible=false;
      industrial=active&&industry;
      if(!industrial||!inside)freight(null);
      courier=active&&delivery;
      if(!courier||!inside){setRide(null);bike.rotation.y=0}
      if(!headquarters||dc!==dataCenter){hqAngle=.29;hqPitch=width<=740 ? .32 : .18;hqZoom=1}
      headquarters=active;dataCenter=dc;room=inside;followUntil=0;lightPosition();compose();
    },
    salesBoard(text){
      const map=salesDisplay.material.map,{width:w,height:h}=map.image,ctx=map.image.getContext('2d');
      ctx.clearRect(0,0,w,h);ctx.fillStyle=cream;ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='bold '+Math.round(h*.76)+'px Arial, sans-serif';ctx.fillText(text,w/2,h*.54,w*.98);
      map.needsUpdate=true;salesDisplay.visible=true;screens.forEach(s=>s.visible=false);dirty=true;
    },
    project(index){salesDisplay.visible=false;screens.forEach((s,i)=>s.visible=i===index);dirty=true},
    follow(){if(!paused&&!headquarters){followUntil=performance.now()+14000;compose()}},
    store(index){
      shop=index;tray.visible=!index;view(false);lightPosition();
    },pause(value){paused=value;dirty=true}};
}
