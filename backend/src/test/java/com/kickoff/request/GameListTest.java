package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.GameStatus;
import com.kickoff.team.domain.SkillLevel;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 팀의 경기 목록. 팀원이면 역할과 관계없이 홈·원정 어느 쪽이든 본다. */
class GameListTest extends GameTestBase {

    @Autowired
    EntityManagerFactory entityManagerFactory;

    private MvcTestResult list(Long caller, com.kickoff.team.domain.Team team, String query) {
        return get("/api/v1/teams/" + team.getId() + "/games" + query, caller);
    }

    @Test
    void 팀원은_역할과_관계없이_예정_경기를_시작_시각_오름차순으로_본다() {
        var later = game(inHours(72));
        var sooner = game(inHours(48));

        for (var caller : new long[] {homeLeaderId, homeManagerId, homeMemberId}) {
            var result = list(caller, home, "");
            assertThat(result).hasStatusOk();
            assertThat(result).bodyJson().extractingPath("$.totalElements").isEqualTo(2);
            assertThat(result).bodyJson().extractingPath("$.items[0].id").isEqualTo(sooner.getId().intValue());
            assertThat(result).bodyJson().extractingPath("$.items[1].id").isEqualTo(later.getId().intValue());
        }
        // 원정 팀에서도 같은 경기가 보인다.
        var awaySide = list(awayLeaderId, away, "");
        assertThat(awaySide).hasStatusOk();
        assertThat(awaySide).bodyJson().extractingPath("$.totalElements").isEqualTo(2);
        assertThat(awaySide).bodyJson().extractingPath("$.items[0].home.name").isEqualTo("FC 홈");
        assertThat(awaySide).bodyJson().extractingPath("$.items[0].away.name").isEqualTo("FC 원정");
    }

    @Test
    void ACTIVE는_SCHEDULED만_PAST는_FINISHED와_CANCELED를_시작_시각_내림차순으로_준다() {
        var scheduled = game(inHours(48));
        var finished = game(inHours(-30));
        setGameStatus(finished, GameStatus.FINISHED);
        var canceled = game(inHours(-10));
        setGameStatus(canceled, GameStatus.CANCELED);

        var active = list(homeLeaderId, home, "?scope=ACTIVE");
        assertThat(active).bodyJson().extractingPath("$.totalElements").isEqualTo(1);
        assertThat(active).bodyJson().extractingPath("$.items[0].id").isEqualTo(scheduled.getId().intValue());

        var past = list(homeLeaderId, home, "?scope=PAST");
        assertThat(past).bodyJson().extractingPath("$.totalElements").isEqualTo(2);
        assertThat(past).bodyJson().extractingPath("$.items[0].id").isEqualTo(canceled.getId().intValue());
        assertThat(past).bodyJson().extractingPath("$.items[0].status").isEqualTo("CANCELED");
        assertThat(past).bodyJson().extractingPath("$.items[1].id").isEqualTo(finished.getId().intValue());
    }

    @Test
    void 끝났지만_결과가_없는_경기는_ACTIVE에_남는다() {
        var waiting = game(inHours(-5));

        var active = list(homeLeaderId, home, "?scope=ACTIVE");

        assertThat(active).bodyJson().extractingPath("$.totalElements").isEqualTo(1);
        assertThat(active).bodyJson().extractingPath("$.items[0].id").isEqualTo(waiting.getId().intValue());
        assertThat(active).bodyJson().extractingPath("$.items[0].status").isEqualTo("SCHEDULED");
        assertThat(active).bodyJson().extractingPath("$.items[0].resultStatus").isEqualTo("NONE");
        assertThat(list(homeLeaderId, home, "?scope=PAST")).bodyJson().extractingPath("$.totalElements")
                .isEqualTo(0);
    }

    @Test
    void 응답에_두_팀_구장_스코어가_있고_전화번호와_초대_코드는_없다() {
        game(inHours(48));

        var result = list(homeLeaderId, home, "");

        assertThat(result).bodyJson().extractingPath("$.items[0].stadium.name").isEqualTo("손기정체육공원");
        assertThat(result).bodyJson().extractingPath("$.items[0].home.skillLevel").isEqualTo("ADVANCED");
        assertThat(result).bodyJson().extractingPath("$.items[0].homeScore").isNull();
        assertThat(result).bodyText().doesNotContain("phone").doesNotContain("0101111").doesNotContain("HOME2345")
                .doesNotContain("inviteCode");
    }

    @Test
    void 팀원이_아니면_403_없는_팀도_403_로그인하지_않으면_401() {
        game(inHours(48));

        assertThat(list(outsiderId, home, "")).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(list(awayLeaderId, home, "")).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(get("/api/v1/teams/999999/games", homeLeaderId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(list(null, home, "")).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @ParameterizedTest
    @ValueSource(strings = {"?scope=BAD", "?size=51", "?size=0", "?page=-1"})
    void scope나_페이지_값이_올바르지_않으면_400(String query) {
        assertThat(list(homeLeaderId, home, query)).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void 가려진_상대_팀은_알_수_없음으로_나온다() {
        game(inHours(48));
        var hidden = teams.findById(away.getId()).orElseThrow();
        hidden.anonymize();
        teams.save(hidden);

        var result = list(homeLeaderId, home, "");

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.items[0].away.name").isEqualTo("알 수 없음");
    }

    @Test
    void 경기가_늘어도_목록_조회_횟수는_늘지_않는다() {
        game(inHours(48));
        var statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.setStatisticsEnabled(true);

        statistics.clear();
        assertThat(list(homeLeaderId, home, "")).hasStatusOk();
        long withOne = statistics.getPrepareStatementCount();

        for (int i = 0; i < 4; i++) {
            var other = newTeam(signup("other" + i + "@example.com", "다른" + i, "0107000000" + i), "다른팀" + i,
                    "서울 강남구", SkillLevel.BEGINNER, "OTHR234" + i);
            newGame(newPost(home, stadium, inHours(100 + i)), other);
        }
        statistics.clear();
        assertThat(list(homeLeaderId, home, "")).hasStatusOk();
        long withFive = statistics.getPrepareStatementCount();

        assertThat(withFive).isEqualTo(withOne);
    }
}
