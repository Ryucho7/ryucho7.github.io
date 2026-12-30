// 낮과 밤을 바꿔도 사용자가 고른 시간에 맞게 같은 버튼에서 체험으로 이동한다.
const id = name => document.getElementById(name);
// 파일로 열면 폴더 목록 대신 같은 저장소의 3D 체험을 연다.
const streetHome=document.querySelector('.street-home');
if(streetHome&&location.protocol==='file:')streetHome.href='cafe-3d/index.html';
const modes = document.querySelectorAll('[data-mode]');
const day = ['커피를 시켰는데', '답이 없다면?', id('lead').textContent, '커피 주문해 보기', 'order', 'OPEN'];
const night = ['오늘 번 돈이', '맞지 않는다면?', '가게 문을 닫기 전, 주문서와 카드 기록을 살펴보세요. 맞지 않는 거래는 따로 모아 두었어요.', '장부 맞춰 보기', 'sales', 'CLOSED'];
modes.forEach(button => button.addEventListener('click', () => {
    const late = button.dataset.mode === 'night';
    document.body.classList.toggle('night', late);
    modes.forEach(el => el.setAttribute('aria-pressed', String(button === el)));
    const [first, second, lead, action, route, sign] = late ? night : day;
    id('title').replaceChildren(first, document.createElement('br'), second);
    id('lead').textContent = lead;
    id('start').textContent = action;
    id('start').hash = route;
    id('sign').textContent = sign;
}));
// 퀴즈는 선택한 이유를 설명한다. 별도 점수나 방문 기록은 남기지 않는다.
for (const key of ['sum','check']) {
    id(key).onclick = () => {
        const ok = key === 'check';
        id('answer').textContent = (ok ? '맞아요! ' : '남은 금액은 같아요. 하지만 ') +
            '결제와 환불이 각각 2천 원씩 달라요. 두 기록을 따로 확인할 때까지 이 거래는 보류합니다.';
        for (const choice of ['sum','check']) id(choice).setAttribute('aria-pressed',String(choice === key));
    };
}
// 체험에서 특정 설계로 넘어오면 해당 항목만 자동으로 펼친다.
function reveal() {
    const target = id(location.hash.slice(1));
    if (target instanceof HTMLDetailsElement) {
        target.open = true;
        target.scrollIntoView({block:'start'});
    }
}
window.addEventListener('hashchange', reveal);
reveal();
