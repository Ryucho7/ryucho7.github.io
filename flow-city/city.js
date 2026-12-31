// 실시간 단말 상태가 반영되는 작은 가상 상권이다. 렌더링은 상태나 크기가 변할 때만 한다.
(()=>{
 const target=document.querySelector('#scene'),pins=[...document.querySelectorAll('.pin')];
 if(!window.THREE)return;
 let renderer;
 try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true})}catch{return}
 target.append(renderer.domElement);
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));
 const world=new THREE.Scene(),camera=new THREE.OrthographicCamera(-10,10,7,-7,.1,120);
 camera.position.set(11,16,19);camera.lookAt(0,2.1,0);
 world.add(new THREE.HemisphereLight(0xfff9e9,0xa5c7c6,2.05));
 const sun=new THREE.DirectionalLight(0xfff5df,2.15);
 sun.position.set(-7,14,6);world.add(sun);sun.castShadow=true;
 Object.assign(sun.shadow.camera,{left:-14,right:14,top:14,bottom:-14});
 sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.0006;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 const shape=new THREE.BoxGeometry(1,1,1),paint=new Map();
 function box(x,y,z,w,h,d,color,geo=shape){
  if(!paint.has(color))paint.set(color,new THREE.MeshStandardMaterial({color}));
  const m=new THREE.Mesh(geo,paint.get(color));m.position.set(x,y+h/2,z);
  m.scale.set(w,h,d);m.receiveShadow=true;m.castShadow=h>.08;world.add(m);return m;
 }
 box(0,-.4,0,50,.25,50,0xbcdac8);
 const road=0x7f9694,white=0xfff7de,ink=0x244c50;
 box(0,-.14,0,42,.07,2.3,road);box(-1,-.14,0,2.3,.08,42,road);
 for(let i=-19;i<=19;i+=1.2){
   if(Math.abs(i+1)>1.4)box(i,-.055,0,.53,.012,.07,white);
   if(Math.abs(i)>1.5)box(-1,-.054,i,.07,.012,.53,white);
 }
 for(let n=0;n<7;n++)box(-2+n*.32,-.035,1.5,.17,.015,.54,white);
 function block(x,z,w,d){box(x,-.12,z,w,.17,d,0xd7d5be);box(x,.05,z,w-.28,.06,d-.28,0xe9e6d6)}
 block(-4.7,-3.55,4.6,4.5);block(-4.7,3.6,4.6,4.6);block(3.1,3.5,5.6,4.4);block(3.3,-3.7,6,4.8);
 function shop(x,z,color){
  box(x,.1,z,3.2,1.85,2.45,white);box(x,1.95,z,3.45,.21,2.7,color);
  box(x,.18,z+1.235,2.85,1.45,.06,ink);
  box(x+.68,.24,z+1.29,1.2,1.05,.05,0x9fc7cc);box(x-.76,.15,z+1.28,.85,1.28,.08,0x477077);
  for(let i=0;i<11;i++)box(x-1.5+i*.3,1.5,z+1.49,.302,.22,.78,i%2?white:color).rotation.x=.2;
  for(let i=0;i<3;i++)box(x+1.606,.48,z-.76+i*.75,.04,1,.57,ink);
  box(x,.13,z+1.87,3.35,.08,.46,color);
  box(x-.54,2.16,z-.2,1,.35,.72,0xc8cbc0);
 }
 shop(-4.65,3.14,0xb65730);shop(3,3.05,0x057c65);
 for(let i=0;i<3;i++){
  box(-4.6,i*1.22+.1,-3.48,3.12,1.22,2.52,ink);
  for(let j=0;j<5;j++)box(-5.75+j*.56,i*1.22+.34,-2.2,.44,.75,.05,0xafd4d5);
  for(let j=0;j<4;j++)box(-3.02,i*1.22+.34,-4.38+j*.59,.06,.75,.44,0x87adb5);
  box(-4.6,i*1.22+1.24,-3.48,3.36,.15,2.74,white);
 }
 box(-4.6,3.84,-3.4,1.65,.45,1.32,0x7a928f);
 const crown=new THREE.IcosahedronGeometry(.62,1);
 for(const [x,z] of [[1,-2],[2.6,-3],[4.6,-4],[1.2,-5],[5,-2],[-6.35,-1.8],[-2.85,4.6],[5.2,2],[.78,4.7],[-6.35,1.85],[3.55,-5.2],[-2.8,-5.2]]){
  box(x,0,z,.15,1.2,.15,0x85613f);box(x,.6,z,1,1.36,1,x>2?0x65975a:0x40855b,crown);
 }
 for(const [x,z,c] of [[3.8,.56,0xffae42],[-4,-.56,0xf5f0e0]]){
  box(x,.06,z,1.45,.35,.68,c);box(x,.41,z,.85,.29,.62,ink);box(x,.7,z,.81,.06,.61,c);
  for(const i of [-.47,.47])box(x+i,-.03,z,.27,.26,.72,0x334743);
 }
 const lamp=box(4,2.18,3.5,.48,.48,.48,0x14b46f);
 lamp.material=lamp.material.clone();
 function draw(){
  const w=target.clientWidth,h=target.clientHeight;if(!w||!h)return;
  const half=Math.max(7.35,9.4*h/w);
  Object.assign(camera,{left:-half*w/h,right:half*w/h,top:half,bottom:-half});
  camera.updateProjectionMatrix();renderer.setSize(w,h,false);renderer.render(world,camera);
  [[-4.6,4.65,-3.48],[-4.65,2.85,3.14],[3,3,3.05]].forEach((xyz,i)=>{
   const p=new THREE.Vector3(...xyz).project(camera);
   pins[i].style.left=(1+p.x)*50+'%';pins[i].style.top=Math.max(44,(1-p.y)*h/2)+'px';
  });
 }
 new ResizeObserver(draw).observe(target);
 window.setBusan=online=>{lamp.material.color.setHex(online?0x14b46f:0xf04b18);draw()};
})();
