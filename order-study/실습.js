// 오프라인 실습 페이지. 선택에 따른 설명만 바꾸며 주문 API를 호출하지 않는다.
const menu=document.querySelector('.toolbar .menu');
const closeButton=document.querySelector('aside .menu');
// 작은 노트북에서도 뒤쪽 장으로 이동하면 목차 안에서 현재 장이 보이게 한다.
const sidebar=document.querySelector('aside');
const activeLink=sidebar.querySelector('[aria-current="page"]');
if(activeLink && sidebar.clientHeight && activeLink.offsetTop+activeLink.offsetHeight>sidebar.clientHeight){
    sidebar.scrollTop=activeLink.offsetTop-sidebar.clientHeight/2;
}
// 모바일 목차를 닫을 때 읽던 위치를 복원한다. 같은 문서의 링크는 기본 앵커 이동을 따른다.
let readingPosition=0;
function setNavigation(open){
    if(open)readingPosition=window.scrollY;
    document.body.classList.toggle('nav-open',open);
    menu.setAttribute('aria-expanded',String(open));
    if(open){window.scrollTo(0,0);closeButton.focus()}
    else{menu.focus({preventScroll:true});window.scrollTo(0,readingPosition)}
}
window.matchMedia('(max-width:820px)').addEventListener('change',event=>{
    if(!event.matches && document.body.classList.contains('nav-open'))setNavigation(false);
});
menu.onclick=()=>setNavigation(true);
closeButton.onclick=()=>setNavigation(false);
// 작은 화면에서 같은 문서의 목차 항목을 누르면 본문을 가리지 않게 메뉴를 닫는다.
// 데스크톱에서도 기본 앵커 이동을 유지하도록 클릭 핸들러에서 false를 반환하지 않는다.
document.querySelectorAll('.toc a').forEach(a=>a.addEventListener('click',()=>{
    if(document.body.classList.contains('nav-open'))setNavigation(false);
}));
document.addEventListener('keydown',event=>{
    if(event.key==='Escape' && document.body.classList.contains('nav-open'))setNavigation(false);
});
document.querySelector('.print').onclick=()=>window.print();
// 인쇄본에서도 모든 질문과 답을 읽을 수 있도록 펼친 뒤 원래 상태를 복원한다.
let closed=[];
window.addEventListener('beforeprint',()=>{closed=[...document.querySelectorAll('details:not([open])')];closed.forEach(d=>d.open=true)});
window.addEventListener('afterprint',()=>closed.forEach(d=>d.open=false));
const buttons=document.querySelectorAll('.choices button');
const outcomes=document.querySelectorAll('.result');
function select(index){
    buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(index===i)));
    outcomes.forEach((result,i)=>result.hidden=index!==i);
}
buttons.forEach((button,index)=>button.onclick=()=>select(index));
select(0);
// file://에서 클립보드 권한을 받지 못해도 사람이 직접 복사할 수 있도록 코드를 선택한다.
document.querySelectorAll('.copy').forEach(button=>{
    button.onclick=async()=>{
        const code=button.closest('.code').querySelector('code');
        try{
            await navigator.clipboard.writeText(code.textContent);
            button.textContent='복사 완료';
        }catch{
            const range=document.createRange();range.selectNodeContents(code);
            const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
            button.textContent=document.execCommand('copy')?'복사 완료':'직접 복사';
        }
        setTimeout(()=>button.textContent='복사',2000);
    };
});
