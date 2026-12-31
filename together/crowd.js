// 서버의 매장·장소와 접속 순서를 카페와 식당 앞 3D 좌표에 배치한다.
'use strict';
window.sharedVisitors=({scene,group,box,cyl,ball,shade,label,pack,camera,gap})=>{
  const actors=new Map(),colors=['#ed7851','#229881','#785da6','#d6a12a','#517fb1','#b65469'];
  const fur=['#eba45f','#fff4de','#af8264','#dc7243','#965c36','#c67d4e'];
  function create(p){
    const root=group(scene),body=group(root),coat=colors[(p.n-1)%6],skin=fur[(p.n-1)%6];
    const torso=group(body),limbs=[],ears=(p.n-1)%6;
    shade(root,0,.02,0,1.18,.79);
    cyl(torso,coat,0,.87,0,.345,.74,.41);
    box(torso,'#fff1be',0,.89,.346,.36,.25,.08,.035);
    ball(torso,skin,0,1.56,0,.549,.493,.515);
    for(const sign of [-1,1]){
      const long=ears===1,pointed=ears===0||ears===3;
      const ear=pointed?cyl(torso,skin,sign*.32,1.98,0,.012,.49,.213):
        ball(torso,skin,sign*.29,2,0,.157,long?.43:.181,.139);
      ear.rotation.z=-sign*(long?.13:.24);
      ball(torso,'#37261c',sign*.184,1.599,.478,.041,.061,.032,10);
      ball(torso,'#fb9c87',sign*.29,1.485,.42,.077,.042,.026,10);
      const leg=group(body,sign*.158,.55,0),arm=group(body,sign*.391,1.116,0);
      cyl(leg,'#443756',0,-.21,0,.123,.41);
      box(leg,'#fff7cf',0,-.44,.05,.242,.193,.35,.07);
      cyl(arm,coat,0,-.16,0,.127,.34);
      ball(arm,skin,0,-.4,0,.117);
      pack(arm,false);pack(leg,false);
      limbs.push({leg,arm,sign});
    }
    ball(torso,'#fff3d6',0,1.44,.46,.175,.117,.102);
    ball(torso,'#382321',0,1.49,.56,.063,.045,.034);
    pack(torso,false);
    const plate=label(root,'','#fff',0,2.68,0,1.86,.52),map=plate.material.map;
    const ctx=map.image.getContext('2d'),{width:w,height:h}=map.image;
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle=p.me?'#056451':'#382b20';ctx.beginPath();ctx.roundRect(0,0,w,h,h/2);ctx.fill();
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff9e9';ctx.font='bold 76px Pretendard, sans-serif';
    ctx.fillText((p.me?'나 · ':'')+p.name,w/2,h*.51,w*.88);map.needsUpdate=true;
    root.scale.setScalar(.83);root.position.set(p.shop*gap+2.5,0,5.4);
    return {root,body,limbs,plate,step:0};
  }
  function update(people){
    for(const [n,a] of actors)if(!people.some(p=>p.n===n)){
      scene.remove(a.root);
      a.root.traverse(m=>{
        if(m===a.plate){m.material.map.dispose();m.material.dispose();m.geometry.dispose()}
        else if(m.geometry?.attributes?.color)m.geometry.dispose();
      });
      actors.delete(n);
    }
    const occupied=new Map();
    for(const p of people.slice().sort((a,b)=>a.n-b.n)){
      if(!actors.has(p.n))actors.set(p.n,create(p));
      const a=actors.get(p.n),pos=p.pos;
      // 4개 목적지와 두 매장 사이를 연속 보행한다. 카메라 이동과 독립적으로 실제 위치를 기억한다.
      const points=[[.15,3.12],[-2.68,4.15],[2.44,3.8],[4.51,5.42]];
      const [x,z]=points[pos];
      const others=occupied.get(p.shop)||[];
      // 이름표가 서로 가려지지 않도록 같은 매장의 빈 자리를 가까운 순으로 배정한다.
      let k=0;
      do{
        const side=pos>1?-1:1;
        a.x=p.shop*gap+x+side*[0,1,-1,2,-2,3,-3][k%7]*1.91;
        // 식당 앞 야외 테이블을 피해서 입구·테라스 방문자는 의자 앞 통로에 세운다.
        a.z=(p.shop&&(pos===1||pos===2)?5.42:z)+Math.floor(k/7)*1.87;
        k++;
      }while(k<128&&others.some(o=>Math.abs(.946*(o.x-a.x)-.324*(o.z-a.z))<1.62&&Math.abs(o.z-a.z)<2.5));
      others.push(a);occupied.set(p.shop,others);
      a.angle=pos===0?Math.PI+.32:.32;
    }
  }
  function animate(ms,dt,still){
    for(const a of actors.values()){
      const {root,body,limbs,plate}=a,dx=a.x-root.position.x,dz=a.z-root.position.z,d=Math.hypot(dx,dz);
      const step=still?d:Math.min(d,dt*4.8);
      if(d>.001){root.position.x+=dx*step/d;root.position.z+=dz*step/d}
      const walking=!still&&d>.05;
      a.step+=step*2.8;
      const angle=walking?Math.atan2(dx,dz):a.angle;
      const diff=angle-body.rotation.y;
      body.rotation.y+=still?diff:Math.atan2(Math.sin(diff),Math.cos(diff))*Math.min(dt*12,1);
      const stride=walking?Math.sin(a.step)*.53:0;
      for(const {leg,arm,sign} of limbs){leg.rotation.x=stride*sign;arm.rotation.x=-stride*sign}
      body.position.y=walking?.065*Math.abs(Math.cos(a.step)):0;
      plate.quaternion.copy(camera.quaternion);
    }
  }
  return {update,animate};
};
