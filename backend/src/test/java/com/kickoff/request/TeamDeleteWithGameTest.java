package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.GameStatus;
import com.kickoff.request.domain.RequestStatus;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;

/** 팀 삭제와 경기(설계서 4.3). 예정 경기가 있으면 막고, 경기가 있었던 팀은 행을 남기고 가린다. */
class TeamDeleteWithGameTest extends RequestTestSupport {

    long xLeaderId;
    long yLeaderId;
    Team x;
    Team y;

    @BeforeEach
    void 팀을_준비한다() {
        xLeaderId = signup("kim@example.com", "김팀장", "01012345678");
        yLeaderId = signup("jung@example.com", "정상대", "01044443333");
        x = newTeam(xLeaderId, "FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345");
        y = newTeam(yLeaderId, "FC 상대", "서울 중구", SkillLevel.ADVANCED, "WXYZ2345");
    }

    private org.springframework.test.web.servlet.assertj.MvcTestResult deleteTeam(Team team, long leaderId) {
        return call(HttpMethod.DELETE, "/api/v1/teams/" + team.getId(), leaderId, null);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void 예정_경기가_있으면_홈이든_원정이든_삭제는_409이고_아무것도_지워지지_않는다(boolean asHome) {
        var post = asHome ? newPost(x, newStadium(), inHours(48)) : newPost(y, newStadium(), inHours(48));
        newGame(post, asHome ? y : x);

        var result = deleteTeam(x, xLeaderId);

        assertThat(result).hasStatus(HttpStatus.CONFLICT);
        assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("TEAM_HAS_SCHEDULED_GAME");
        assertThat(teamMembers.count()).isEqualTo(2);
        assertThat(teams.findById(x.getId()).orElseThrow().getName()).isEqualTo("FC 번개");
    }

    @ParameterizedTest
    @EnumSource(value = GameStatus.class, names = {"FINISHED", "CANCELED", "NO_SHOW"})
    void 끝난_경기만_있으면_팀은_행이_남고_가려진다(GameStatus status) {
        setReputation(x, 12, 3, 1, 2);
        var game = newGame(newPost(x, newStadium(), inHours(48)), y);
        setGameStatus(game, status);

        var result = deleteTeam(x, xLeaderId);

        assertThat(result).hasStatus(HttpStatus.NO_CONTENT);
        var hidden = teams.findById(x.getId()).orElseThrow();
        assertThat(hidden.getName()).isEqualTo("알 수 없음");
        assertThat(hidden.getDeletedAt()).isNotNull();
        assertThat(hidden.getRegion()).isEqualTo("서울 마포구");
        assertThat(hidden.getMannerScoreSum()).isEqualTo(12);
        assertThat(hidden.getReviewCount()).isEqualTo(3);
        assertThat(hidden.getLateCancelCount()).isEqualTo(1);
        assertThat(hidden.getNoShowCount()).isEqualTo(2);
        assertThat(teamMembers.findAll()).extracting(m -> m.getTeam().getId()).containsExactly(y.getId());
        assertThat(call(HttpMethod.GET, "/api/v1/teams/" + x.getId(), yLeaderId, null))
                .hasStatus(HttpStatus.NOT_FOUND);
        assertThat(teams.existsById(y.getId())).isTrue();
        assertThat(games.findById(game.getId())).isPresent();
    }

    @Test
    void 가린_팀의_글과_신청은_경기가_있는_것만_남는다() {
        var z = newTeam(signup("park@example.com", "박팀장", "01055556666"), "FC 제삼", "서울 강남구",
                SkillLevel.BEGINNER, "QRST2345");
        var stadium = newStadium();
        // 이 팀(x)이 주최: 경기가 생긴 글과 경기가 없는 글
        var closedPost = newPost(x, stadium, inHours(48));
        setPostStatus(closedPost, "CLOSED");
        var acceptedOnClosed = newRequest(closedPost, y);
        setRequestStatus(acceptedOnClosed, RequestStatus.ACCEPTED);
        var hostedGame = newGame(closedPost, y);
        setGameStatus(hostedGame, GameStatus.FINISHED);
        var openPost = newPost(x, stadium, inHours(96));
        newRequest(openPost, z);
        // 이 팀(x)이 신청: 수락되어 경기가 된 신청과 대기 신청
        var yClosedPost = newPost(y, stadium, inHours(24));
        setPostStatus(yClosedPost, "CLOSED");
        var acceptedByX = newRequest(yClosedPost, x);
        setRequestStatus(acceptedByX, RequestStatus.ACCEPTED);
        var appliedGame = newGame(yClosedPost, x);
        setGameStatus(appliedGame, GameStatus.FINISHED);
        var yOpenPost = newPost(y, stadium, inHours(120));
        newRequest(yOpenPost, x);

        var result = deleteTeam(x, xLeaderId);

        assertThat(result).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(matchPosts.findAll()).extracting(p -> p.getId())
                .containsExactlyInAnyOrder(closedPost.getId(), yClosedPost.getId(), yOpenPost.getId());
        assertThat(matchRequests.findAll()).extracting(r -> r.getId())
                .containsExactlyInAnyOrder(acceptedOnClosed.getId(), acceptedByX.getId());
        var detail = call(HttpMethod.GET, "/api/v1/posts/" + closedPost.getId(), null, null);
        assertThat(detail).hasStatusOk();
        assertThat(detail).bodyJson().extractingPath("$.host.name").isEqualTo("알 수 없음");
    }

    @Test
    void 가린_팀의_옛_초대_코드로는_가입할_수_없고_가린_팀이_둘이어도_코드가_겹치지_않는다() {
        var x2 = newTeam(signup("park@example.com", "박팀장", "01055556666"), "FC 둘째", "서울 강남구",
                SkillLevel.BEGINNER, "QRST2345");
        var stadium = newStadium();
        setGameStatus(newGame(newPost(x, stadium, inHours(48)), y), GameStatus.FINISHED);
        setGameStatus(newGame(newPost(x2, stadium, inHours(72)), y), GameStatus.FINISHED);
        var xx2LeaderId = teamMembers.findAll().stream()
                .filter(m -> m.getTeam().getId().equals(x2.getId())).findFirst().orElseThrow().getMember().getId();

        assertThat(deleteTeam(x, xLeaderId)).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(deleteTeam(x2, xx2LeaderId)).hasStatus(HttpStatus.NO_CONTENT);

        var first = teams.findById(x.getId()).orElseThrow().getInviteCode();
        var second = teams.findById(x2.getId()).orElseThrow().getInviteCode();
        assertThat(first).isNotEqualTo("ABCD2345").isNotEqualTo(second);
        assertThat(second).isNotEqualTo("QRST2345");
        var joinerId = signup("lee@example.com", "이선수", null);
        var join = call(HttpMethod.POST, "/api/v1/teams/join", joinerId, "{\"inviteCode\":\"ABCD2345\"}");
        assertThat(join).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(join).bodyJson().extractingPath("$.code").isEqualTo("INVITE_CODE_NOT_FOUND");
    }

    @Test
    void 경기가_없던_팀은_지금처럼_모두_지워진다() {
        newPost(x, newStadium(), inHours(48));

        var result = deleteTeam(x, xLeaderId);

        assertThat(result).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(teams.existsById(x.getId())).isFalse();
        assertThat(matchPosts.count()).isZero();
    }
}
