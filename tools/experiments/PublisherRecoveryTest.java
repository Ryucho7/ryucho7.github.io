package io.github.ryucho7.orderflow.adapter.scheduling;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.kafka.KafkaContainer;
import java.net.InetAddress;
import java.net.ServerSocket;
import static org.junit.jupiter.api.Assertions.*;

/** 실제 OrderFlow 발행기가 응답 없는 주소와 일회용 Kafka에서 같은 미발행 행을 다루는지 확인한다. */
class PublisherRecoveryTest {
    /** 결제 요청을 만들지 않고 발행기 전용 테이블에 모의 승인 한 건을 넣는다. */
    @Test void pendingThenPublished() throws Exception {
        try (var pg=new PostgreSQLContainer<>("postgres:17-alpine");
             var kafka=new KafkaContainer("apache/kafka:3.9.1");
             var silent=new ServerSocket(0,1,InetAddress.getByName("127.0.0.1"))) {
            pg.start();
            var db=JdbcClient.create(new DriverManagerDataSource(pg.getJdbcUrl(),pg.getUsername(),pg.getPassword()));
            db.sql("""
                create table approval_events(order_id uuid primary key, tenant_id text, amount bigint,
                    paid_at timestamptz, attempts int default 0, retry_at timestamptz default now(), published_at timestamptz)
                """).update();
            db.sql("insert into approval_events(order_id,tenant_id,amount,paid_at) values(gen_random_uuid(),'east',3000,now())").update();
            var json=new ObjectMapper().findAndRegisterModules();
            var blocked=new ApprovalPublisher(db,json,"127.0.0.1:"+silent.getLocalPort());
            try {
                blocked.publish();
                assertEquals(1,count(db,"attempts=1 and published_at is null and retry_at>now()"));
                blocked.publish();
                assertEquals(1,count(db,"attempts=1 and published_at is null"));
            } finally { blocked.close(); }
            kafka.start();
            // 리스 만료까지 실제 20초를 기다리는 대신 대기 행의 시각만 당긴다.
            db.sql("update approval_events set retry_at=now()").update();
            var recovered=new ApprovalPublisher(db,json,kafka.getBootstrapServers());
            try {
                recovered.publish();
                recovered.publish();
                assertEquals(1,count(db,"attempts=2 and published_at is not null and amount=3000"));
            } finally { recovered.close(); }
        }
    }

    /** 단일 행에 대한 예상 상태와 시도 번호를 함께 대조한다. 조건은 테스트 상수만 사용한다. */
    private int count(JdbcClient db,String predicate) {
        return db.sql("select count(*) from approval_events where "+predicate).query(Integer.class).single();
    }
}
