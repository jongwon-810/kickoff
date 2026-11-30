package com.kickoff.member;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.member.dto.SignupRequest;
import com.kickoff.member.repository.MemberRepository;
import com.kickoff.member.service.MemberService;
import com.kickoff.support.TestcontainersConfig;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
class RefreshTokenTest {

    private static final String COOKIE = "refresh_token";

    @Autowired
    MockMvcTester mvc;

    @Autowired
    MemberRepository members;

    @Autowired
    MemberService memberService;

    @Autowired
    StringRedisTemplate redis;

    long memberId;

    @BeforeEach
    void 회원을_준비한다() {
        members.deleteAll();
        memberId = memberService.signup(
                new SignupRequest("kim@example.com", "password123", "김팀장", null)).getId();
    }

    @Test
    void 로그인_쿠키_속성() {
        var header = login().getResponse().getHeader(HttpHeaders.SET_COOKIE);

        assertThat(header).startsWith(COOKIE + "=")
                .contains("HttpOnly", "Secure", "SameSite=Lax", "Path=/api/v1/auth", "Max-Age=1209600");
    }

    @Test
    void Redis에는_원문_토큰이_없다() throws NoSuchAlgorithmException {
        var token = refreshToken(login());
        var hash = HexFormat.of().formatHex(
                MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));

        assertThat(redis.hasKey("refresh:" + token)).isFalse();
        assertThat(redis.opsForValue().get("refresh:" + hash)).isEqualTo(String.valueOf(memberId));
        assertThat(redis.getExpire("refresh:" + hash, TimeUnit.DAYS)).isGreaterThanOrEqualTo(13);
    }

    @Test
    void 재발급하면_토큰이_바뀐다() {
        var first = refreshToken(login());

        var result = reissue(first);

        assertThat(result).hasStatusOk()
                .bodyJson().extractingPath("$.accessToken").asString().isNotBlank();
        var second = refreshToken(result);
        assertThat(second).isNotEqualTo(first);
        assertRejected(reissue(first));
        assertThat(reissue(second)).hasStatusOk();
    }

    @Test
    void 쿠키가_없으면_401() {
        assertRejected(mvc.post().uri("/api/v1/auth/reissue").exchange());
    }

    @Test
    void 알_수_없는_토큰은_401() {
        assertRejected(reissue("unknown-token"));
    }

    @Test
    void 만료된_Access_헤더가_있어도_재발급한다() {
        var token = refreshToken(login());

        var result = mvc.post().uri("/api/v1/auth/reissue")
                .header(HttpHeaders.AUTHORIZATION, "Bearer expired.or.broken")
                .cookie(new Cookie(COOKIE, token))
                .exchange();

        assertThat(result).hasStatusOk();
    }

    @Test
    void 로그아웃하면_재발급할_수_없다() {
        var token = refreshToken(login());

        var result = logout(token);

        assertThat(result).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(result.getResponse().getHeader(HttpHeaders.SET_COOKIE))
                .startsWith(COOKIE + "=;").contains("Max-Age=0", "Path=/api/v1/auth");
        assertRejected(reissue(token));
    }

    @Test
    void 쿠키_없이_로그아웃해도_204() {
        assertThat(mvc.post().uri("/api/v1/auth/logout").exchange()).hasStatus(HttpStatus.NO_CONTENT);
    }

    @Test
    void 한_기기의_로그아웃은_다른_기기에_영향이_없다() {
        var phone = refreshToken(login());
        var laptop = refreshToken(login());

        logout(phone);

        assertThat(reissue(laptop)).hasStatusOk();
    }

    @Test
    void 동시에_재발급하면_한_번만_성공한다() throws Exception {
        int threads = 8;
        var token = refreshToken(login());
        var ready = new CountDownLatch(threads);
        var start = new CountDownLatch(1);
        List<Future<MvcTestResult>> futures = new ArrayList<>();

        try (ExecutorService executor = Executors.newFixedThreadPool(threads)) {
            for (int i = 0; i < threads; i++) {
                futures.add(executor.submit(() -> {
                    ready.countDown();
                    start.await();
                    return reissue(token);
                }));
            }
            ready.await();
            start.countDown();
        }

        List<MvcTestResult> failures = new ArrayList<>();
        for (Future<MvcTestResult> future : futures) {
            var result = future.get();
            if (result.getResponse().getStatus() != 200) {
                failures.add(result);
            }
        }
        assertThat(failures).hasSize(threads - 1).allSatisfy(this::assertRejected);
    }

    /** 실패한 재발급은 쿠키를 건드리지 않는다. 지우면 먼저 성공한 요청의 새 쿠키가 사라질 수 있다. */
    private void assertRejected(MvcTestResult result) {
        assertThat(result).hasStatus(HttpStatus.UNAUTHORIZED)
                .bodyJson().extractingPath("$.code").isEqualTo("INVALID_REFRESH_TOKEN");
        assertThat(result.getResponse().getHeader(HttpHeaders.SET_COOKIE)).isNull();
    }

    private MvcTestResult login() {
        return mvc.post().uri("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"kim@example.com\",\"password\":\"password123\"}")
                .exchange();
    }

    private MvcTestResult reissue(String token) {
        return mvc.post().uri("/api/v1/auth/reissue").cookie(new Cookie(COOKIE, token)).exchange();
    }

    private MvcTestResult logout(String token) {
        return mvc.post().uri("/api/v1/auth/logout").cookie(new Cookie(COOKIE, token)).exchange();
    }

    private String refreshToken(MvcTestResult result) {
        var cookie = result.getResponse().getCookie(COOKIE);
        assertThat(cookie).isNotNull();
        return cookie.getValue();
    }
}
