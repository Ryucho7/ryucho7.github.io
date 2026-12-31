// 계산과 수불은 AWS에서 함께 대조한다. 페이지에는 확정된 화면만 반영한다.
'use strict';
const $=id=>document.getElementById(id),origin='https://ryucho7.github.io',endpoint='https://afvdxkyccg.execute-api.ap-southeast-2.amazonaws.com/retail/v1';
const projects=[["product","상품","상품과 바코드","ProductFlow"],["pricing","할인","행사와 회원 할인","PricingFlow"],["checkout","계산","셀프계산대","CheckoutFlow"],["shelf","매대","스마트 매대","ShelfFlow"],["fresh","신선","신선도 관리","FreshFlow"]];
const embed=parent!==window&&new URLSearchParams(location.search).get('street')==='1';
const out=$('output'),format=n=>n.toLocaleString('ko-KR'),won=n=>format(n)+'원',point=n=>format(n)+' P';
const post=(type,body={})=>parent.postMessage({type,...body},origin);
const clock=n=>'D+'+Math.floor((18+n)/24)+' '+String((18+n)%24).padStart(2,'0')+':00';
const cartSize=()=>Object.values(m.cart).reduce((x,y)=>x+y,0);
const slug=()=>Math.max(0,projects.findIndex(x=>x[0]===location.hash.slice(1)));
let tab=slug(),sku=0,m=null,rev=-1,busy=false,active=true,problem='',filter='',routeBill=0;
const book={orders:[],tickets:[],events:[],lots:[],power:0,city:0,action:null};
function el(root,tag,text='',style=''){
  const a=document.createElement(tag);if(text!=='')a.textContent=text;if(style)a.className=style;root.append(a);return a;
}
function btn(root,text,action,style=''){
  const a=el(root,'button',text,style);a.type='button';a.onclick=action;return a;
}
function trigger(root,name,op,i=0,k=0,style=''){
  const a=btn(root,name,()=>send([op,i,k]),style);a.dataset.op=op;return a;
}
function line(root,a,b){
  const row=el(root,'div','','line');el(row,'span',a);el(row,'strong',b);return row;
}
const actions=(root=out)=>el(root,'div','','row');
const note=(text,root=out)=>el(root,'p',text,'note');
function warn(text){$('notice').textContent=text}
function disable(){
  out.setAttribute('aria-busy',String(busy));
  for(const a of out.querySelectorAll('[data-op]'))a.disabled=busy||!!problem||m.log.length>=300;
  $('retry').disabled=busy;
}
function updateScene(){
  if(!embed||!active||!m)return;
  post('retail-view',{tab,summary:{sku,cart:Object.entries(m.cart).flatMap(([id,n])=>Array(n).fill(Number(id))).slice(0,8),total:m.preview.amount,
      items:m.items.map(r=>({price:r.price,available:r.available,alert:r.frozen||r.tag!==r.version||!r.available}))}});
}
async function send(command=null){
  if(busy||!active||(command&&problem))return;
  busy=true;disable();
  if(embed){
    if(command)post('retail-action',{action:command,rev});else post('retail-retry');
    return;
  }
  try{
    const res=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({book,log:m?.log||[],command,rush:0}),signal:AbortSignal.timeout(16000)});
    if(!res.ok)throw Error();
    const data=await res.json();
    book.events=data.events;m=data.market;problem='';
  }catch{problem='장부 확인 보류 · 다시 조회하세요.'}
  busy=false;render();
}
function choose(i){
  tab=i;if(!embed)history.replaceState(null,'','#'+projects[tab][0]);
  render();window.scrollTo(0,0);
}
function select(i){
  sku=i;render();
}
function basket(){
  const box=el(out,'div','','receipt');
  const a=el(box,'div');
  el(a,'span','카트 '+cartSize()+'개');
  el(a,'strong',m.preview.error||won(m.preview.amount));
  if(tab!==2)btn(box,'계산하기 →',()=>choose(2));
  else btn(box,'상품 더 담기',()=>choose(0));
  if(!m.preview.error&&m.preview.before>m.preview.amount)
    el(a,'small',won(m.preview.before-m.preview.amount)+' 할인');
}
function picker(){
  const chips=el(out,'div','','skus');
  for(const p of m.items){
    const a=btn(chips,p.option,()=>select(p.id));a.setAttribute('aria-pressed',p.id===sku);
  }
}
// 원본 13자리의 좌우 부호와 패리티를 조합해 실제 선택한 SKU의 EAN-13 막대를 그린다.
function drawCode(section,code){
  const left=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
  const parity=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'][code[0]];
  const invert=s=>s.replace(/[01]/g,c=>c==='0'?'1':'0');
  const digits=[...code];
  const a=digits.slice(1,7).map((c,j)=>parity[j]==='L'?left[c]:[...invert(left[c])].reverse().join('')).join('');
  const b=digits.slice(7).map(c=>invert(left[c])).join('');
  const bars='101'+a+'01010'+b+'101';
  const canvas=el(section,'canvas','','barcode');canvas.width=234;canvas.height=92;
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label','바코드 '+code);
  const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,234,92);ctx.fillStyle='#11271f';
  [...bars].forEach((v,i)=>{if(v==='1')ctx.fillRect(22+i*2,4,2,84)});
}
function product(){
  basket();
  const search=el(out,'div','','finder');
  const q=el(search,'input');q.type='search';q.value=filter;q.placeholder='상품명, 옵션, 바코드';q.setAttribute('aria-label','상품 검색');
  const scanCode=()=>{
    const item=m.items.find(p=>p.code===q.value.trim());
    if(!item){warn('등록된 13자리 바코드를 입력하세요.');return}
    sku=item.id;filter='';send(['scan',sku,Number(item.code)]);
  };
  btn(search,'바코드 스캔',scanCode).dataset.op='scan';
  q.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)scanCode()};
  const list=el(out,'section','','catalog');
  const inventory=()=>{
    list.replaceChildren();
    for(const p of m.items){
      const key=(p.name+p.option+p.category+p.code).replace(/\s/g,'').toLowerCase();
      if(!key.includes(filter.replace(/\s/g,'').toLowerCase()))continue;
      const item=el(list,'div','','product');
      const name=btn(item,'',()=>{sku=p.id;render();$('edit').scrollIntoView({block:'nearest'})});
      el(name,'i','','pack p'+p.id);
      const label=el(name,'span');el(label,'b',p.name+' · '+p.option);
      el(label,'small',won(p.price)+' · '+(p.frozen?'실사 필요':p.tag!==p.version?'가격표 대기':p.available+'개 남음'));
      if(p.id===2&&m.lots.some(l=>l.sku===2&&l.on&&!l.hold&&l.expires-m.hour<=2))el(label,'em','마감 30%');
      if([0,1,3,5].includes(p.id))el(label,'em',({0:'1+1',1:'5봉 4천원',3:'3개 5천원',5:'6병 3,990원'})[p.id]);
      const add=btn(item,m.cart[p.id]?'+ '+m.cart[p.id]:'담기',()=>{sku=p.id;send(['scan',sku,Number(p.code)])},'add');
      add.dataset.op='scan';add.setAttribute('aria-label',p.option+' 담기');
    }
    if(!list.children.length)note('일치하는 상품이 없습니다. 검색어를 지우고 다시 찾아보세요.',list);
    disable();
  };
  q.oninput=()=>{filter=q.value;inventory()};inventory();
  const a=actions();trigger(a,'행사 상품 8개 담기','sample',0,0,'primary');btn(a,'할인 비교',()=>choose(1));
  note('상품명을 선택하면 바코드와 가격 이력을 확인할 수 있습니다. 행사 예제는 기존 카트를 교체합니다.');
  const p=m.items[sku];
  const section=el(out,'section','','edit');section.id='edit';
  el(section,'h2',p.name+' · '+p.option);
  drawCode(section,p.code);line(section,p.code,'가격 버전 '+p.version);
  const row=actions(section);
  const input=el(row,'input');input.type='number';input.min=100;input.max=50000;input.value=p.price;input.setAttribute('aria-label','새 판매가');
  btn(row,'판매가 변경',()=>{
    if(!input.value||!input.checkValidity()){warn('100~50,000원 사이 정수로 입력하세요.');input.focus();return}
    send(['revise',sku,Number(input.value)]);
  }).dataset.op='revise';
  if(p.tag!==p.version)btn(row,'매대 가격표 확인',()=>choose(3));
  for(const [i,old,price,v] of m.changes.filter(r=>r[0]===sku).reverse())line(section,'버전 '+v,won(old)+' → '+won(price));
}
function cart(){
  if(!cartSize()){
    note('흰우유 2개, 순한 라면 5개, 도시락 1개로 행사를 체험하세요.');
    trigger(actions(),'행사 상품 8개 담기','sample',0,0,'primary');return;
  }
  if(m.preview.error){
    note(m.preview.error+' · 수량과 매대를 확인하세요.');
    btn(actions(),'매대 확인',()=>choose(3));
  }
  for(const [id,n] of Object.entries(m.cart)){
    const p=m.items[id],r=m.preview.lines.find(l=>l.sku===p.id);
    const row=el(out,'div','','product');
    const body=el(row,'div');el(body,'b',p.option+' × '+n);
    if(r){
      el(body,'small',won(r.before)+' → '+won(r.amount));
      const marks=r.marks.filter(v=>v>0);
      if(marks.length)el(body,'em','마감 대상 '+marks.length+'개 · 최대 '+Math.max(...marks)+'%');
      if(r.offers.length)el(body,'em',r.offers.join(' · '));
    }
    trigger(row,'−','remove',p.id).setAttribute('aria-label',p.option+' 빼기');
    trigger(row,'+','scan',p.id,Number(p.code)).setAttribute('aria-label',p.option+' 더하기');
  }
  const row=actions();
  trigger(row,'카트 비우기','reset');
  if(!m.joined)trigger(row,'가입하고 2,000 P 받기','join');
}
function pricing(){
  basket();cart();
  const a=actions();
  trigger(a,m.member?'회원 할인 끄기':'회원 할인 5% 적용','member').setAttribute('aria-pressed',m.member);
  note('동일 옵션끼리 묶습니다. 낱개에는 마감가와 회원가 중 낮은 가격을 쓰고, 묶음 조합과 비교합니다.');
  line(out,'정상가',won(m.preview.before));
  line(out,'최종 할인',won(m.preview.before-m.preview.amount));
  line(out,'보유 포인트',point(m.available));
  note('우유 1+1 중 하나만 반품하면 남은 우유 한 개는 정상가로 돌아가며, 회원가 적용 여부에 따라 환불액이 달라집니다.');
}
function pay(){
  basket();cart();
  const t=m.preview.tender;
  line(out,'지갑 · 계좌',won(m.wallet)+' · '+won(m.bank));
  line(out,'보유 포인트',point(m.available));
  if(cartSize()&&!m.review&&!m.pending){
    const p=actions();
    trigger(p,'포인트 전액 사용','points',0,Math.max(0,Math.min(m.available,500000)));
    if(m.points)trigger(p,'포인트 해제','points');
    const modes=actions();
    ['지갑','계좌','지갑 + 계좌'].forEach((s,i)=>trigger(modes,s,'mode',i).setAttribute('aria-pressed',m.mode===i));
    if(m.mode===2)note('지갑에서 최대 5,000원을 쓰고 나머지는 계좌에서 결제합니다.');
    const delivery=actions();
    ['직접 수령','바람 도서관','노을 아파트','호수 공원'].forEach((s,i)=>trigger(delivery,s,'delivery',i).setAttribute('aria-pressed',m.delivery===i));
    if(t){
      line(out,'포인트 차감',point(t.points));line(out,'지갑 · 계좌 차감',won(t.wallet)+' · '+won(t.bank));
      const a=actions(),n=m.bills.length+1;
      trigger(a,won(t.total)+' 결제','pay',n,t.total,'primary');
      trigger(a,'승인 거절 실습','decline',n,t.total);
      trigger(a,'응답 유실 실습','lost',n,t.total);
    }else if(!m.preview.error)note('잔액이 부족합니다. 수단을 바꾸거나 금융센터에서 충전하세요.');
  }
  if(m.pending)return;
  el(out,'h2','영수증과 반품');line(out,'누적 구매액',won(m.gross));line(out,'주차 혜택',m.parking+'분');
  note('1만 원부터 30분, 3만 원부터 60분입니다. 출차 후에는 해당 요금이 유지됩니다.');
  line(out,'금융센터 지급 예정',won(m.due));
  if(m.due)trigger(actions(),'전체 가맹점 정산','settle');
  for(const r of m.returns.slice(-4).reverse()){
    line(out,'#'+r.bill+' '+m.items[r.sku].name+' '+r.stock,won(r.amount)+' 반품');
    note('지갑 '+won(r.wallet)+' · 계좌 '+won(r.bank)+' · 포인트 '+point(r.points));
  }
  for(const b of [...m.bills].reverse()){
    const h=el(out,'section','','bill');el(h,'h3','영수증 #'+b.id+' · '+(b.units.length?won(b.tender.total):'반품 완료'));
    note('최초 '+won(b.original)+' · 남은 결제 '+point(b.tender.points)+' / 지갑 '+won(b.tender.wallet)+' / 계좌 '+won(b.tender.bank),h);
    if(b.route&&b.units.length){
      const a=actions(h);
      btn(a,routeBill===b.id?'지도 닫기':'배송 지도',()=>{routeBill=routeBill===b.id?0:b.id;render()});
      el(a,'strong',b.route.winner+' · '+['배차','픽업','배송 중','도착'][b.stage]);
      if(routeBill===b.id){
        const frame=el(h,'iframe');frame.id='delivery';frame.title='DeliveryFlow 가상 지도';
        frame.src='/deliveryflow/?'+new URLSearchParams({retail:1,bill:b.id,dest:b.dest,stage:b.stage,rider:b.route.winner,meters:b.route.meters});
      }
    }
    for(const u of b.units){
      const row=el(h,'div','','product');el(row,'span',m.items[u.sku].option+' · LOT '+u.code);
      if(!b.route||![1,2].includes(b.stage))trigger(row,won(u.back)+' 반품','return',b.id,u.id);
    }
  }
}
function shelf(){
  picker();
  const p=m.items[sku],d=p.forecast,order=p.pending;
  el(out,'h2',p.name+' · '+p.option);
  line(out,'매대 · 창고',p.available+'개 · '+p.rack+'개');
  line(out,'상품 · 가격표 버전','v'+p.version+' · v'+p.tag);
  if(p.tag!==p.version)trigger(actions(),'가격표 동기화','label',sku,0,'primary');
  line(out,'최근 센서값',p.measured===null?'미측정':p.measured+'개');
  note((p.frozen?'실사 전 판매 중지':'센서 차이 없음')+' · 과거 신호 무시 '+m.stale+'건');
  const a=actions();
  trigger(a,'오차 감지','sensor',sku);trigger(a,'과거 신호','late',sku);trigger(a,'실사 확인','count',sku);
  const b=actions();trigger(b,'창고에서 보충','fill',sku,0,'primary');
  line(out,'예상 수요'+(m.rush?' · 공연 인파 반영':''),d.count+'개');
  line(out,'가맹점 매입 자금',won(m.merchant));
  if(order){
    line(out,'발주 #'+order.no,order.qty+'개 · '+won(order.qty*p.cost));
    if(!order.ready)trigger(b,'생산 및 검사','produce',sku,order.no);
    else{
      line(out,'원료 · 양품',order.raw+'g · '+order.good+'g');
      trigger(b,'입고 확정','receive',sku,order.no);
    }
  }else trigger(b,'발주량 확인 및 주문','order',sku);
  note('판매 가능 재고가 4개 이하가 되면 수요 예측에 따라 자동 발주합니다. 생산 검사 후 입고를 확정해야 창고 수량이 늘어납니다.');
}
function fresh(){
  line(out,'영업 시각',clock(m.hour));
  const row=actions();for(const t of [1,2,6,24])trigger(row,t+'시간 경과','time',t);
  line(out,'누적 폐기 · 원가',m.waste+'개 · '+won(m.expired));
  note('남은 시간이 6시간 이하면 15%, 2시간 이하면 30% 할인합니다. 기한이 가까운 LOT부터 출고합니다.');
  picker();
  for(const [i,r] of m.lots.entries()){
    if(r.sku!==sku)continue;
    const age=r.expires-m.hour;
    line(out,'LOT '+r.code+' · '+clock(r.expires),r.hold?'회수 격리':age<=0?'기한 경과':age+'시간 남음');
    note('매대 '+r.on+' · 창고 '+r.rack+' · 판매 '+r.sold+' · 폐기 '+r.waste);
    if(r.orders.length)note('회수 대상 '+r.orders.map(([b,q])=>'#'+b+' '+q+'개').join(' / '));
    if(!r.hold)trigger(actions(),'LOT '+r.code+' 격리','recall',sku,i);
  }
  el(out,'h2','시간별 폐기 수량');
  if(!m.series.length)note('시계를 진행하면 폐기 수량을 확인할 수 있습니다.');
  for(const [h,n] of m.series.slice(-8).reverse()){
    line(out,clock(h),n+'개');
    const meter=el(out,'meter');meter.max=Math.max(1,...m.series.map(r=>r[1]));meter.value=n;meter.setAttribute('aria-label',clock(h)+' 폐기');
  }
}
function render(){
  const [id,,title,name]=projects[tab];
  [...$('floors').children].forEach((a,i)=>a.setAttribute('aria-pressed',i===tab));
  $('title').textContent=title;
  $('source').textContent=(embed?'상점가 장부':'예제 · 새로고침 시 초기화')+(m?' · '+clock(m.hour):'');
  for(const [k,url] of Object.entries({guide:'guide.html#'+id,qa:'guide.html?view=qa#'+id,code:'https://github.com/Ryucho7/'+name.toLowerCase()})){
    const a=$(k);a.href=url;if(embed){a.target='_blank';a.rel='noopener'}
  }
  warn(problem||(m?.log.length>=300?'실습 300회 한도에 도달했습니다.':m?.message||''));
  if(!m){disable();return}
  out.replaceChildren();
  if(m.pending||m.review){
    const a=actions();
    if(m.pending)trigger(a,'영수증 #'+m.pending+' 전표 조회','confirm',m.pending,0,'primary');
    else{
      note('위험 심사 보류 · '+won(m.review.total)+' 결제 조건을 확인하세요.');
      line(out,'RiskFlow 합성 점수',m.review.score+'점');
      note(m.review.path.join(' / ')+' · 모의 심사에서 새 수취인 조건을 가정합니다.');
      line(out,'포인트',point(m.review.tender.points));
      line(out,'지갑 · 계좌',won(m.review.tender.wallet)+' · '+won(m.review.tender.bank));
      trigger(a,'심사 승인','approve',m.review.n,m.review.total,'primary');trigger(a,'반려','reject');
    }
  }else [product,pricing,pay,shelf,fresh][tab]();
  disable();updateScene();
}
projects.forEach(([,name],i)=>btn($('floors'),name,()=>choose(i)));
$('retry').onclick=()=>send();
window.addEventListener('message',e=>{
  if(e.origin!==origin)return;
  const d=e.data;
  if(e.source===$('delivery')?.contentWindow&&d?.type==='mart-route'){
    const b=m.bills.find(r=>r.id===routeBill);
    if(b&&d.bill===b.id&&d.stage===b.stage+1&&d.stage<=3)send(['ship',b.id,d.stage]);
    return;
  }
  if(!embed||e.source!==parent)return;
  if(d?.type==='industry-stop'){active=false;return}
  if(d?.type==='industry-open'){active=true;busy=false;post('industry-ready');post('retail-ready');updateScene();return}
  if(d?.type==='retail-state'&&active){
    const changed=rev!==d.rev||problem!==d.warning;
    busy=d.busy;problem=d.warning;
    if(d.model){rev=d.rev;m=d.model}
    if(changed)render();else disable();
  }
});
render();
if(embed){
  document.body.classList.add('embedded');
  window.addEventListener('keydown',e=>{if(e.key==='Escape')post('industry-close')});
  post('industry-ready');post('retail-ready');
}else{window.onhashchange=()=>choose(slug());send()}
