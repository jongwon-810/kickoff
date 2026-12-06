package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.GameStatus;
import com.kickoff.game.domain.ResultStatus;
import com.kickoff.team.domain.TeamRole;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 경기 상세. 두 팀의 팀원이 보고, 연락처와 동작 가능 여부는 보는 사람에 따라 달라진다. */
class GameDetailTest extends GameTestBase {

    static final Instant START = Instant.parse("2026-12-10T00:00:00Z");
    static final Instant END = START.plus(Duration.ofMinutes(120));

    private MvcTestResult detail(com.kickoff.game.domain.Game game, Long caller) {
        return get("/api/v1/games/" + game.getId(), caller);
    }

    @Test
    void 두_팀의_팀원은_상세를_보고_남은_403_없는_경기는_404_로그인하지_않으면_401() {
        var game = game(inHours(48));

        for (var caller : new long[] {homeLeaderId, homeManagerId, homeMemberId, awayLeaderId, awayManagerId}) {
            assertThat(detail(game, caller)).hasStatusOk();
        }
        assertThat(detail(game, outsiderId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(get("/api/v1/games/999999", homeLeaderId)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(detail(game, null)).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void 상세에_일시_구장_두_팀_상태가_있다() {
        var game = game(START);

        var result = detail(game, homeLeaderId);

        assertThat(result).bodyJson().extractingPath("$.id").isEqualTo(game.getId().intValue());
        assertThat(result).bodyJson().extractingPath("$.postId").isEqualTo(game.getPost().getId().intValue());
        assertThat(result).bodyJson().extractingPath("$.status").isEqualTo("SCHEDULED");
        assertThat(result).bodyJson().extractingPath("$.resultStatus").isEqualTo("NONE");
        assertThat(result).bodyJson().extractingPath("$.home.name").isEqualTo("FC 홈");
        assertThat(result).bodyJson().extractingPath("$.away.name").isEqualTo("FC 원정");
        assertThat(result).bodyJson().extractingPath("$.stadium.latitude").isEqualTo(37.5555);
        assertThat(result).bodyJson().extractingPath("$.canceledByTeamId").isNull();
    }

    @Test
    void 두_팀의_팀장과_운영진은_상대_팀장의_닉네임과_전화번호를_본다() {
        var game = game(inHours(48));

        var homeLeader = detail(game, homeLeaderId);
        assertThat(homeLeader).bodyJson().extractingPath("$.opponentContact.nickname").isEqualTo("원정팀장");
        assertThat(homeLeader).bodyJson().extractingPath("$.opponentContact.phone").isEqualTo("01055556666");
        var homeManager = detail(game, homeManagerId);
        assertThat(homeManager).bodyJson().extractingPath("$.opponentContact.phone").isEqualTo("01055556666");

        var awayLeader = detail(game, awayLeaderId);
        assertThat(awayLeader).bodyJson().extractingPath("$.opponentContact.nickname").isEqualTo("홈팀장");
        assertThat(awayLeader).bodyJson().extractingPath("$.opponentContact.phone").isEqualTo("01011112222");
        var awayManager = detail(game, awayManagerId);
        assertThat(awayManager).bodyJson().extractingPath("$.opponentContact.phone").isEqualTo("01011112222");
    }

    @Test
    void 멤버에게는_연락처가_없고_연락처가_아닌_정보는_보인다() {
        var game = game(inHours(48));

        var result = detail(game, homeMemberId);

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.opponentContact").isNull();
        assertThat(result).bodyText().doesNotContain("01055556666");
    }

    @Test
    void 취소된_경기는_연락처가_없다() {
        var game = game(inHours(48));
        setGameStatus(game, GameStatus.CANCELED);

        assertThat(detail(game, homeLeaderId)).bodyJson().extractingPath("$.opponentContact").isNull();
    }

    @Test
    void 연락처는_종료_7일_직전까지_보이고_정확히_7일째부터_사라진다() {
        var game = game(START);

        clock.set(END.plus(Duration.ofDays(7)).minusSeconds(1));
        assertThat(detail(game, homeLeaderId)).bodyJson().extractingPath("$.opponentContact.phone")
                .isEqualTo("01055556666");

        clock.set(END.plus(Duration.ofDays(7)));
        assertThat(detail(game, homeLeaderId)).bodyJson().extractingPath("$.opponentContact").isNull();
    }

    @Test
    void 상대_팀이_가려졌거나_팀장이_없으면_연락처는_null이고_200이다() {
        var game = game(inHours(48));
        jdbc.update("delete from team_member where team_id = ?", away.getId());
        var hidden = teams.findById(away.getId()).orElseThrow();
        hidden.anonymize();
        teams.save(hidden);

        var result = detail(game, homeLeaderId);

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.away.name").isEqualTo("알 수 없음");
        assertThat(result).bodyJson().extractingPath("$.opponentContact").isNull();
    }

    @Test
    void 내가_양쪽_팀에_속하면_역할이_높은_쪽_같으면_홈_기준이다() {
        var game = game(inHours(48));
        addMember(home, outsiderId, TeamRole.MEMBER);
        addMember(away, outsiderId, TeamRole.MANAGER);
        assertThat(detail(game, outsiderId)).bodyJson().extractingPath("$.viewer.teamId")
                .isEqualTo(away.getId().intValue());

        var other = signup("both@example.com", "양쪽", "01077778888");
        addMember(home, other, TeamRole.MANAGER);
        addMember(away, other, TeamRole.MANAGER);
        assertThat(detail(game, other)).bodyJson().extractingPath("$.viewer.teamId")
                .isEqualTo(home.getId().intValue());
    }

    @Test
    void 시작_전에는_팀장만_취소할_수_있다고_알린다() {
        var game = game(inHours(48));

        var leader = detail(game, homeLeaderId);
        assertThat(leader).bodyJson().extractingPath("$.viewer.role").isEqualTo("LEADER");
        assertThat(leader).bodyJson().extractingPath("$.viewer.canCancel").isEqualTo(true);
        assertThat(leader).bodyJson().extractingPath("$.viewer.canPropose").isEqualTo(false);
        assertThat(detail(game, homeManagerId)).bodyJson().extractingPath("$.viewer.canCancel").isEqualTo(false);
        assertThat(detail(game, homeMemberId)).bodyJson().extractingPath("$.viewer.canCancel").isEqualTo(false);
    }

    @Test
    void 종료_후_결과가_없으면_팀장만_스코어를_낼_수_있다고_알린다() {
        var game = game(inHours(-5));

        var leader = detail(game, awayLeaderId);
        assertThat(leader).bodyJson().extractingPath("$.viewer.canPropose").isEqualTo(true);
        assertThat(leader).bodyJson().extractingPath("$.viewer.canCancel").isEqualTo(false);
        assertThat(detail(game, awayManagerId)).bodyJson().extractingPath("$.viewer.canPropose").isEqualTo(false);
    }

    @Test
    void 제안한_스코어는_제안하지_않은_팀장만_확인하거나_이의할_수_있다() {
        var game = game(inHours(-5));
        setGameResult(game, ResultStatus.PROPOSED, 2, 1, home, Instant.now());

        var proposer = detail(game, homeLeaderId);
        assertThat(proposer).bodyJson().extractingPath("$.viewer.canConfirm").isEqualTo(false);
        assertThat(proposer).bodyJson().extractingPath("$.viewer.canDispute").isEqualTo(false);
        assertThat(proposer).bodyJson().extractingPath("$.viewer.canPropose").isEqualTo(false);
        var other = detail(game, awayLeaderId);
        assertThat(other).bodyJson().extractingPath("$.viewer.canConfirm").isEqualTo(true);
        assertThat(other).bodyJson().extractingPath("$.viewer.canDispute").isEqualTo(true);
        assertThat(other).bodyJson().extractingPath("$.homeScore").isEqualTo(2);
        assertThat(other).bodyJson().extractingPath("$.resultProposedBy").isEqualTo(home.getId().intValue());
        assertThat(detail(game, awayManagerId)).bodyJson().extractingPath("$.viewer.canConfirm").isEqualTo(false);
    }
}
