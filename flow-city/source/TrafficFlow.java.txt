package flow;

import java.util.*;
import java.util.concurrent.TimeUnit;
import org.springframework.stereotype.Service;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.scheduling.annotation.Scheduled;

/** 캠페인별 FIFO 대기열과 쿠폰 번호를 Redis에서 한 번에 결정한다. */
@Service
public class TrafficFlow {
    private final StringRedisTemplate redis;
    private final KafkaTemplate<String,String> kafka;
    private final JdbcTemplate db;
    private static final DefaultRedisScript<Long> ENTER=new DefaultRedisScript<>("""
        if redis.call('GET',KEYS[4])~=ARGV[2] then return -3 end
        local prior=redis.call('HGET',KEYS[1],ARGV[1])
        if prior then return tonumber(prior) end
        local rate=redis.call('INCR',KEYS[3])
        if rate==1 then redis.call('EXPIRE',KEYS[3],1) end
        if rate>3000 then return -1 end
        local n=redis.call('HLEN',KEYS[1])+1
        if n>100000 then return -2 end
        redis.call('HSET',KEYS[1],ARGV[1],n)
        if n<=1000 then redis.call('RPUSH',KEYS[2],ARGV[1]..':'..n) end
        return n
        """,Long.class);

    public TrafficFlow(StringRedisTemplate redis,KafkaTemplate<String,String> kafka,JdbcTemplate db){
        this.redis=redis;this.kafka=kafka;this.db=db;
    }

    /** 캠페인 재사용으로 새로고침이나 응답 유실이 수량을 초기화하지 않게 한다. */
    public UUID campaign(){
        String id=redis.opsForValue().get("campaign");
        if(id==null){
            redis.opsForValue().setIfAbsent("campaign",UUID.randomUUID().toString());
            id=redis.opsForValue().get("campaign");
        }
        return UUID.fromString(id);
    }

    /** 새 실험은 새 공간에서 시작한다. 기존 대기열을 비우지 않는다. */
    public void next(UUID id){
        UUID previous=campaign();
        int issued=db.queryForObject("select count(*) from coupons where campaign=?",Integer.class,previous);
        var replace=new DefaultRedisScript<Long>("""
            if redis.call('SISMEMBER',KEYS[3],ARGV[2])==1 then return 0 end
            if redis.call('GET',KEYS[1])~=ARGV[1] or math.min(1000,redis.call('HLEN',KEYS[2]))~=tonumber(ARGV[3]) then return -1 end
            redis.call('SADD',KEYS[3],ARGV[2])
            redis.call('SET',KEYS[1],ARGV[2])
            return 1
            """,Long.class);
        if(redis.execute(replace,List.of("campaign","buyers:"+previous,"campaign-history"),previous.toString(),id.toString(),Integer.toString(issued))<0)
            throw new IllegalStateException("발급 대기 중이거나 캠페인이 변경됐습니다.");
    }

    /** 발급은 소비자 트랜잭션 커밋 후에만 확정한다. */
    public Map<String,Object> enter(UUID campaign,UUID buyer){
        long rank=redis.execute(ENTER,List.of("buyers:"+campaign,"waiting","rate:"+campaign,"campaign"),campaign+"|"+buyer,campaign.toString());
        if(rank==-3)throw new IllegalStateException("캠페인이 바뀌었습니다.");
        return Map.of("rank",rank,"status",rank<0?"제한":rank>1000?"마감":"접수");
    }

    /** 브로커 확인 뒤 삭제한다. 중간 장애로 재발행해도 DB의 두 유일 제약이 보호한다. */
    @Scheduled(fixedDelay=150)
    public void publish() throws Exception{
        var rows=redis.opsForList().range("waiting",0,99);
        if(rows.isEmpty())return;
        kafka.send("coupon-requests",String.join(",",rows)).get(6,TimeUnit.SECONDS);
        redis.opsForList().trim("waiting",rows.size(),-1);
    }

    /** 커밋되지 않은 항목은 대기 상태로 남겨 재대조할 수 있다. */
    @KafkaListener(topics="coupon-requests",groupId="franchise-coupons")
    public void issue(String payload){
        List<Object[]> args=new ArrayList<>();
        for(String entry:payload.split(",")){
            var parts=entry.split("[|:]");
            args.add(new Object[]{UUID.fromString(parts[0]),UUID.fromString(parts[1]),Integer.valueOf(parts[2])});
        }
        db.batchUpdate("insert into coupons values(?,?,?) on conflict do nothing",args);
    }

    public Map<String,Object> state(){
        UUID id=campaign();
        long entries=redis.opsForHash().size("buyers:"+id);
        int issued=db.queryForObject("select count(*) from coupons where campaign=?",Integer.class,id);
        return Map.of("id",id,"entries",entries,"issued",issued,"pending",Math.max(0,Math.min(1000,entries)-issued));
    }
}
