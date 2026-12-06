package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.GameStatus;
import com.kickoff.request.domain.MatchRequest;
import com.kickoff.request.domain.RequestStatus;
import com.kickoff.post.domain.MatchPost;
import com.kickoff.post.domain.PostStatus;
import com.kickoff.stadium.domain.Stadium;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamRole;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 수락 API. 주최 팀장이 신청을 수락하면 글이 마감되고 경기가 생긴다. */
class RequestAcceptTest extends RequestTestSupport {

    long hostLeaderId;
    long hostManagerId;
    long aLeaderId;
    long bLeaderId;
    long cLeaderId;
    Team host;
    Team a;
    Team b;
    Team c;
    Stadium stadium;
    Instant start;
    MatchPost post;

    @BeforeEach
    void 준비한다() {
        hostLeaderId = signup("host@example.com", "정주최", "01044443333");
        hostManagerId = signup("manager@example.com", "한운영", "01022221111");
        aLeaderId = signup("a@example.com", "김에이", "01012345678");
        bLeaderId = signup("b@example.com", "이비", "01099998888");
        cLeaderId = signup("c@example.com", "박씨", "01055556666");
        host = newTeam(hostLeaderId, "FC 주최", "서울 중구", SkillLevel.ADVANCED, "HOST2345");
        addMember(host, hostManagerId, TeamRole.MANAGER);
        a = newTeam(aLeaderId, "FC 에이", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345");
        b = newTeam(bLeaderId, "FC 비", "서울 강남구", SkillLevel.BEGINNER, "WXYZ2345");
        c = newTeam(cLeaderId, "FC 씨", "서울 송파구", SkillLevel.BEGINNER, "QRST2345");
        stadium = newStadium();
        start = inHours(48);
        post = newPost(host, stadium, start);
    }

    private MvcTestResult accept(MatchRequest request, Long memberId) {
        return call(HttpMethod.POST, "/api/v1/requests/" + request.getId() + "/accept", memberId, null);
    }

    private static Instant plusMinutes(Instant base, long minutes) {
        return base.plus(Duration.ofMinutes(minutes));
    }

    @Test
    void 팀장이_수락하면_200과_경기가_생기고_글은_마감되고_나머지_신청은_거절된다() {
        var forA = newRequest(post, a);
        var forB = newRequest(post, b);

        var result = accept(forA, hostLeaderId);

        assertThat(result).hasStatusOk();
        var game = games.findAll().getFirst();
        assertThat(games.count()).isEqualTo(1);
        assertThat(result).bodyJson().extractingPath("$.gameId").isEqualTo(game.getId().intValue());
        assertThat(game.getHomeTeam().getId()).isEqualTo(host.getId());
        assertThat(game.getAwayTeam().getId()).isEqualTo(a.getId());
        assertThat(game.getStatus()).isEqualTo(GameStatus.SCHEDULED);
        assertThat(game.getMatchAt()).isEqualTo(start);
        assertThat(game.getEndAt()).isEqualTo(plusMinutes(start, 120));
        assertThat(matchRequests.findById(forA.getId()).orElseThrow().getStatus()).isEqualTo(RequestStatus.ACCEPTED);
        assertThat(matchRequests.findById(forB.getId()).orElseThrow().getStatus()).isEqualTo(RequestStatus.REJECTED);
        assertThat(matchPosts.findById(post.getId()).orElseThrow().getStatus()).isEqualTo(PostStatus.CLOSED);
    }

    @Test
    void 수락한_팀이_다른_글에_낸_대기_신청은_그대로다() {
        var forA = newRequest(post, a);
        var otherPost = newPost(b, stadium, plusMinutes(start, 24 * 60));
        var aToOther = newRequest(otherPost, a);

        assertThat(accept(forA, hostLeaderId)).hasStatusOk();

        assertThat(matchRequests.findById(aToOther.getId()).orElseThrow().getStatus())
                .isEqualTo(RequestStatus.PENDING);
    }

    @Test
    void 팀장이_아니면_수락할_수_없다() {
        var forA = newRequest(post, a);

        assertThat(accept(forA, hostManagerId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(accept(forA, aLeaderId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(accept(forA, cLeaderId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(accept(forA, null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(games.count()).isZero();
    }

    @Test
    void 없는_신청은_404() {
        var result = call(HttpMethod.POST, "/api/v1/requests/999999/accept", hostLeaderId, null);

        assertThat(result).hasStatus(HttpStatus.NOT_FOUND);
    }

    @ParameterizedTest
    @EnumSource(value = RequestStatus.class, names = {"ACCEPTED", "REJECTED", "CANCELED"})
    void 대기가_아닌_신청의_수락은_409_REQUEST_NOT_PENDING이고_경기는_늘지_않는다(RequestStatus status) {
        var request = newRequest(post, a);
        setRequestStatus(request, status);

        var result = accept(request, hostLeaderId);

        assertThat(result).hasStatus(HttpStatus.CONFLICT);
        assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("REQUEST_NOT_PENDING");
        assertThat(games.count()).isZero();
    }

    @Test
    void 같은_신청을_두_번_수락하면_두_번째는_409이고_경기는_하나다() {
        var request = newRequest(post, a);

        assertThat(accept(request, hostLeaderId)).hasStatusOk();
        var second = accept(request, hostLeaderId);

        assertThat(second).hasStatus(HttpStatus.CONFLICT);
        assertThat(second).bodyJson().extractingPath("$.code").isEqualTo("REQUEST_NOT_PENDING");
        assertThat(games.count()).isEqualTo(1);
    }

    @Test
    void 마감_삭제된_글과_시작이_지난_글은_409_POST_NOT_OPEN() {
        var closed = newRequest(post, a);
        setPostStatus(post, "CLOSED");
        var canceledPost = newPost(host, stadium, plusMinutes(start, 600));
        var canceled = newRequest(canceledPost, a);
        setPostStatus(canceledPost, "CANCELED");
        var startedPost = newPost(host, stadium, inHours(-1));
        var started = newRequest(startedPost, a);

        for (var request : new MatchRequest[] {closed, canceled, started}) {
            var result = accept(request, hostLeaderId);
            assertThat(result).hasStatus(HttpStatus.CONFLICT);
            assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("POST_NOT_OPEN");
        }
        assertThat(games.count()).isZero();
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void 주최_팀에_겹치는_예정_경기가_있으면_409_HOST_TIME_CONFLICT(boolean asHome) {
        var existing = asHome
                ? newGame(newPost(host, stadium, plusMinutes(start, 30)), c)
                : newGame(newPost(c, stadium, plusMinutes(start, 30)), host);
        var request = newRequest(post, a);

        var result = accept(request, hostLeaderId);

        assertThat(result).hasStatus(HttpStatus.CONFLICT);
        assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("HOST_TIME_CONFLICT");
        assertThat(games.findAll()).extracting(g -> g.getId()).containsExactly(existing.getId());
        assertThat(matchRequests.findById(request.getId()).orElseThrow().getStatus()).isEqualTo(RequestStatus.PENDING);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void 신청_팀에_겹치는_예정_경기가_있으면_409_APPLICANT_TIME_CONFLICT(boolean asHome) {
        var existing = asHome
                ? newGame(newPost(a, stadium, plusMinutes(start, -60)), c)
                : newGame(newPost(c, stadium, plusMinutes(start, -60)), a);
        var request = newRequest(post, a);

        var result = accept(request, hostLeaderId);

        assertThat(result).hasStatus(HttpStatus.CONFLICT);
        assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("APPLICANT_TIME_CONFLICT");
        assertThat(games.findAll()).extracting(g -> g.getId()).containsExactly(existing.getId());
    }

    @Test
    void 맞닿는_경기는_수락된다() {
        newGame(newPost(host, stadium, plusMinutes(start, -120)), c);
        newGame(newPost(c, stadium, plusMinutes(start, 120)), a);
        var request = newRequest(post, a);

        assertThat(accept(request, hostLeaderId)).hasStatusOk();

        assertThat(games.count()).isEqualTo(3);
    }

    @ParameterizedTest
    @EnumSource(value = GameStatus.class, names = {"FINISHED", "CANCELED", "NO_SHOW"})
    void 예정이_아닌_경기와_겹쳐도_수락된다(GameStatus status) {
        var existing = newGame(newPost(host, stadium, plusMinutes(start, 30)), c);
        setGameStatus(existing, status);
        var request = newRequest(post, a);

        assertThat(accept(request, hostLeaderId)).hasStatusOk();
    }

    @Test
    void 권한이_없는_사람에게는_신청의_상태_때문에_409가_나오지_않는다() {
        var request = newRequest(post, a);
        setRequestStatus(request, RequestStatus.ACCEPTED);

        assertThat(accept(request, hostManagerId)).hasStatus(HttpStatus.FORBIDDEN);
    }

    @Test
    void 응답에_전화번호와_초대_코드가_없다() {
        var result = accept(newRequest(post, a), hostLeaderId);

        assertThat(result).bodyText().doesNotContain("01044443333").doesNotContain("HOST2345")
                .doesNotContain("inviteCode");
    }
}
