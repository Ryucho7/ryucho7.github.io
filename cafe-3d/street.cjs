// 모의 매장 전용 서버. 운영자 화면은 루프백에만 열고 선택한 사설 주소에는 QR 손님 화면만 제공한다.
'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {DatabaseSync}=require('node:sqlite');
const Town=require('./shops.js');
const port=Number(process.env.CAFE_PORT||4178);
const lan=process.env.CAFE_GUEST_IP;
if(lan&&(!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(lan)||
 !Object.values(os.networkInterfaces()).flat().some(a=>a.address===lan&&a.family==='IPv4')))throw Error('이 PC의 사설 IPv4 주소를 지정해 주세요.');
const address='127.0.0.1',base='http://'+address+':'+port;
const publicBase=lan?'http://'+lan+':'+(port+1):base;
const keys=Town.stores.map(()=>Town.code());
const links=keys.map(key=>publicBase+'/q/'+key);
const dir=process.env.CAFE_DATA||'D:/UnionPOS-Data/JUNE_PROJECT/cafe-3d';
fs.mkdirSync(dir,{recursive:true});
const sql=new DatabaseSync(path.join(dir,'street.sqlite'));
sql.exec('CREATE TABLE IF NOT EXISTS street (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
sql.prepare('INSERT OR IGNORE INTO street VALUES(1,?)').run(JSON.stringify(Town.fresh()));
const load=()=>JSON.parse(sql.prepare('SELECT body FROM street WHERE id=1').get().body);
// 한 트랜잭션 안에서 중복 번호·테이블 점유를 검사하고 주문과 순번을 함께 저장한다.
function write(cmd){
  sql.exec('BEGIN IMMEDIATE');
  try{
    const db=load(),result=Town.apply(db,cmd);
    if(db.orders.length>1000||db.queue.length>1000)throw new Error('이 시연 장부가 가득 찼어요.');
    sql.prepare('UPDATE street SET body=? WHERE id=1').run(JSON.stringify(db));
    sql.exec('COMMIT');return {db,result};
  }catch(err){sql.exec('ROLLBACK');throw err}
}
const mime={css:'text/css',js:'text/javascript',html:'text/html',woff2:'font/woff2'};
const safe=['index.html','cafe.css','street.css','app.js','scene.js','shops.js','street.js','trace-source.js','trace.js','three.js','qr.js','actors.js'];
function serve(ip,n,guestOnly){
  const origin='http://'+ip+':'+n;
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))};
    const asset=file=>{
      const ext=path.extname(file).slice(1);
      res.writeHead(200,{'Content-Type':mime[ext]});res.end(fs.readFileSync(path.join(__dirname,file)));
    };
    try{
      const url=new URL(req.url,origin);
      if(req.headers.host!==origin.slice(7)||url.origin!==origin)return send(403,{});
      const shop=keys.findIndex(key=>url.pathname==='/q/'+key);
      if(req.method==='GET'){
        if(url.pathname==='/favicon.ico'){res.writeHead(204);return res.end()}
        if(shop>=0){
          res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
          return res.end(fs.readFileSync(path.join(__dirname,'guest.html'),'utf8').replace('SHOP_ID',String(shop)));
        }
        if(['/shops.js','/guest.js','/street.css','/cafe.css'].includes(url.pathname))return asset(url.pathname.slice(1));
        if(url.pathname==='/PretendardVariable.woff2')return asset('../PretendardVariable.woff2');
        if(!guestOnly){
          if(url.pathname==='/'||url.pathname==='/index.html'){
            res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
            return res.end(fs.readFileSync(path.join(__dirname,'index.html'),'utf8').replace('<html lang="ko">','<html lang="ko" data-server>'));
          }
          if(safe.includes(url.pathname.slice(1)))return asset(url.pathname.slice(1));
          if(url.pathname==='/street/v1/state')return send(200,{db:load(),links,now:Date.now()});
        }
        return send(404,{});
      }
      if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403,{});
      let raw='';
      for await(const chunk of req){raw+=chunk;if(raw.length>4096)return send(413,{})}
      const c=JSON.parse(raw);
      if(shop>=0){
        // 손님 경로의 매장·채널은 URL로 고정한다. 해당 주문 번호 외에 다른 장부는 읽을 수 없다.
        const db=c.type==='status'?load():write({shop,type:'order',channel:'qr',id:c.id,items:c.items}).db;
        const o=db.orders.find(r=>r.shop===shop&&r.id===c.id&&r.channel==='qr');
        if(!o)return send(404,{});
        return send(200,{number:o.number,sum:o.sum,stage:Town.status(o,Date.now())});
      }
      if(guestOnly||url.pathname!=='/street/v1/event')return send(403,{});
      const data=write(c);send(200,{...data,links,now:Date.now()});
    }catch(err){send(409,{error:/^[가-힣]/.test(err.message)?err.message:'입력값이나 처리 상태를 확인해 주세요.'})}
  });
  server.listen(n,ip,()=>console.log(guestOnly?'손님 QR 화면 시작':'3D 매장 시작 '+base));
  return server;
}
serve(address,port,false);
if(lan)serve(lan,port+1,true);
