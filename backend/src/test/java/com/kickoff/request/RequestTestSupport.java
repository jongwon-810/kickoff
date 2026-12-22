package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.game.domain.Game;
import com.kickoff.game.domain.GameStatus;
import com.kickoff.game.domain.ResultStatus;
import com.kickoff.game.repository.GameRepository;
import com.kickoff.global.error.BusinessException;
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
import com.kickoff.review.repository.ReviewRepository;
import com.kickoff.stadium.domain.Stadium;
import com.kickoff.stadium.domain.StadiumSource;
import com.kickoff.stadium.domain.Surface;
import com.kickoff.stadium.repository.StadiumRepository;
import com.kickoff.support.MutableClock;
import com.kickoff.support.MutableClockConfig;
import com.kickoff.support.TestcontainersConfig;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamMember;
import com.kickoff.team.domain.TeamRole;
import com.kickoff.team.repository.TeamMemberRepository;
import com.kickoff.team.repository.TeamRepository;
import com.kickoff.notification.repository.NotificationRepository;
import com.kickoff.push.repository.PushSubscriptionRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutionException;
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
@Import({TestcontainersConfig.class, MutableClockConfig.class})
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
    GameRepository games;

    @Autowired
    ReviewRepository reviews;

    @Autowired
    MemberService memberService;

    @Autowired
    TokenService tokenService;

    @Autowired
    NotificationRepository notifications;

    @Autowired
    PushSubscriptionRepository pushSubscriptions;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    PlatformTransactionManager transactionManager;

    @Autowired
    MutableClock clock;

    /** 외래 키 때문에 평가 → 경기 → 신청 → 글 → 팀원 → 팀 → 구장 → 회원 순으로 지운다. */
    @BeforeEach
    @AfterEach
    void 데이터를_지운다() {
        clock.reset();
        notifications.deleteAll();
        pushSubscriptions.deleteAll();
        reviews.deleteAll();
        games.deleteAll();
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

    /** 글의 주최 팀을 홈으로, away를 원정으로 하는 예정 경기를 저장한다. */
    Game newGame(MatchPost post, Team away) {
        return games.save(new Game(post, away));
    }

    /** 결과 상태와 점수·제안 정보를 직접 넣는다(상태 전이를 거치지 않고 원하는 상태에서 시작하려고). */
    void setGameResult(Game game, ResultStatus status, Integer homeScore, Integer awayScore, Team proposedBy,
            Instant proposedAt) {
        jdbc.update("update game set result_status = ?, home_score = ?, away_score = ?, result_proposed_by = ?,"
                + " result_proposed_at = ? where id = ?", status.name(), homeScore, awayScore,
                proposedBy == null ? null : proposedBy.getId(),
                proposedAt == null ? null : java.time.LocalDateTime.ofInstant(proposedAt, java.time.ZoneOffset.UTC),
                game.getId());
    }

    Game reload(Game game) {
        return games.findById(game.getId()).orElseThrow();
    }

    void setGameStatus(Game game, GameStatus status) {
        jdbc.update("update game set status = ? where id = ?", status.name(), game.getId());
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

    /** race()의 작업 하나가 끝난 결과. 성공이면 value, 실패면 error가 있다. */
    record Outcome<T>(T value, Throwable error) {

        boolean succeeded() {
            return error == null;
        }

        /** 규칙에 따른 거절(404·403·409). 이것이 아닌 실패(교착, 외래 키, 낙관적 락 등)는 예상 밖이다. */
        boolean businessFailure() {
            return error instanceof BusinessException;
        }
    }

    /**
     * 작업을 각자 스레드에서 같은 순간에 시작한다(CyclicBarrier). 같은 때에 들어오는 요청을 운에 맡기지 않고
     * 한 번에 쏟는 용도다. 커넥션 풀이 10개라 작업은 8개 이하로 한다.
     */
    <T> List<Outcome<T>> race(List<Callable<T>> tasks) throws Exception {
        if (tasks.size() > 8) {
            throw new IllegalArgumentException("작업은 8개 이하여야 합니다.");
        }
        var executor = Executors.newFixedThreadPool(tasks.size());
        try {
            var barrier = new CyclicBarrier(tasks.size());
            var futures = tasks.stream().map(task -> executor.submit(() -> {
                barrier.await();
                return task.call();
            })).toList();
            var outcomes = new ArrayList<Outcome<T>>();
            for (var future : futures) {
                try {
                    outcomes.add(new Outcome<>(future.get(60, TimeUnit.SECONDS), null));
                } catch (ExecutionException e) {
                    outcomes.add(new Outcome<>(null, e.getCause()));
                }
            }
            return outcomes;
        } finally {
            executor.shutdownNow();
        }
    }

    /** 규칙에 따른 거절이 아닌 실패의 수. */
    static <T> int unexpectedFailures(List<Outcome<T>> outcomes) {
        return (int) outcomes.stream().filter(o -> !o.succeeded() && !o.businessFailure()).count();
    }

    /** 같은 글에서 둘째 이상으로 생긴 경기의 수. */
    int duplicateGames() {
        return jdbc.queryForObject(
                "select coalesce(sum(c - 1), 0) from (select count(*) c from game group by post_id) t",
                Number.class).intValue();
    }

    /** 같은 팀을 공유하는 두 예정 경기가 시간이 겹치는 쌍의 수. */
    int overlappingScheduledPairs() {
        return jdbc.queryForObject("""
                select count(*) from game a join game b
                  on a.id < b.id and a.status = 'SCHEDULED' and b.status = 'SCHEDULED'
                 and a.match_at < b.end_at and b.match_at < a.end_at
                 and (a.home_team_id in (b.home_team_id, b.away_team_id)
                      or a.away_team_id in (b.home_team_id, b.away_team_id))""", Integer.class);
    }
}
