package com.kickoff.team;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.global.security.TokenService;
import com.kickoff.member.dto.SignupRequest;
import com.kickoff.member.repository.MemberRepository;
import com.kickoff.member.service.MemberService;
import com.kickoff.support.TestcontainersConfig;
import com.kickoff.team.repository.TeamMemberRepository;
import com.kickoff.team.repository.TeamRepository;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** 팀 테스트의 공통 준비. 회원과 토큰을 만들고, 테스트 앞뒤로 데이터를 지운다. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
abstract class TeamTestSupport {

    @Autowired
    MockMvcTester mvc;

    @Autowired
    MemberRepository members;

    @Autowired
    TeamRepository teams;

    @Autowired
    TeamMemberRepository teamMembers;

    @Autowired
    MemberService memberService;

    @Autowired
    TokenService tokenService;

    @Autowired
    PlatformTransactionManager transactionManager;

    /** 팀 행이 남으면 다른 테스트의 members.deleteAll()이 FK에 막히므로 끝난 뒤에도 지운다. */
    @BeforeEach
    @AfterEach
    void 데이터를_지운다() {
        teamMembers.deleteAll();
        teams.deleteAll();
        members.deleteAll();
    }

    long signup(String email, String nickname, String phone) {
        return memberService.signup(new SignupRequest(email, "password123", nickname, phone)).getId();
    }

    String bearer(long memberId) {
        return "Bearer " + tokenService.issueAccessToken(memberId).accessToken();
    }

    /**
     * first가 잠금을 쥔 채로 second를 다른 스레드에서 시작해, 기다리는 것을 확인한 뒤 커밋한다.
     * 두 요청이 겹치는 상황을 운에 맡기지 않고 만든다.
     */
    <T> Future<T> whileHolding(Runnable first, Callable<T> second) {
        var executor = Executors.newSingleThreadExecutor();
        try {
            return new TransactionTemplate(transactionManager).execute(status -> {
                first.run();
                var pending = executor.submit(second);
                assertThatThrownBy(() -> pending.get(1, TimeUnit.SECONDS)).isInstanceOf(TimeoutException.class);
                return pending;
            });
        } finally {
            executor.shutdown();
        }
    }
}
