package flow;

import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.scheduling.annotation.Scheduled;

/** 중앙 명령과 결과를 같은 트랜잭션으로 보호한다. */
@Service
public class Operations {
    final JdbcTemplate db;
    final StockFlow stock;
    final DeployFlow deploy;
    public Operations(JdbcTemplate db,StockFlow stock,DeployFlow deploy){
        this.db=db;this.stock=stock;this.deploy=deploy;
    }

    /** 동일 요청은 다시 실행하지 않고 내용이 달라졌으면 거절한다. */
    @Transactional
    public boolean run(UUID id,String action,String target){
        if(db.update("insert into command_log(id,action,target) values(?,?,?) on conflict do nothing",id,action,target)==0){
            if(db.queryForObject("select count(*) from command_log where id=? and action=? and target=?",Integer.class,id,action,target)==0)
                throw new IllegalStateException("요청 키 충돌");
            return false;
        }
        switch(action){
            case "price" -> db.update("update catalog set price=case price when 4000 then 4500 else 4000 end where id=1");
            case "stop" -> db.update("update catalog set active=not active where id=2");
            case "canary","rollback","promote","fault" -> deploy.change(action);
            default -> stock.change(action,id,target);
        }
        return true;
    }

    /** 후보군을 감시한다. 검사 실패 시 기존 버전의 정상 응답을 확인한 뒤에만 원복한다. */
    @Scheduled(fixedDelay=4000)
    public void check(){deploy.change("check");}
}
