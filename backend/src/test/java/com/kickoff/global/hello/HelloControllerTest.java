package com.kickoff.global.hello;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

@WebMvcTest(HelloController.class)
@AutoConfigureMockMvc(addFilters = false) // 보안 필터는 SecurityConfigTest에서 확인한다.
class HelloControllerTest {

    @Autowired
    MockMvcTester mvc;

    @Test
    void hello를_반환한다() {
        assertThat(mvc.get().uri("/api/v1/hello"))
                .hasStatusOk()
                .bodyJson().extractingPath("$.message").isEqualTo("hello");
    }
}
