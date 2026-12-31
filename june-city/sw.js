// 같은 출처의 승인된 정적 자원만 보관한다. 결제·주문 API와 URL 매개변수는 저장하지 않는다.
const version='june-city-shell-4';
const files=['./','map.js','city.css','city.js','desk.js','evolve.js','opsviews.js','ops.css','measure.json','policy.json','/june-pay/reports.js','/cafe-3d/three.js','/cafe-3d/qr.js','/PretendardVariable.woff2','/together/cat.svg'];
const paths=files.map(k=>new URL(k,self.location).pathname);
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('june-city-shell-')&&k!==version)await caches.delete(k);
 await self.clients.claim()
})()));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);
 if(url.origin!==location.origin||e.request.method!=='GET'||!paths.includes(url.pathname))return;
 e.respondWith(fetch(e.request).catch(()=>caches.open(version).then(c=>c.match(url.pathname))))
});
