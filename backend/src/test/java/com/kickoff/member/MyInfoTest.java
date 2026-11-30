package com.kickoff.member;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.global.security.TokenService;
import com.kickoff.member.dto.SignupRequest;
import com.kickoff.member.repository.MemberRepository;
import com.kickoff.member.service.MemberService;
import com.kickoff.support.TestcontainersConfig;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
class MyInfoTest {

    @Autowired
    MockMvcTester mvc;

    @Autowired
    MemberRepository members;

    @Autowired
    MemberService memberService;

    @Autowired
    TokenService tokenService;

    long memberId;
    String token;

    @BeforeEach
    void 로그인한_회원을_준비한다() {
        members.deleteAll();
        memberId = memberService.signup(
                new SignupRequest("kim@example.com", "password123", "김팀장", "01012345678")).getId();
        token = tokenService.issueAccessToken(memberId).accessToken();
    }

    @Test
    void 내_정보를_본다() {
        var result = mvc.get().uri("/api/v1/members/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token).exchange();

        assertThat(result).hasStatusOk()
                .bodyJson().extractingPath("$.phone").isEqualTo("01012345678");
        assertThat(result).bodyText().doesNotContain("password");
    }

    @Test
    void 닉네임만_바꾸면_전화번호는_유지() {
        assertThat(patch("{\"nickname\":\" 새이름 \"}")).hasStatusOk()
                .bodyJson().extractingPath("$.nickname").isEqualTo("새이름");

        var saved = members.findById(memberId).orElseThrow();
        assertThat(saved.getNickname()).isEqualTo("새이름");
        assertThat(saved.getPhone()).isEqualTo("01012345678");
    }

    @Test
    void 전화번호를_바꾼다() {
        assertThat(patch("{\"phone\":\"010-9999-8888\"}")).hasStatusOk();

        var saved = members.findById(memberId).orElseThrow();
        assertThat(saved.getPhone()).isEqualTo("01099998888");
        assertThat(saved.getNickname()).isEqualTo("김팀장");
    }

    @Test
    void 전화번호를_빈_값으로_보내면_삭제() {
        assertThat(patch("{\"phone\":\"\"}")).hasStatusOk();

        assertThat(members.findById(memberId).orElseThrow().getPhone()).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"nickname\":\"\"}",
            "{\"nickname\":\"김\"}",
            "{\"phone\":\"021234567\"}",
            "{\"phone\":\"-\"}"
    })
    void 잘못된_수정은_400이고_바뀌지_않는다(String body) {
        assertThat(patch(body)).hasStatus(HttpStatus.BAD_REQUEST);

        var saved = members.findById(memberId).orElseThrow();
        assertThat(saved.getNickname()).isEqualTo("김팀장");
        assertThat(saved.getPhone()).isEqualTo("01012345678");
    }

    @Test
    void 토큰의_회원이_없으면_401() {
        members.deleteAll();

        var result = mvc.get().uri("/api/v1/members/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token).exchange();

        assertThat(result).hasStatus(HttpStatus.UNAUTHORIZED)
                .bodyJson().extractingPath("$.code").isEqualTo("UNAUTHORIZED");
    }

    private MvcTestResult patch(String body) {
        return mvc.patch().uri("/api/v1/members/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(body)
                .exchange();
    }
}
