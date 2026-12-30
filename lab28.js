// 실습 화면은 공개된 합성 결과만 읽는다. 선택해도 결제, 브로커, 서버를 호출하지 않는다.
const cases=JSON.parse(document.getElementById('cases').textContent);
const buttons=document.querySelectorAll('[data-case]');
function showCase(i) {
  const [title,summary,note,metric,steps]=cases[i];
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.case)===i)));
  document.getElementById('result').textContent=summary;
  document.getElementById('note').textContent=note;
  document.getElementById('current').textContent=title;
  document.getElementById('number').textContent=metric;
  document.getElementById('route').replaceChildren(...steps.map(text=>{
    const item=document.createElement('li');
    item.textContent=text;
    return item;
  }));
}
buttons.forEach(b=>b.addEventListener('click',()=>showCase(Number(b.dataset.case))));
showCase(Number(document.getElementById('cases').dataset.start));
// 로컬 파일로 열어도 한국어 파일명으로 옆 단계에 이동할 수 있게 한다.
if (location.protocol==='file:') {
  const files={"./":"index.html","./cache.html":"23단계_Redis_캐싱과_장애대응.html","./performance.html":"22단계_k6_부하테스트와_성능개선.html","./studio.html":"통합_실습과_기술면접.html","./monitor.html":"20단계_통합_모니터링.html","./power.html":"19단계_AWS_비용과_자동운영.html","./recovery.html":"21단계_장애_복구와_메모리_개선.html","./query.html":"24단계_PostgreSQL_실행계획과_인덱스.html","./events.html":"25단계_Kafka_대량소비와_재처리.html","./saga.html":"26단계_Saga_결제대조와_보상.html","./rollout.html":"27단계_무중단_조회전환과_자동롤백.html","./reliability.html":"28단계_통합_성능개선_보고서와_포트폴리오.html"};
  document.querySelectorAll('a').forEach(a=>{
    const name=a.getAttribute('href').split('#')[0];
    if(Object.hasOwn(files,name))a.href=files[name]+a.hash;
  });
}
