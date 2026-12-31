package flow;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;

/** 선입 유효기간 순으로 부산점의 레시피 재고를 배정한다. */
@Service
public class StockFlow {
    private final JdbcTemplate db;
    public StockFlow(JdbcTemplate db){this.db=db;}

    /** 공통 잠금 순서로 POS 동기화와 QR 예약 사이의 이중 배정을 막는다. */
    @Transactional
    public boolean allocate(UUID id, boolean latte, String channel){
        lock();
        if (available("원두")<18 || latte && available("우유")<180) return false;
        db.update("insert into holds values(?,?,?,now())",id,channel.equals("POS")?"판매":"예약",channel);
        take(id,"원두",18);
        if(latte) take(id,"우유",180);
        reorder();
        return true;
    }

    private void lock(){db.queryForList("select pg_advisory_xact_lock(8271)");}

    private int available(String item){
        return db.queryForObject("select coalesce(sum(qty),0) from lots where station='부산' and ingredient=? and expires>=current_date",Integer.class,item);
    }

    /** 예약한 원래 로트를 기억해 취소할 때 유통기한이 연장되지 않게 한다. */
    private void take(UUID id,String item,int amount){
        for(var row:db.queryForList("select id,qty from lots where station='부산' and ingredient=? and expires>=current_date and qty>0 order by expires,id for update",item)){
            int used=Math.min(amount,(int)row.get("qty"));
            db.update("update lots set qty=qty-? where id=?",used,row.get("id"));
            db.update("insert into portions values(?,?,?)",id,row.get("id"),used);
            amount-=used;
            if(amount==0)return;
        }
        throw new IllegalStateException("재고 부족");
    }

    /** 공급 요청은 품목별 한 건만 열어 둔다. */
    private void reorder(){
        for(String key:List.of("원두","우유")){
            int unit=key.equals("원두")?18:180;
            if(available(key)<unit*5) db.update("insert into restock values(?,?) on conflict do nothing",key,unit*20);
            else db.update("delete from restock where ingredient=?",key);
        }
    }

    /** 이동과 입고, 예약 취소를 각각 한 트랜잭션에서 처리한다. */
    @Transactional
    public void change(String action, UUID id, String target){
        lock();
        switch(action){
            case "reserve","kiosk" -> {
                if(!allocate(id,true,action.equals("reserve")?"QR":"키오스크")) throw new IllegalStateException("라떼 재료 부족");
            }
            case "cancel","finish" -> {
                UUID ref=UUID.fromString(target);
                boolean cancel=action.equals("cancel");
                if(!cancel && db.queryForObject("select count(*) from portions p join lots l on l.id=p.lot where hold_id=? and expires<current_date",Integer.class,ref)>0)
                    throw new IllegalStateException("예약 재료의 기한이 지났습니다. 취소 후 다시 예약하세요.");
                if(db.update("update holds set state=? where id=? and state='예약'",cancel?"취소":"판매",ref)!=1)
                    throw new IllegalStateException("이미 처리된 예약입니다.");
                if(cancel) db.update("update lots l set qty=l.qty+p.qty from portions p where p.lot=l.id and hold_id=?",ref);
            }
            case "transfer" -> {
                var rows=db.queryForList("update lots set qty=qty-900 where station='강남' and qty>=900 and ingredient='우유' and expires>=current_date returning expires");
                if(rows.size()!=1)throw new IllegalStateException("이동 가능한 우유가 부족합니다.");
                db.update("insert into lots(station,ingredient,qty,expires) values('부산','우유',900,?)",rows.getFirst().get("expires"));
            }
            case "discard" -> db.update("update lots set qty=0 where expires<current_date");
            case "receive" -> {
                if(db.update("insert into lots(station,ingredient,qty,expires) select '부산',ingredient,qty,current_date+7 from restock")==0)
                    throw new IllegalStateException("입고 예정 없음");
                db.update("delete from restock");
            }
            default -> throw new IllegalArgumentException();
        }
        reorder();
    }

    /** 가용량과 폐기 대기량을 구분한다. */
    @Transactional(readOnly=true,isolation=org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public Map<String,Object> state(){
        return Map.of("beans",available("원두"),"milk",available("우유"),
            "lots",db.queryForList("select *,expires<current_date as expired from lots where qty>0 order by expires,id"),
            "holds",db.queryForList("select * from holds where state='예약' order by at desc"),
            "orders",db.queryForList("select * from restock"));
    }
}
