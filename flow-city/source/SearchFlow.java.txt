package flow;

import com.fasterxml.jackson.databind.*;
import org.springframework.stereotype.Service;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.data.redis.core.StringRedisTemplate;
import java.util.*;
import java.util.concurrent.TimeUnit;

/** PostgreSQL의 상품 변경을 Kafka를 통해 Elasticsearch에 투영한다. */
@Service
public class SearchFlow {
    private final JdbcTemplate db;
    private final KafkaTemplate<String,String> kafka;
    private final StringRedisTemplate redis;
    private final RestClient es;
    private boolean ready;
    public SearchFlow(JdbcTemplate db,KafkaTemplate<String,String> kafka,StringRedisTemplate redis,RestClient.Builder builder){
        this.db=db;this.kafka=kafka;this.redis=redis;
        var factory=new org.springframework.http.client.SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(1500);factory.setReadTimeout(4000);
        es=builder.requestFactory(factory).baseUrl("http://search:9200").build();
    }

    /** 색인이 없으면 원본으로부터 다시 만든다. */
    private synchronized void ensure(){
        if(ready)return;
        try{es.get().uri("/menu").retrieve().toBodilessEntity();}
        catch(HttpClientErrorException.NotFound e){
            es.put().uri("/menu").body(Map.of("settings",Map.of("number_of_replicas",0),
                "mappings",Map.of("properties",Map.of("name",Map.of("type","keyword"),"initials",Map.of("type","keyword")))))
                .retrieve().toBodilessEntity();
            db.update("insert into changes(sku) select id from catalog where not exists (select 1 from changes c where not c.applied and c.sku=catalog.id)");
        }
        ready=true;
    }

    /** 소비 완료 전까지는 주기적으로 재발행한다. */
    @Scheduled(fixedDelay=1500)
    public void publish() throws Exception{
        ensure();
        for(var row:db.queryForList("select id,sku from changes where not applied order by id limit 32")){
            kafka.send("menu-changes",row.get("sku").toString(),row.get("id").toString()).get(5,TimeUnit.SECONDS);
            db.update("update changes set published=true where id=?",row.get("id"));
        }
    }

    /** 단일 소비자가 오래된 메시지에서도 최신 원본을 읽는다. 문서 ID는 상품별로 고정한다. */
    @KafkaListener(topics="menu-changes",groupId="franchise-menu")
    public void index(String key){
        ensure();
        long event=Long.parseLong(key);
        var rows=db.queryForList("select m.* from catalog m join changes c on m.id=c.sku where c.id=? and not applied",event);
        if(rows.isEmpty())return;
        var item=rows.getFirst();
        es.put().uri("/menu/_doc/{id}?refresh=true&version={rev}&version_type=external_gte",item.get("id"),item.get("rev")).body(item).retrieve().toBodilessEntity();
        db.update("update changes set applied=true where id=?",event);
    }

    /** 초성, 일부 일치 및 편집 거리 1을 사용하고 서버에서 다시 판매 여부와 가격을 대조한다. */
    public Map<String,Object> search(String q,UUID user,boolean submit){
        if(!q.matches("[가-힣ㄱ-ㅎa-zA-Z0-9 ]{1,30}")||q.isBlank())throw new IllegalArgumentException();
        ensure();
        var query=Map.of("bool",Map.of("filter",Map.of("term",Map.of("active",true)),"minimum_should_match",1,
            "should",List.of(Map.of("wildcard",Map.of("name","*"+q+"*")),
            Map.of("wildcard",Map.of("initials","*"+q+"*")),Map.of("fuzzy",Map.of("name",Map.of("value",q,"fuzziness",1))))));
        var response=es.post().uri("/menu/_search").body(Map.of("query",query)).retrieve().body(JsonNode.class);
        List<Map<String,Object>> found=new ArrayList<>();
        for(var hit:response.at("/hits/hits")){
            var row=hit.get("_source");
            found.addAll(db.queryForList("select * from catalog where active and id=? and rev=?",row.get("id").asInt(),row.get("rev").asLong()));
        }
        var scores=redis.opsForZSet();
        String prefs="taste:"+user;
        if(submit){
            scores.incrementScore("popular",q,1);
            if(!found.isEmpty())scores.incrementScore(prefs,found.getFirst().get("category").toString(),1);
            redis.expire(prefs,7,TimeUnit.DAYS);
        }
        var best=scores.reverseRange(prefs,0,0);
        var recommended=best.isEmpty()?List.of():db.queryForList("select name from catalog where active and category=? and id<>? order by id limit 3",
            best.iterator().next(),found.isEmpty()?0:found.getFirst().get("id"));
        return Map.of("results",found,"popular",scores.reverseRange("popular",0,4),"recommended",recommended,
            "pending",db.queryForObject("select count(*) from changes where not applied",Integer.class));
    }
}
