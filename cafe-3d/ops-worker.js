// 공개판 정적 파일만 오프라인 대기열을 위해 보관한다. API, 손님 QR, 쿼리 키는 캐시하지 않는다.
'use strict';
const prefix='/cafe-3d/',name='operations-shell-v1';
const files=['','ops.js','ops.css','ops-cloud.js','app.js','actors.js','cafe.css','street.css','cloud.js',
  'shops.js','street.js','scene.js','guest.js','finance.js','qr.js','trace.js','trace-source.js','three.js'].map(s=>prefix+s);
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==self.location.origin||!files.includes(u.pathname))return;
  if(u.pathname===prefix&&u.searchParams.get('ops')!=='1')return;
  e.respondWith(fetch(e.request).catch(()=>caches.open(name).then(c=>c.match(u.pathname))));
});
