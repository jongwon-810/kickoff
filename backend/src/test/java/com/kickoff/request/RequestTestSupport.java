package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.global.security.TokenService;
import com.kickoff.member.dto.SignupRequest;
import com.kickoff.member.repository.MemberRepository;
import com.kickoff.member.service.MemberService;
import com.kickoff.post.domain.FeePolicy;
import com.kickoff.post.domain.MatchPost;
import com.kickoff.post.repository.MatchPostRepository;
import com.kickoff.request.domain.MatchRequest;
import com.kickoff.request.domain.RequestStatus;
import com.kickoff.request.repository.MatchRequestRepository;
import com.kickoff.stadium.domain.Stadium;
import com.kickoff.stadium.domain.StadiumSource;
import com.kickoff.stadium.domain.Surface;
import com.kickoff.stadium.repository.StadiumRepository;
import com.kickoff.support.TestcontainersConfig;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamMember;
import com.kickoff.team.domain.TeamRole;
import com.kickoff.team.repository.TeamMemberRepository;
import com.kickoff.team.repository.TeamRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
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
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** 신청 테스트의 공통 준비. 회원·팀·구장·글·신청을 만들고, 테스트 앞뒤로 데이터를 지운다. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
abstract class RequestTestSupport {

    @Autowired
    MockMvcTester mvc;

    @Autowired
    MemberRepository members;

    @Autowired
    TeamRepository teams;

    @Autowired
    TeamMemberRepository teamMembers;

    @Autowired
    StadiumRepository stadiums;

    @Autowired
    MatchPostRepository matchPosts;

    @Autowired
    MatchRequestRepository matchRequests;

    @Autowired
    MemberService memberService;

    @Autowired
    TokenService tokenService;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    PlatformTransactionManager transactionManager;

    /** 외래 키 때문에 신청 → 글 → 팀원 → 팀 → 구장 → 회원 순으로 지운다. */
    @BeforeEach
    @AfterEach
    void 데이터를_지운다() {
        matchRequests.deleteAll();
        matchPosts.deleteAll();
        teamMembers.deleteAll();
        teams.deleteAll();
        stadiums.deleteAll();
        members.deleteAll();
    }

    long signup(String email, String nickname, String phone) {
        return memberService.signup(new SignupRequest(email, "password123", nickname, phone)).getId();
    }

    String bearer(long memberId) {
        return "Bearer " + tokenService.issueAccessToken(memberId).accessToken();
    }

    /** 팀과 팀장 행을 저장한다. */
    Team newTeam(long leaderId, String name, String region, SkillLevel skillLevel, String inviteCode) {
        var team = teams.save(new Team(name, region, skillLevel, inviteCode));
        addMember(team, leaderId, TeamRole.LEADER);
        return team;
    }

    Team newTeam(long leaderId, String inviteCode) {
        return newTeam(leaderId, "FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE, inviteCode);
    }

    void addMember(Team team, long memberId, TeamRole role) {
        teamMembers.save(new TeamMember(team, members.findById(memberId).orElseThrow(), role));
    }

    /** 팀 평판은 평가 기능(PR 11)이 채우므로, 테스트에서는 값을 직접 넣는다. */
    void setReputation(Team team, int mannerScoreSum, int reviewCount, int lateCancelCount, int noShowCount) {
        jdbc.update("update team set manner_score_sum = ?, review_count = ?, late_cancel_count = ?,"
                + " no_show_count = ? where id = ?", mannerScoreSum, reviewCount, lateCancelCount, noShowCount,
                team.getId());
    }

    Stadium newStadium(String name, String region, double latitude, double longitude) {
        return stadiums.save(new Stadium(name, "서울특별시 " + name + " 주소", region, latitude, longitude,
                Surface.UNKNOWN, StadiumSource.PUBLIC, "key-" + name));
    }

    Stadium newStadium() {
        return newStadium("손기정체육공원", "서울 중구", 37.5555, 126.9666);
    }

    MatchPost newPost(Team team, Stadium stadium, Instant matchAt) {
        return matchPosts.save(new MatchPost(team, stadium, matchAt, 120, FeePolicy.NEGOTIABLE, null));
    }

    void setPostStatus(MatchPost post, String status) {
        jdbc.update("update match_post set status = ? where id = ?", status, post.getId());
    }

    /** 대기 상태의 신청을 저장한다. */
    MatchRequest newRequest(MatchPost post, Team applicant) {
        return matchRequests.save(new MatchRequest(post, applicant, null));
    }

    void setRequestStatus(MatchRequest request, RequestStatus status) {
        jdbc.update("update match_request set status = ? where id = ?", status.name(), request.getId());
    }

    /** 지금부터 hours시간 뒤(초 단위로 맞춤). */
    static Instant inHours(long hours) {
        return Instant.now().plus(hours, ChronoUnit.HOURS).truncatedTo(ChronoUnit.SECONDS);
    }

    /** memberId가 null이면 토큰 없이 보낸다. body가 null이면 본문 없이 보낸다. */
    MvcTestResult call(HttpMethod method, String uri, Long memberId, String body) {
        var request = mvc.method(method).uri(uri);
        if (memberId != null) {
            request = request.header(HttpHeaders.AUTHORIZATION, bearer(memberId));
        }
        if (body != null) {
            request = request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return request.exchange();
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
