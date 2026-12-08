package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.GameStatus;
import com.kickoff.game.domain.ResultStatus;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;

/** 팀 탭: 팀 프로필 수정, 누구나 보는 팀 상세와 목록. 경기 기록이 필요해 경기 테스트 준비를 함께 쓴다. */
class TeamBrowseTest extends RequestTestSupport {

    long leaderId;
    long memberId;
    Team team;
    String teamUri;

    @BeforeEach
    void 팀을_준비한다() {
        leaderId = signup("kim@example.com", "김팀장", "01012345678");
        memberId = signup("lee@example.com", "이선수", "01099998888");
        team = newTeam(leaderId, "올빼미FC", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345");
        addMember(team, memberId, TeamRole.MEMBER);
        teamUri = "/api/v1/teams/" + team.getId();
    }

    private static final String PROFILE = """
            {"intro":"밤에 모여 뛰는 팀이에요.","formationsEleven":["4-3-3","4-4-2"],"formationsSix":["2-2-1"],
             "playDays":["SATURDAY","SUNDAY"],"playTimes":["MORNING"]}""";

    // ---------------------------------------------------------------- 프로필 수정

    @Test
    void 팀장이_소개와_포메이션과_활동을_고치면_상세에_보인다() {
        assertThat(call(HttpMethod.PATCH, teamUri, leaderId, PROFILE)).hasStatusOk();

        var result = call(HttpMethod.GET, teamUri + "/profile", null, null);

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.intro").isEqualTo("밤에 모여 뛰는 팀이에요.");
        assertThat(result).bodyJson().extractingPath("$.formationsEleven").asArray().containsExactly("4-3-3", "4-4-2");
        assertThat(result).bodyJson().extractingPath("$.formationsSix").asArray().containsExactly("2-2-1");
        assertThat(result).bodyJson().extractingPath("$.playDays").asArray().containsExactly("SATURDAY", "SUNDAY");
        assertThat(result).bodyJson().extractingPath("$.playTimes").asArray().containsExactly("MORNING");
        // 이름·지역을 함께 보내지 않아도 그대로다.
        assertThat(result).bodyJson().extractingPath("$.name").isEqualTo("올빼미FC");
    }

    @Test
    void 일부만_보내면_나머지는_그대로고_빈_값은_비운다() {
        call(HttpMethod.PATCH, teamUri, leaderId, PROFILE);

        call(HttpMethod.PATCH, teamUri, leaderId, "{\"intro\":\"  \",\"playTimes\":[]}");

        var result = call(HttpMethod.GET, teamUri + "/profile", null, null);
        assertThat(result).bodyJson().extractingPath("$.intro").isNull();
        assertThat(result).bodyJson().extractingPath("$.playTimes").asArray().isEmpty();
        assertThat(result).bodyJson().extractingPath("$.formationsEleven").asArray().containsExactly("4-3-3", "4-4-2");
        assertThat(result).bodyJson().extractingPath("$.playDays").asArray().containsExactly("SATURDAY", "SUNDAY");
    }

    @Test
    void 팀장이_아니면_고칠_수_없다() {
        assertThat(call(HttpMethod.PATCH, teamUri, memberId, PROFILE)).hasStatus(HttpStatus.FORBIDDEN);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"formationsEleven\":[\"4-4-2\",\"4-3-3\",\"3-5-2\"]}",
            "{\"formationsEleven\":[\"4-4-2\",\"4-4-2\"]}",
            "{\"formationsEleven\":[\"9-9-9\"]}",
            "{\"formationsEleven\":[\"2-2-1\"]}",
            "{\"formationsSix\":[\"4-4-2\"]}",
            "{\"formationsEleven\":[null]}",
            "{\"playDays\":[\"SATURDAY\",\"SATURDAY\"]}",
            "{\"playDays\":[\"FUNDAY\"]}",
            "{\"playTimes\":[\"NOON\"]}",
            "{\"playTimes\":[\"DAY\",\"DAY\"]}"})
    void 올바르지_않은_프로필은_400이다(String body) {
        assertThat(call(HttpMethod.PATCH, teamUri, leaderId, body)).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void 소개는_80자까지다() {
        assertThat(call(HttpMethod.PATCH, teamUri, leaderId, "{\"intro\":\"" + "가".repeat(80) + "\"}")).hasStatusOk();
        assertThat(call(HttpMethod.PATCH, teamUri, leaderId, "{\"intro\":\"" + "가".repeat(81) + "\"}"))
                .hasStatus(HttpStatus.BAD_REQUEST);
    }

    // ---------------------------------------------------------------- 팀 상세

    @Test
    void 로그인하지_않아도_팀원_수와_빈_프로필을_본다() {
        var result = call(HttpMethod.GET, teamUri + "/profile", null, null);

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.memberCount").isEqualTo(2);
        assertThat(result).bodyJson().extractingPath("$.recruiting").isEqualTo(false);
        assertThat(result).bodyJson().extractingPath("$.playPlace").isNull();
        assertThat(result).bodyJson().extractingPath("$.recentGames").asArray().isEmpty();
        assertThat(result).bodyText().doesNotContain("inviteCode", "ABCD2345", "01012345678", "kim@example.com");
    }

    @Test
    void 없는_팀과_가려진_팀은_404다() {
        assertThat(call(HttpMethod.GET, "/api/v1/teams/999999/profile", null, null)).hasStatus(HttpStatus.NOT_FOUND);

        jdbc.update("update team set deleted_at = now(6) where id = ?", team.getId());

        assertThat(call(HttpMethod.GET, teamUri + "/profile", null, null)).hasStatus(HttpStatus.NOT_FOUND);
    }

    @Test
    void 모집_중인_글이_있으면_모집_중이다() {
        newPost(team, newStadium(), inHours(48));

        assertThat(call(HttpMethod.GET, teamUri + "/profile", null, null)).bodyJson().extractingPath("$.recruiting")
                .isEqualTo(true);
    }

    @Test
    void 최근_경기는_끝난_경기만_새것부터_세_건이고_결과는_이_팀_기준이다() {
        var stadium = newStadium();
        var rival = newTeam(signup("a@example.com", "가감독", "01011110001"), "야간FC", "서울 동작구",
                SkillLevel.INTERMEDIATE, "AAAA2345");
        // 홈으로 3:1 승, 원정으로 0:2 패, 홈으로 1:1 무, 가장 오래된 홈 2:0 승(네 번째라 빠진다), 예정 경기(빠진다)
        finished(newPost(team, stadium, inHours(-100)), rival, 3, 1);
        finished(newPost(rival, stadium, inHours(-80)), team, 2, 0);
        finished(newPost(team, stadium, inHours(-60)), rival, 1, 1);
        finished(newPost(team, stadium, inHours(-120)), rival, 2, 0);
        newGame(newPost(team, stadium, inHours(24)), rival);

        var result = call(HttpMethod.GET, teamUri + "/profile", null, null);

        assertThat(result).bodyJson().extractingPath("$.recentGames[*].result").asArray()
                .containsExactly("DRAW", "LOSS", "WIN");
        assertThat(result).bodyJson().extractingPath("$.recentGames[*].opponentName").asArray()
                .containsOnly("야간FC");
    }

    @Test
    void 뛴_구장은_취소되지_않은_경기를_가장_많이_한_곳이다() {
        var often = newStadium("보라매공원", "서울 동작구", 37.49, 126.92);
        var once = newStadium("망원유수지", "서울 마포구", 37.56, 126.90);
        var rival = newTeam(signup("a@example.com", "가감독", "01011110001"), "야간FC", "서울 동작구",
                SkillLevel.INTERMEDIATE, "AAAA2345");
        newGame(newPost(team, often, inHours(24)), rival);
        newGame(newPost(team, often, inHours(48)), rival);
        newGame(newPost(team, often, inHours(72)), rival);
        newGame(newPost(team, once, inHours(96)), rival);
        // 취소된 경기는 세지 않는다. 세면 망원유수지가 4번이 되어 이긴다.
        for (int hours = 120; hours <= 168; hours += 24) {
            setGameStatus(newGame(newPost(team, once, inHours(hours)), rival), GameStatus.CANCELED);
        }

        var result = call(HttpMethod.GET, teamUri + "/profile", null, null);

        assertThat(result).bodyJson().extractingPath("$.playPlace.stadiumName").isEqualTo("보라매공원");
        assertThat(result).bodyJson().extractingPath("$.playPlace.region").isEqualTo("서울 동작구");
    }

    // ---------------------------------------------------------------- 팀 목록

    private static final String LIST = "/api/v1/teams";

    private int phoneSeq = 10000000;

    private Team otherTeam(String name, String region, SkillLevel level, String code, int mannerSum, int reviews) {
        var other = newTeam(signup(code + "@example.com", name + "장", "010" + phoneSeq++), name, region, level, code);
        setReputation(other, mannerSum, reviews, 0, 0);
        return other;
    }

    @Test
    void 목록은_로그인_없이_매너_높은_순이고_평가가_없는_팀은_맨_뒤다() {
        setReputation(team, 8, 2, 0, 0); // 4.0
        otherTeam("새벽FC", "서울 서대문구", SkillLevel.ADVANCED, "BBBB2345", 19, 4); // 4.75
        otherTeam("신생FC", "서울 강동구", SkillLevel.BEGINNER, "CCCC2345", 0, 0);

        var result = call(HttpMethod.GET, LIST, null, null);

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.items[*].name").asArray()
                .containsExactly("새벽FC", "올빼미FC", "신생FC");
        assertThat(result).bodyJson().extractingPath("$.totalElements").isEqualTo(3);
        assertThat(result).bodyJson().extractingPath("$.items[2].mannerScore").isNull();
        assertThat(result).bodyText().doesNotContain("inviteCode", "ABCD2345");
    }

    @Test
    void 목록에_팀원_수와_전적과_모집_중과_대표_포메이션이_붙는다() {
        call(HttpMethod.PATCH, teamUri, leaderId, PROFILE);
        var stadium = newStadium();
        var rival = otherTeam("야간FC", "서울 동작구", SkillLevel.INTERMEDIATE, "BBBB2345", 0, 0);
        finished(newPost(team, stadium, inHours(-50)), rival, 2, 0);
        finished(newPost(rival, stadium, inHours(-40)), team, 1, 1);
        finished(newPost(rival, stadium, inHours(-30)), team, 3, 0);
        newPost(team, stadium, inHours(48));

        var result = call(HttpMethod.GET, LIST + "?q=올빼미", null, null);

        assertThat(result).bodyJson().extractingPath("$.items[0].memberCount").isEqualTo(2);
        assertThat(result).bodyJson().extractingPath("$.items[0].wins").isEqualTo(1);
        assertThat(result).bodyJson().extractingPath("$.items[0].draws").isEqualTo(1);
        assertThat(result).bodyJson().extractingPath("$.items[0].losses").isEqualTo(1);
        assertThat(result).bodyJson().extractingPath("$.items[0].recruiting").isEqualTo(true);
        assertThat(result).bodyJson().extractingPath("$.items[0].mainFormation").isEqualTo("4-3-3");
    }

    @Test
    void 이름이나_지역으로_찾고_지역은_앞부분으로_거른다() {
        otherTeam("야간FC", "서울 동작구", SkillLevel.INTERMEDIATE, "BBBB2345", 0, 0);
        otherTeam("마포FC", "서울 마포구", SkillLevel.BEGINNER, "CCCC2345", 0, 0);

        assertThat(call(HttpMethod.GET, LIST + "?q=야간", null, null)).bodyJson().extractingPath("$.items[*].name")
                .asArray().containsExactly("야간FC");
        // 지역에 들어 있는 글자로도 찾는다.
        assertThat(call(HttpMethod.GET, LIST + "?q=동작", null, null)).bodyJson().extractingPath("$.items[*].name")
                .asArray().containsExactly("야간FC");
        assertThat(call(HttpMethod.GET, LIST + "?region=" + "서울 마포구", null, null)).bodyJson()
                .extractingPath("$.totalElements").isEqualTo(2);
        assertThat(call(HttpMethod.GET, LIST + "?skillLevel=BEGINNER", null, null)).bodyJson()
                .extractingPath("$.items[*].name").asArray().containsExactly("마포FC");
    }

    @Test
    void 모집_중인_팀만_또는_포메이션으로_거른다() {
        call(HttpMethod.PATCH, teamUri, leaderId, PROFILE);
        var other = otherTeam("야간FC", "서울 동작구", SkillLevel.INTERMEDIATE, "BBBB2345", 0, 0);
        newPost(other, newStadium(), inHours(48));

        assertThat(call(HttpMethod.GET, LIST + "?open=true", null, null)).bodyJson().extractingPath("$.items[*].name")
                .asArray().containsExactly("야간FC");
        // 11인이든 6인이든 고른 포메이션이면 잡힌다.
        assertThat(call(HttpMethod.GET, LIST + "?formation=4-4-2", null, null)).bodyJson()
                .extractingPath("$.items[*].name").asArray().containsExactly("올빼미FC");
        assertThat(call(HttpMethod.GET, LIST + "?formation=2-2-1", null, null)).bodyJson()
                .extractingPath("$.items[*].name").asArray().containsExactly("올빼미FC");
        assertThat(call(HttpMethod.GET, LIST + "?formation=3-5-2", null, null)).bodyJson()
                .extractingPath("$.totalElements").isEqualTo(0);
    }

    @Test
    void 가려진_팀은_목록에_없다() {
        jdbc.update("update team set deleted_at = now(6) where id = ?", team.getId());

        assertThat(call(HttpMethod.GET, LIST, null, null)).bodyJson().extractingPath("$.totalElements").isEqualTo(0);
    }

    @ParameterizedTest
    @ValueSource(strings = {"?formation=9-9-9", "?page=-1", "?size=0", "?size=51"})
    void 올바르지_않은_조건은_400이다(String query) {
        assertThat(call(HttpMethod.GET, LIST + query, null, null)).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void 페이지로_나눈다() {
        otherTeam("가FC", "서울 중구", SkillLevel.BEGINNER, "BBBB2345", 0, 0);
        otherTeam("나FC", "서울 중구", SkillLevel.BEGINNER, "CCCC2345", 0, 0);

        var result = call(HttpMethod.GET, LIST + "?size=2&page=1", null, null);

        assertThat(result).bodyJson().extractingPath("$.items").asArray().hasSize(1);
        assertThat(result).bodyJson().extractingPath("$.totalElements").isEqualTo(3);
    }

    /** 끝난 경기. 글을 올린 팀이 홈이고, 점수는 홈:원정이다. */
    private void finished(com.kickoff.post.domain.MatchPost post, Team away, int home, int awayScore) {
        var game = newGame(post, away);
        setGameStatus(game, GameStatus.FINISHED);
        setGameResult(game, ResultStatus.CONFIRMED, home, awayScore, null, null);
    }
}
