package com.kickoff;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.support.TestcontainersConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
class KickoffApplicationTest {

    @Autowired
    MockMvcTester mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    StringRedisTemplate redis;

    @Test
    void MySQL_8에_연결한다() {
        assertThat(jdbc.queryForObject("select version()", String.class)).startsWith("8.4");
    }

    @Test
    void Redis에_읽고_쓴다() {
        redis.opsForValue().set("ping", "pong");
        assertThat(redis.opsForValue().get("ping")).isEqualTo("pong");
    }

    @Test
    void API_문서에_hello가_있다() {
        assertThat(mvc.get().uri("/v3/api-docs"))
                .hasStatusOk()
                .bodyText().contains("/api/v1/hello");
    }
}
