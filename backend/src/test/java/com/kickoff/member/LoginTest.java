package com.kickoff.member;

import static org.assertj.core.api.Assertions.assertThat;

import com.jayway.jsonpath.JsonPath;
import com.kickoff.global.security.JwtConfig;
import com.kickoff.member.dto.SignupRequest;
import com.kickoff.member.repository.MemberRepository;
import com.kickoff.member.service.MemberService;
import com.kickoff.support.TestcontainersConfig;
import java.io.UnsupportedEncodingException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
class LoginTest {

    @Autowired
    MockMvcTester mvc;

    @Autowired
    MemberRepository members;

    @Autowired
    MemberService memberService;

    @Autowired
    JwtEncoder jwtEncoder;

    long memberId;

    @BeforeEach
    void 회원을_준비한다() {
        members.deleteAll();
        memberId = memberService.signup(
                new SignupRequest("kim@example.com", "password123", "김팀장", null)).getId();
    }

    @Test
    void 로그인하면_토큰을_받는다() throws UnsupportedEncodingException {
        var result = login("kim@example.com", "password123");

        assertThat(result).hasStatusOk()
                .bodyJson().extractingPath("$.expiresIn").isEqualTo(1800);
        String token = JsonPath.read(result.getResponse().getContentAsString(), "$.accessToken");
        assertThat(me(token)).hasStatusOk()
                .bodyJson().extractingPath("$.email").isEqualTo("kim@example.com");
    }

    @Test
    void 이메일은_대소문자를_가리지_않는다() {
        assertThat(login(" KIM@Example.com ", "password123")).hasStatusOk();
    }

    @Test
    void 없는_이메일과_틀린_비밀번호는_같은_응답() throws UnsupportedEncodingException {
        var unknown = login("nobody@example.com", "password123");
        var wrong = login("kim@example.com", "wrong-password");

        assertThat(unknown).hasStatus(HttpStatus.UNAUTHORIZED)
                .bodyJson().extractingPath("$.code").isEqualTo("LOGIN_FAILED");
        assertThat(wrong).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(wrong.getResponse().getContentAsString())
                .isEqualTo(unknown.getResponse().getContentAsString());
    }

    @Test
    void 너무_긴_비밀번호도_LOGIN_FAILED() {
        assertThat(login("kim@example.com", "가".repeat(25))).hasStatus(HttpStatus.UNAUTHORIZED)
                .bodyJson().extractingPath("$.code").isEqualTo("LOGIN_FAILED");
    }

    @Test
    void 값이_없으면_400() {
        var result = mvc.post().uri("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON).content("{}").exchange();

        assertThat(result).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void 깨진_토큰_헤더가_있어도_로그인한다() {
        var result = mvc.post().uri("/api/v1/auth/login")
                .header(HttpHeaders.AUTHORIZATION, "Bearer abc")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"kim@example.com\",\"password\":\"password123\"}")
                .exchange();

        assertThat(result).hasStatusOk();
    }

    @Test
    void 만료된_토큰은_401() {
        // 검증기에 60초 허용 오차가 있어 5분 전에 만료된 토큰을 쓴다.
        var token = token(jwtEncoder, Instant.now().minus(5, ChronoUnit.MINUTES));

        assertThat(me(token)).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void 다른_키로_서명한_토큰은_401() {
        var otherEncoder = NimbusJwtEncoder.withSecretKey(JwtConfig.signingKey(null)).build();
        var token = token(otherEncoder, Instant.now().plus(5, ChronoUnit.MINUTES));

        assertThat(me(token)).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    private String token(JwtEncoder encoder, Instant expiresAt) {
        var claims = JwtClaimsSet.builder()
                .subject(String.valueOf(memberId))
                .issuedAt(expiresAt.minus(30, ChronoUnit.MINUTES))
                .expiresAt(expiresAt)
                .build();
        var header = JwsHeader.with(MacAlgorithm.HS256).build();
        return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }

    private MvcTestResult login(String email, String password) {
        return mvc.post().uri("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"%s\",\"password\":\"%s\"}".formatted(email, password))
                .exchange();
    }

    private MvcTestResult me(String token) {
        return mvc.get().uri("/api/v1/members/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token).exchange();
    }
}
