package flow;

import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.scheduling.annotation.Scheduled;

/** 독립 HTTP 인스턴스 두 대와 논리 슬롯 20개 사이에서 카나리 비율을 조절한다. */
@Service
public class DeployFlow {
    private final JdbcTemplate db;
    private final RestClient client;
    public DeployFlow(JdbcTemplate db){
        this.db=db;
        var factory=new org.springframework.http.client.SimpleClientHttpRequestFactory();
        factory.setReadTimeout(800);factory.setConnectTimeout(800);
        client=RestClient.builder().requestFactory(factory).build();
    }

    /** 외부 주소는 받지 않는다. 후보 장애를 실제 HTTP 503으로 재현한다. */
    protected boolean healthy(String color,boolean fault){
        try{
            String url=color.equals("green")?"http://green:8080":"http://blue:8080";
            return color.equals(client.get().uri(url+(fault?"/fault":"/health")).retrieve().body(String.class));
        }catch(org.springframework.web.client.RestClientException e){return false;}
    }

    /** 동일한 요청 슬롯은 같은 카나리 비율에서 같은 버전으로 향한다. */
    public Map<String,Object> route(int slot){
        if(slot<1||slot>20)throw new IllegalArgumentException();
        var r=db.queryForMap("select * from releases");
        boolean test=slot<=(int)r.get("share");
        String color=r.get(test?"candidate":"live").toString();
        boolean ok=healthy(color,test&&slot<=(int)r.get("faults"));
        return Map.of("slot",slot,"color",color,"ok",ok);
    }

    /** 전환 직전에 후보와 기존 서버를 검사하고 결과와 라우팅을 함께 커밋한다. */
    @Transactional
    public void change(String action){
        var r=db.queryForMap("select * from releases for update");
        String live=(String)r.get("live"),next=(String)r.get("candidate"),prev=(String)r.get("previous");
        int share=(int)r.get("share"),faults=(int)r.get("faults"),failures=0;
        String event=action;
        switch(action){
            case "canary","fault" -> {
                if(share!=0)throw new IllegalStateException("기존 카나리를 먼저 마무리하세요.");
                share=5;faults=action.equals("fault")?3:0;
            }
            case "rollback" -> {
                if(share==0){
                    if(prev.equals(live)||!healthy(prev,false))throw new IllegalStateException("복귀할 버전이 없습니다.");
                    next=live;live=prev;
                }
                share=0;faults=0;
            }
            case "promote","check" -> {
                if(share==0){
                    if(action.equals("check"))return;
                    throw new IllegalStateException("먼저 카나리를 시작하세요.");
                }
                for(int i=1;i<=share;i++)if(!healthy(next,i<=faults))failures++;
                if(failures>0){
                    if(!healthy(live,false))throw new IllegalStateException("기존 서버 상태도 확인이 필요합니다.");
                    event="auto-rollback";share=0;faults=0;
                }else if(action.equals("promote")){
                    prev=live;live=next;next=prev;share=0;faults=0;
                }else return;
            }
            default -> throw new IllegalArgumentException();
        }
        db.update("update releases set live=?,previous=?,candidate=?,share=?,faults=?",live,prev,next,share,faults);
        db.update("insert into audit(event,color,share,failures) values(?,?,?,?)",event,live,share,failures);
    }

    /** 최근 전환 이력과 현재 경로를 병기한다. */
    public Map<String,Object> state(){
        return Map.of("route",db.queryForMap("select * from releases"),"history",db.queryForList("select * from audit order by seq desc limit 10"));
    }
}
