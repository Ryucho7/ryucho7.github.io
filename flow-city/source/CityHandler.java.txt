package flow;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.sql.*;
import java.util.*;
import java.util.zip.*;
import org.sqlite.SQLiteConnection;
import org.springframework.jdbc.datasource.*;
import org.springframework.transaction.support.TransactionTemplate;

/** 비공개 Lambda가 한 요청의 장부를 열어 결과와 새 스냅숏을 입구 함수에만 돌려준다. */
public final class CityHandler {
    /** DB 이미지는 공개 호출자가 지정할 수 없다. 요청이 끝나면 메모리 DB를 닫는다. */
    public Map<String,Object> handleRequest(Map<String,String> input) throws Exception {
        try(var connection=(SQLiteConnection)DriverManager.getConnection("jdbc:sqlite::memory:")){
            var raw=connection.getDatabase();
            var source=new SingleConnectionDataSource(connection,true);
            var db=new CityDb(source);
            if(input.containsKey("image")){
                try(var gz=new GZIPInputStream(new ByteArrayInputStream(Base64.getDecoder().decode(input.get("image"))))){
                    raw.deserialize("main",gz.readAllBytes());
                }
            }else{
                if(!"open".equals(input.get("action")))return Map.of("status",400);
                for(var name:List.of("/city.sql","/menu.sql")){
                    try(var in=getClass().getResourceAsStream(name)){
                        raw._exec(new String(in.readAllBytes(),StandardCharsets.UTF_8));
                    }
                }
            }
            var stock=new StockFlow(db);
            var sync=new SyncFlow(db,new TransactionTemplate(new DataSourceTransactionManager(source)),stock::allocate,null,db){
                @Override protected void recordHeartbeat(){
                    db.update("delete from pulse");
                    db.update("insert into pulse values(?)",System.currentTimeMillis());
                }
            };
            // 공개용 슬롯은 서버로 접속하지 않는다. 장애 판정과 복귀 이력은 원본 서비스를 사용한다.
            var deploy=new DeployFlow(db){
                @Override protected boolean healthy(String color,boolean fault){return !fault;}
            };
            Map<String,Object> result;
            try{
                result=apply(input,db,sync,stock,deploy);
            }catch(IllegalArgumentException e){return Map.of("status",400);}
             catch(IllegalStateException e){return Map.of("status",409);}
            var bytes=new ByteArrayOutputStream();
            try(var gz=new GZIPOutputStream(bytes)){gz.write(raw.serialize("main"));}
            return Map.of("image",Base64.getEncoder().encodeToString(bytes.toByteArray()),"reply",result);
        }
    }

    /** 같은 명령은 재반영하지 않는다. 상태를 변경한 경우에만 입구 함수가 저장한다. */
    private Map<String,Object> apply(Map<String,String> input,CityDb db,SyncFlow sync,StockFlow stock,DeployFlow deploy){
        String action=input.get("action"),target=input.getOrDefault("target","");
        var reply=new LinkedHashMap<String,Object>();
        if(action.equals("open"))sync.reconcile();
        else if(!Set.of("state","suggest","probe").contains(action)){
            UUID id=UUID.fromString(input.get("id"));
            // 인기 집계에는 메뉴 번호만 남기고 검색어 원문은 DB에 보존하지 않는다.
            String ref=action.equals("search")?UUID.nameUUIDFromBytes(target.getBytes(StandardCharsets.UTF_8)).toString():target;
            boolean fresh=db.update("insert or ignore into requests values(?,?,?)",id,action,ref)==1;
            if(!fresh&&db.queryForObject("select count(*) from requests where id=? and action=? and target=?",Integer.class,id,action,ref)!=1)
                throw new IllegalStateException();
            if(fresh){
                if(db.queryForObject("select count(*) from requests",Integer.class)>180)throw new IllegalStateException();
                switch(action){
                    case "sell","latte","online","offline","lost" -> sync.local(action,id);
                    case "fleet" -> db.update("update activity set fleet=min(10000,100+case when ver=? then fleet else 0 end),ver=?",
                        sync.pull(1).get("version"),sync.pull(1).get("version"));
                    case "enter","batch" -> {
                        // 한 방문자의 가상 참여자를 묶음으로 반영한다. 이전 행사 요청은 새 행사로 옮기지 않는다.
                        if(!target.equals(db.queryForObject("select campaign from activity",String.class)))throw new IllegalStateException();
                        if(action.equals("enter"))db.update("update activity set my_rank=entries+1,entries=entries+1 where my_rank=0");
                        else db.update("update activity set entries=entries+50");
                    }
                    case "campaign" -> db.update("update activity set campaign=?,entries=0,my_rank=0",id);
                    case "search" -> {}
                    default -> new Operations(db,stock,deploy).run(id,action,target);
                }
                if(action.equals("fault"))deploy.change("check");
                sync.reconcile();
                if(action.equals("search"))search(db,target,true);
            }
        }
        if(action.equals("search")||action.equals("suggest"))reply.put("search",search(db,target,false));
        if(action.equals("probe")){
            var slots=new ArrayList<>();
            for(int n=1;n<=20;n++)slots.add(deploy.route(n));
            reply.put("slots",slots);
        }
        var activity=db.queryForMap("select * from activity");
        int entries=(int)activity.get("entries");
        reply.put("traffic",Map.of("id",activity.get("campaign"),"entries",entries,"issued",Math.min(1000,entries),
            "pending",0,"rank",activity.get("my_rank")));
        reply.put("sync",sync.state());reply.put("deploy",deploy.state());reply.put("stock",stock.state());
        reply.put("heartbeat",db.queryForObject("select count(*) from pulse where tick>=?",Integer.class,System.currentTimeMillis()-5000)>0);
        reply.put("street",Map.of("available",false));
        return reply;
    }

    /** 원본 여덟 품목에서 초성·부분 일치와 한 글자 차이를 비교한다. 검색 원문은 집계하지 않는다. */
    private Map<String,Object> search(CityDb db,String q,boolean submit){
        var hits=db.queryForList("select * from catalog where active=1 order by id").stream().filter(row->{
            String name=row.get("name").toString();
            return name.contains(q)||row.get("initials").toString().contains(q)||oneEdit(name,q);
        }).toList();
        int first=hits.isEmpty()?0:(int)hits.getFirst().get("id");
        if(submit&&first!=0)db.update("insert into popularity values(?,1) on conflict(sku) do update set n=n+1",first);
        var popular=db.queryForList("select name from popularity join catalog on id=sku where active order by n desc,id limit 5",String.class);
        var picks=db.queryForList("select name from catalog where active and id<>? and category=(select category from popularity join catalog on id=sku where active group by category order by sum(n) desc,category limit 1) order by id limit 3",String.class,first);
        return Map.of("results",hits,"popular",popular,"recommended",picks,"pending",0);
    }

    /** 한 글자의 추가, 누락, 치환만 허용한다. */
    static boolean oneEdit(String a,String b){
        if(a.length()<b.length())return oneEdit(b,a);
        if(a.length()-b.length()>1)return false;
        int i=0;
        while(i<b.length()&&a.charAt(i)==b.charAt(i))i++;
        return i==b.length()||a.substring(i+1).equals(b.substring(a.length()==b.length()?i+1:i));
    }
}
