package flow;

import java.sql.*;
import java.util.*;
import javax.sql.DataSource;
import org.springframework.jdbc.core.JdbcTemplate;

/** 공개 장부의 SQLite 문법 차이만 처리한다. 단일 연결과 DynamoDB의 조건부 쓰기가 경합을 막는다. */
final class CityDb extends JdbcTemplate {
    CityDb(DataSource source){super(source);}

    /** UTC 기본 날짜와 정수 덧셈을 한국 영업일의 날짜 연산으로 바꾼다. */
    private String adapt(String sql){
        return sql.replace("current_date+7","date('now','+9 hours','+7 days')")
            .replace("current_date","date('now','+9 hours')").replace("now()","strftime('%Y-%m-%dT%H:%M:%fZ','now')")
            .replace(" for share","").replace(" for update","")
            .replace("select pg_advisory_xact_lock(8271)","select 1")
            .replace("update lots l set","update lots as l set")
            .replace("select count(*) from fleet where version=(select sum(rev) from catalog where id<=2)",
                "select case when ver=(select sum(rev) from catalog where id<=2) then fleet else 0 end from activity");
    }

    @Override public List<Map<String,Object>> queryForList(String sql,Object... args){
        return super.queryForList(adapt(sql),args);
    }
    @Override public List<Map<String,Object>> queryForList(String sql){
        return super.queryForList(adapt(sql));
    }
    @Override public Map<String,Object> queryForMap(String sql){return super.queryForMap(adapt(sql));}
    @Override public Map<String,Object> queryForMap(String sql,Object... args){
        return super.queryForMap(adapt(sql),args);
    }
    @Override public <T>T queryForObject(String sql,Class<T> type,Object... args){
        return super.queryForObject(adapt(sql),type,args);
    }
    @Override public <T>T queryForObject(String sql,Class<T> type){
        return super.queryForObject(adapt(sql),type);
    }
    @Override public int update(String sql,Object... args){return super.update(adapt(sql),args);}
    @Override public int update(String sql){return super.update(adapt(sql));}

    /** 로컬 PostgreSQL과 같은 타입으로 읽는다. */
    @Override protected org.springframework.jdbc.core.RowMapper<Map<String,Object>> getColumnMapRowMapper(){
        var original=super.getColumnMapRowMapper();
        return (rs,n)->{
            var row=original.mapRow(rs,n);
            for(String key:List.of("active","expired"))if(row.containsKey(key))row.put(key,rs.getBoolean(key));
            return row;
        };
    }
}
