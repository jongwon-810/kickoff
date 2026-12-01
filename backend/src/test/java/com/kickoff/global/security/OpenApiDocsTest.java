package com.kickoff.global.security;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.support.TestcontainersConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
class OpenApiDocsTest {

    @Autowired
    MockMvcTester mvc;

    @Test
    void Swagger에서_Access_토큰을_넣을_수_있다() {
        var result = mvc.get().uri("/v3/api-docs").exchange();

        assertThat(result).hasStatusOk()
                .bodyJson().extractingPath("$.components.securitySchemes.bearer.scheme").isEqualTo("bearer");
        // 모든 API에 적용해야 Authorize에 넣은 토큰이 호출에 실린다.
        assertThat(result).bodyJson().hasPath("$.security[0].bearer");
    }
}
