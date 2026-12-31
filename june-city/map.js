// 77단계. 주문 상태를 읽어 창고·카페·은행과 배달 차량을 갱신하는 직교 투영 도시.
'use strict';
window.juneTown=(target='town')=>{
 const host=document.getElementById(target),T=window.THREE;
 if(!T)return;
 let renderer;
 try{renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})}catch{return}
 host.append(renderer.domElement);
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-12,12,10,-10,.1,120);
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const light=new T.DirectionalLight(0xfff0d4,2.25);light.position.set(-9,17,7);
 light.castShadow=true;light.shadow.mapSize.set(1024,1024);light.shadow.bias=-.0005;
 Object.assign(light.shadow.camera,{left:-16,right:16,top:16,bottom:-16});
 scene.add(new T.HemisphereLight(0xfffbf2,0x96a8b6,2),light);
 const cube=new T.BoxGeometry(),disk=new T.CylinderGeometry(.5,.5,1,24),ball=new T.SphereGeometry(.5,12,10),colors=new Map();
 function part(x,y,z,w,h,d,t,g=cube,group=scene){
  if(!colors.has(t))colors.set(t,new T.MeshStandardMaterial({color:t,roughness:.8}));
  const obj=new T.Mesh(g,colors.get(t));obj.scale.set(w,h,d);obj.position.set(x,y+h/2,z);
  obj.castShadow=h>.12;obj.receiveShadow=true;group.add(obj);return obj
 }
 const dark='#26464b',cream='#fff2cd',gold='#ffbf49',red='#cf583b',green='#23765e',blue='#6495ab';
 part(0,-.95,0,19,.85,19,'#6ca784');part(0,-.1,0,19,.12,19,'#92b77e');
 for(const a of [-3,3]){
  part(a,.025,0,1.8,.04,19,dark);part(0,.026,a,19,.04,1.8,dark);
  for(let i=-9;i<=9;i+=1.1)if(Math.abs(Math.abs(i)-3)>1){
    part(a,.075,i,.07,.02,.56,cream);part(i,.075,a,.56,.02,.07,cream)
  }
  for(const b of [-3,3])for(let i=-2;i<=2;i++){
    part(a+i*.3,.08,b+1.14,.15,.015,.43,cream);part(a-1.14,.08,b+i*.3,.43,.015,.15,cream)
  }
 }
 function tree(x,z,k){
  part(x,.18,z,.14,.73,.14,'#946143',disk);
  part(x,.66,z,.87,1.2+k*.08,.89,k%2?'#3a9063':'#5d9e48',ball)
 }
 const sites=[['본사','hq',blue,4],['데이터센터','infra',dark,2.9],['물류','supply',gold,1.65],
 ['은행','bank',green,2.45],['광장','orders',cream,0],['배달','orders',red,1.75],
 ['카페','pos',red,1.62],['식당','kds',green,1.82],['마트','market',blue,1.95]];
 const pins=[],stock=[],lamps=[];
 sites.forEach(([label,action,t,h],i)=>{
  const x=i%3*6-6,z=Math.floor(i/3)*6-6;
  part(x,.04,z,4.3,.18,4.3,'#ded8ba');
  if(i===4){
    part(x,.24,z,3,.25,3,cream,disk);part(x,.48,z,2.65,.09,2.65,'#54bbca',disk);
    part(0,.58,0,.46,1.2,.46,'#b9edeb',disk);part(0,1.7,0,.72,.72,.72,gold,ball)
  }else{
   part(x,.22,z-.28,3.24,h,2.68,i===1?'#50768c':'#fff0d5');
   part(x,h+.22,z-.28,3.56,.2,2.98,t);
   for(let f=0;f<=Math.floor(h-1);f++)for(let n=-1;n<=1;n++){
    part(x+n,.57+f,z+1.08,.73,.6,.08,i===1?'#98d7d7':dark);
    part(x+1.64,.57+f,z-.28+n,.08,.58,.59,dark)
   }
   if(i===3)for(let j=-1.3;j<1.6;j+=.87)part(x+j,.25,z+1.3,.23,2.14,.23,'white',disk);
   if(i>=5||i===2){
    for(let j=0;j<10;j++)part(x-1.53+j*.34,1.37,z+1.26,.34,.19,.83,j%2?t:cream).rotation.x=.22;
    part(x,.24,z+1.09,.65,1.16,.09,'#956336')
   }
   if(i===6){
    part(x,1.98,z-.42,1.45,.86,1.45,'white',disk);part(x,2.85,z-.42,1.23,.025,1.23,'#6d3624',disk);
    part(x+.7,2.32,z-.45,.68,.7,.19,cream,new T.TorusGeometry(.5,.12,8,20))
   }else if(i===2){
    for(let k=0;k<5;k++)stock.push(part(x-1+k*.5,1.99,z,.44,.5,.64,'#cf8439'))
   }else if(i===1||i===0){
    part(x-.61,h+.41,z-.65,1.25,.45,1.18,'#98bac2');part(x+.91,h+.42,z-.46,.1,.86,.1,dark,disk);
    lamps.push(part(x+.91,h+1.24,z-.46,.36,.36,.36,gold,ball))
   }else part(x,h+.41,z-.37,1.95,.28,1.42,cream)
  }
  tree(x-1.74,z+1.6,i);tree(x+1.73,z+1.55,i+1);
  const pin=document.createElement('button');pin.className='pin';pin.dataset.do='place';pin.dataset.id=action;pin.textContent=label;
  host.append(pin);pins.push({pin,x,z,h});
 });
 const van=new T.Group();scene.add(van);
 part(0,.28,0,1.1,.78,.8,gold,cube,van);part(.71,.24,0,.48,.6,.75,red,cube,van);
 part(.83,.53,0,.34,.25,.8,dark,cube,van);
 for(const a of [-.31,.62])for(const b of [-.41,.41])part(a,.08,b,.35,.16,.35,dark,disk,van).rotation.x=Math.PI/2;
 const walker=new T.Group();scene.add(walker);part(0,.14,0,.43,.63,.42,red,disk,walker);part(0,.74,0,.48,.48,.48,cream,ball,walker);
 let angle=.48,moving=false,until=0,frame=0;
 const low=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function draw(){
  const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
  const size=Math.max(9.6,13.6*h/w);
  camera.position.set(26*Math.sin(angle),22,26*Math.cos(angle));camera.lookAt(0,1.5,0);
  Object.assign(camera,{left:-size*w/h,right:size*w/h,top:size,bottom:-size});
  camera.updateProjectionMatrix();renderer.setSize(w,h,false);renderer.render(scene,camera);
  pins.forEach(({pin,x,z,h:y})=>{
    const v=new T.Vector3(x,y+1.1,z-.24).project(camera);
    pin.style.left=(v.x+1)*50+'%';pin.style.top=Math.max(28,Math.min(h-24,(1-v.y)*h/2))+'px'
  })
 }
 function move(now){
  frame=0;const n=low?0:now/1000;
  van.position.set(moving?7*Math.sin(n*.64):4.8,0,-3.42);van.rotation.y=moving&&Math.cos(n*.64)<0?Math.PI:0;
  walker.position.set(-2.56,.12,Math.sin(n*.6)*6);walker.rotation.y=n;
  if(host.clientWidth)renderer.render(scene,camera);
  if(!low&&!document.hidden&&host.clientWidth&&(moving||now<until))frame=requestAnimationFrame(move)
 }
 new ResizeObserver(draw).observe(host);
 return {rotate(){angle+=Math.PI/2;draw()},show(w,live){
   moving=w.orders.some(o=>o.state==='road');until=performance.now()+2100;
   stock.forEach((s,i)=>s.visible=w.stock[0]>i*4);
   lamps[1].material=colors.get(live?green:red);
   pins[7].pin.classList.toggle('hot',w.orders.some(o=>['paid','cooking'].includes(o.state)));
   if(!frame)move(performance.now());draw()
 }}
};
