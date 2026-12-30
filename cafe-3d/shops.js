// 단일 파일 체험과 동네 서버에서 같은 주문·대기열 규칙을 쓴다. 금액과 상태는 매장 쪽에서 결정한다.
'use strict';
const Town=(()=>{
  const stores=['고양이 카페','토끼 식당'];
  const menus=[
    [['아메리카노',3500,'coffee'],['카페라테',4200,'latte'],['말차라테',4800,'matcha'],['딸기우유',4500,'berry'],['버터 크루아상',3200,'bread'],['딸기 케이크',5900,'cake']],
    [['토마토 파스타',11500,'pasta'],['버섯 크림 파스타',12500,'cream'],['오므라이스',10500,'rice'],['가든 샐러드',7500,'salad'],['레몬에이드',4000,'lemon'],['딸기 케이크',5900,'cake']]
  ];
  const channels={counter:'카운터',kiosk:'키오스크',qr:'QR 주문',table:'테이블오더',pos:'POS'};
  const stages=['접수','준비 중','호출','전달 완료'];
  const fresh=()=>({orders:[],queue:[],serial:[100,200],seq:[0,0],auto:[true,true],revision:0});
  const code=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  const check=(ok,msg='요청을 확인해 주세요.')=>{if(!ok)throw new Error(msg)};
  const seated=(db,shop,seat)=>db.queue.find(w=>w.shop===shop&&w.seat===seat&&w.status==='이용 중');
  // 자동 시연은 매장별로 차례로 재생한다. 탭 수나 조회 횟수에 따라 처리 속도가 달라지지 않는다.
  function status(o,now){
    if(!o.auto)return o.step;
    const ms=now-o.at;
    return ms<3100?0:ms<8400?1:ms<11300?2:3;
  }
  function apply(db,c,now=Date.now()){
    const {shop,type,id}=c;
    check(shop===0||shop===1);
    check(typeof id==='string'&&/^[0-9a-f]{32}$/.test(id));
    const current=items=>items.find(row=>row.shop===shop&&row.id===id);
    const ticket=current(db.orders),w=current(db.queue);
    if(type==='order'){
      check(Object.hasOwn(channels,c.channel));
      const items=c.items;
      check(Array.isArray(items)&&items.length===menus[shop].length);
      check(items.every(n=>Number.isInteger(n)&&n>=0&&n<=10));
      const qty=items.reduce((a,b)=>a+b,0);
      check(qty>=1&&qty<=10,'주문 한 건에는 1개부터 10개까지 담을 수 있어요.');
      const seat=c.seat??0,visit=c.visit??'';
      // 재시도는 방문과 채널, 수량까지 같아야 한다. 이미 퇴장해도 같은 주문을 다시 만들지 않는다.
      if(ticket){
        check(ticket.channel===c.channel&&ticket.seat===seat&&ticket.visit===visit&&ticket.items.join()===items.join(),'이미 사용한 주문 번호예요.');
        return {number:ticket.number,created:false};
      }
      if(c.channel==='table'){
        check(Number.isInteger(seat)&&seat>=1&&seat<=3&&visit&&seated(db,shop,seat)?.id===visit,'테이블 이용이 끝났어요. 새로 입장해 주세요.');
      }else check(seat===0&&visit==='');
      const sum=items.reduce((a,n,i)=>a+n*menus[shop][i][1],0);
      const auto=db.auto[shop];
      const last=db.orders.findLast(o=>o.shop===shop&&o.auto);
      const at=auto?Math.max(now,(last?.at||0)+15100):now;
      const number=++db.serial[shop];
      db.orders.push({id,shop,seat,visit,items,channel:c.channel,sum,qty,number,auto,at,step:0,created:now});
      db.revision++;
      return {number,created:true};
    }
    if(type==='mode'){
      check(typeof c.auto==='boolean');db.auto[shop]=c.auto;
    }else if(type==='advance'){
      check(ticket&&!ticket.auto&&c.step===ticket.step&&ticket.step<3,'이미 처리했거나 자동 진행 중인 주문이에요.');
      ticket.step++;ticket.at=now;
    }else if(type==='wait'){
      check(Number.isInteger(c.people)&&c.people>0&&c.people<=4);
      if(w){check(w.people===c.people);return {number:w.number,created:false}}
      db.queue.push({shop,id,people:c.people,number:++db.seq[shop],status:'대기',seat:0});
    }else{
      check(w,'대기 내역을 찾지 못했어요.');
      if(type==='call'){
        check(w.status==='대기'&&db.queue.find(row=>row.shop===shop&&row.status==='대기')===w,'먼저 등록한 손님부터 호출해 주세요.');
        check(db.queue.filter(row=>row.shop===shop&&['호출','이용 중'].includes(row.status)).length<3,'빈 테이블이 없어요.');
        w.status='호출';
      }else if(type==='cancel'){
        check(w.status==='대기'||w.status==='호출');w.status='취소';
      }else if(type==='seat'){
        check(w.status==='호출'&&Number.isInteger(c.seat)&&c.seat>=1&&c.seat<=3);
        check(!seated(db,shop,c.seat),'다른 손님이 사용 중인 테이블이에요.');
        w.seat=c.seat;w.status='이용 중';
      }else if(type==='leave'){
        check(w.status==='이용 중');
        check(!db.orders.some(o=>o.shop===shop&&o.visit===id&&status(o,now)<3),'진행 중인 주문을 먼저 전달해 주세요.');
        w.status='퇴장';
      }else check(false);
    }
    db.revision++;
    return {created:true};
  }
  return {stores,menus,channels,stages,fresh,code,status,apply,seated};
})();
if(typeof module!=='undefined')module.exports=Town;
