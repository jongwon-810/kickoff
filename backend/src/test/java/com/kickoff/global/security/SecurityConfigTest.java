package com.kickoff.global.security;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.support.TestcontainersConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
class SecurityConfigTest {

    @Autowired
    MockMvcTester mvc;

    @Test
    void hello는_토큰_없이_호출한다() {
        assertThat(mvc.get().uri("/api/v1/hello")).hasStatusOk();
    }

    @Test
    void 보호된_API는_401_공통_형식() {
        assertError(mvc.get().uri("/api/v1/members/me").exchange(), HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
    }

    @Test
    void 깨진_토큰은_401_공통_형식() {
        var result = mvc.get().uri("/api/v1/members/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer abc").exchange();

        assertError(result, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
    }

    @Test
    void 등록하지_않은_주소도_인증이_필요하다() {
        assertError(mvc.get().uri("/api/v1/none").exchange(), HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
    }

    @Test
    void error_경로도_공통_형식() {
        var result = mvc.get().uri("/error")
                .requestAttr("jakarta.servlet.error.status_code", 500).exchange();

        assertError(result, HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR");
    }

    private void assertError(MvcTestResult result, HttpStatus status, String code) {
        assertThat(result).hasStatus(status)
                .bodyJson().extractingPath("$.code").isEqualTo(code);
        assertThat(result).bodyJson().extractingPath("$.message").asString().isNotBlank();
    }
}
