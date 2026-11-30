package com.kickoff.member;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.member.dto.SignupRequest;
import com.kickoff.member.repository.MemberRepository;
import com.kickoff.member.service.MemberService;
import com.kickoff.support.TestcontainersConfig;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
class SignupTest {

    @Autowired
    MockMvcTester mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    MemberRepository members;

    @Autowired
    MemberService memberService;

    @Autowired
    PasswordEncoder passwordEncoder;

    @BeforeEach
    void 회원을_비운다() {
        members.deleteAll();
    }

    @Test
    void 가입하면_201과_회원_정보() {
        var result = signup(" Kim@Example.com ", "password123", "김팀장", "010-1234-5678");

        assertThat(result).hasStatus(HttpStatus.CREATED);
        assertThat(result).bodyJson().extractingPath("$.email").isEqualTo("kim@example.com");
        assertThat(result).bodyJson().extractingPath("$.nickname").isEqualTo("김팀장");
        assertThat(result).bodyJson().extractingPath("$.phone").isEqualTo("01012345678");
        assertThat(result).bodyText().doesNotContain("password");
    }

    @Test
    void 비밀번호는_해시로_저장한다() {
        signup("kim@example.com", "password123", "김팀장", null);

        var saved = members.findByEmail("kim@example.com").orElseThrow();

        assertThat(saved.getPassword()).isNotEqualTo("password123");
        assertThat(passwordEncoder.matches("password123", saved.getPassword())).isTrue();
    }

    @Test
    void 같은_이메일은_409() {
        signup("kim@example.com", "password123", "김팀장", null);

        var result = signup("KIM@example.com", "password456", "다른사람", null);

        assertThat(result).hasStatus(HttpStatus.CONFLICT)
                .bodyJson().extractingPath("$.code").isEqualTo("EMAIL_ALREADY_USED");
    }

    /** DB의 중복 판정은 코드의 정리 규칙(소문자)과 같아야 한다. 악센트가 다르면 다른 주소다. */
    @Test
    void 악센트가_다른_이메일은_다른_계정() {
        signup("kim@example.com", "password123", "김팀장", null);

        var result = signup("kím@example.com", "password456", "다른사람", null);

        assertThat(result).hasStatus(HttpStatus.CREATED);
        assertThat(members.findByEmail("kim@example.com").orElseThrow().getNickname()).isEqualTo("김팀장");
        assertThat(members.findByEmail("kím@example.com").orElseThrow().getNickname()).isEqualTo("다른사람");
    }

    static Stream<Arguments> 잘못된_값() {
        return Stream.of(
                Arguments.of("이메일 형식", "not-an-email", "password123", "김팀장", null),
                Arguments.of("이메일 없음", null, "password123", "김팀장", null),
                Arguments.of("비밀번호 7자", "a@example.com", "1234567", "김팀장", null),
                Arguments.of("비밀번호 75바이트", "a@example.com", "가".repeat(25), "김팀장", null),
                Arguments.of("닉네임 1자", "a@example.com", "password123", " 김 ", null),
                Arguments.of("휴대전화 아님", "a@example.com", "password123", "김팀장", "02-123-4567"));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("잘못된_값")
    void 잘못된_값은_400(String name, String email, String password, String nickname, String phone) {
        var result = signup(email, password, nickname, phone);

        assertThat(result).hasStatus(HttpStatus.BAD_REQUEST)
                .bodyJson().extractingPath("$.code").isEqualTo("INVALID_INPUT");
        assertThat(members.count()).isZero();
    }

    @Test
    void 전화번호_없이_가입한다() {
        var result = signup("kim@example.com", "password123", "김팀장", null);

        assertThat(result).hasStatus(HttpStatus.CREATED);
        assertThat(members.findByEmail("kim@example.com").orElseThrow().getPhone()).isNull();
    }

    @Test
    void 동시에_가입하면_한_명만_성공한다() throws Exception {
        int threads = 8;
        var ready = new CountDownLatch(threads);
        var start = new CountDownLatch(1);
        var request = new SignupRequest("kim@example.com", "password123", "김팀장", null);
        List<Future<ErrorCode>> futures = new ArrayList<>();

        try (ExecutorService executor = Executors.newFixedThreadPool(threads)) {
            for (int i = 0; i < threads; i++) {
                futures.add(executor.submit(() -> {
                    ready.countDown();
                    start.await();
                    try {
                        memberService.signup(request);
                        return null;
                    } catch (BusinessException e) {
                        return e.code();
                    }
                }));
            }
            ready.await();
            start.countDown();
        }

        List<ErrorCode> failures = new ArrayList<>();
        for (Future<ErrorCode> future : futures) {
            ErrorCode code = future.get(); // 예상하지 못한 예외는 여기서 테스트를 실패시킨다.
            if (code != null) {
                failures.add(code);
            }
        }
        assertThat(failures).hasSize(threads - 1).containsOnly(ErrorCode.EMAIL_ALREADY_USED);
        assertThat(members.count()).isEqualTo(1);
    }

    private MvcTestResult signup(String email, String password, String nickname, String phone) {
        var body = json.writeValueAsString(new SignupBody(email, password, nickname, phone));
        return mvc.post().uri("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(body).exchange();
    }

    /** 서버의 정리 규칙을 거치지 않은 원본 요청 본문. */
    record SignupBody(String email, String password, String nickname, String phone) {
    }
}
