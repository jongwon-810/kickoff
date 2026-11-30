package com.kickoff.global.error;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@WebMvcTest(GlobalExceptionHandlerTest.FailingController.class)
@AutoConfigureMockMvc(addFilters = false) // 보안 필터는 SecurityConfigTest에서 확인한다.
@Import(GlobalExceptionHandlerTest.FailingController.class)
class GlobalExceptionHandlerTest {

    @Autowired
    MockMvcTester mvc;

    @Test
    void 비즈니스_예외() {
        assertError(mvc.get().uri("/test/business").exchange(), HttpStatus.NOT_FOUND, "NOT_FOUND");
    }

    @Test
    void 검증_실패() {
        var result = mvc.post().uri("/test/body")
                .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"\"}").exchange();
        assertError(result, HttpStatus.BAD_REQUEST, "INVALID_INPUT");
    }

    @Test
    void 깨진_JSON() {
        var result = mvc.post().uri("/test/body")
                .contentType(MediaType.APPLICATION_JSON).content("{").exchange();
        assertError(result, HttpStatus.BAD_REQUEST, "INVALID_INPUT");
    }

    @Test
    void 없는_URL() {
        assertError(mvc.get().uri("/api/v1/none").exchange(), HttpStatus.NOT_FOUND, "NOT_FOUND");
    }

    @Test
    void 지원하지_않는_메서드() {
        assertError(mvc.delete().uri("/test/business").exchange(),
                HttpStatus.METHOD_NOT_ALLOWED, "METHOD_NOT_ALLOWED");
    }

    @Test
    void 지원하지_않는_타입() {
        var result = mvc.post().uri("/test/body")
                .contentType(MediaType.TEXT_PLAIN).content("name").exchange();
        assertError(result, HttpStatus.UNSUPPORTED_MEDIA_TYPE, "UNSUPPORTED_MEDIA_TYPE");
    }

    @Test
    void 예상_못한_예외() {
        var result = mvc.get().uri("/test/boom").exchange();
        assertError(result, HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR");
        assertThat(result).bodyText().doesNotContain("leaked");
    }

    @Test
    void 권한_예외는_403() {
        assertError(mvc.get().uri("/test/denied").exchange(), HttpStatus.FORBIDDEN, "FORBIDDEN");
    }

    private void assertError(MvcTestResult result, HttpStatus status, String code) {
        assertThat(result).hasStatus(status)
                .bodyJson().extractingPath("$.code").isEqualTo(code);
        assertThat(result).bodyJson().extractingPath("$.message").asString().isNotBlank();
    }

    @RestController
    static class FailingController {

        @GetMapping("/test/business")
        void business() {
            throw new BusinessException(ErrorCode.NOT_FOUND);
        }

        @PostMapping("/test/body")
        void body(@Valid @RequestBody Body body) {
        }

        @GetMapping("/test/boom")
        void boom() {
            throw new IllegalStateException("db password leaked");
        }

        @GetMapping("/test/denied")
        void denied() {
            throw new AccessDeniedException("내부 사유");
        }

        record Body(@NotBlank String name) {
        }
    }
}
