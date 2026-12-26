package com.kickoff.support;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.mysql.MySQLContainer;

/**
 * 테스트용 MySQL·Redis 컨테이너. 접속 정보는 {@link ServiceConnection}이 설정에 연결한다.
 * DB가 필요한 테스트는 {@code @Import(TestcontainersConfig.class)}로 사용한다.
 */
@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfig {

    @Bean
    @ServiceConnection
    MySQLContainer mysqlContainer() {
        // 테스트 DB는 끝나면 버리므로, 커밋마다 디스크에 기록이 끝나기를 기다리지 않게 하고 바이너리 로그도 끈다.
        // 성능 진단(performance_schema)은 쓰지 않으므로 꺼서 컨테이너 메모리를 줄인다.
        // 잠금과 트랜잭션 격리는 그대로라 동시성 테스트의 의미는 바뀌지 않는다.
        return new MySQLContainer("mysql:8.4")
                .withCommand("--innodb-flush-log-at-trx-commit=0", "--skip-log-bin", "--performance-schema=OFF");
    }

    @Bean
    @ServiceConnection(name = "redis")
    GenericContainer<?> redisContainer() {
        return new GenericContainer<>("redis:8-alpine").withExposedPorts(6379);
    }

    /** BCrypt는 일부러 느린 해시라 회원을 많이 만드는 테스트가 오래 걸린다. 테스트에서만 가장 약한 강도(4)를 쓴다. */
    @Bean
    @Primary
    PasswordEncoder testPasswordEncoder() {
        return new BCryptPasswordEncoder(4);
    }
}
