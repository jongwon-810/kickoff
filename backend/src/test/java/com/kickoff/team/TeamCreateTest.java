package com.kickoff.team;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamMember;
import com.kickoff.team.domain.TeamRole;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

class TeamCreateTest extends TeamTestSupport {

    private static final String VALID_BODY =
            "{\"name\":\" FC 번개 \",\"region\":\"서울 마포구\",\"skillLevel\":\"INTERMEDIATE\"}";

    @Test
    void 팀을_만들면_팀장이_된다() {
        long memberId = signup("kim@example.com", "김팀장", "01012345678");

        var result = create(memberId, VALID_BODY);

        assertThat(result).hasStatus(HttpStatus.CREATED).bodyJson().extractingPath("$.name").isEqualTo("FC 번개");
        assertThat(result).bodyJson().extractingPath("$.region").isEqualTo("서울 마포구");
        assertThat(result).bodyJson().extractingPath("$.skillLevel").isEqualTo("INTERMEDIATE");
        assertThat(result).bodyText().doesNotContain("inviteCode");

        assertThat(teamMembers.findAll()).singleElement()
                .extracting(TeamMember::getRole).isEqualTo(TeamRole.LEADER);
        assertThat(teams.findAll()).singleElement()
                .extracting(Team::getInviteCode).asString().matches("[A-HJKMNP-Z2-9]{8}");
    }

    @Test
    void 전화번호가_없으면_409() {
        long memberId = signup("kim@example.com", "김팀장", null);

        var result = create(memberId, VALID_BODY);

        assertThat(result).hasStatus(HttpStatus.CONFLICT)
                .bodyJson().extractingPath("$.code").isEqualTo("PHONE_REQUIRED");
        assertThat(teams.count()).isZero();
    }

    static Stream<Arguments> 잘못된_입력() {
        return Stream.of(
                Arguments.of("빈 이름", body("\"\"", "\"서울 마포구\"", "\"BEGINNER\"")),
                Arguments.of("이름 1자", body("\" 가 \"", "\"서울 마포구\"", "\"BEGINNER\"")),
                Arguments.of("이름 21자", body("\"" + "가".repeat(21) + "\"", "\"서울 마포구\"", "\"BEGINNER\"")),
                Arguments.of("이름 없음", body("null", "\"서울 마포구\"", "\"BEGINNER\"")),
                Arguments.of("서울이 아닌 지역", body("\"FC\"", "\"부산 해운대구\"", "\"BEGINNER\"")),
                Arguments.of("시도 없는 지역", body("\"FC\"", "\"마포구\"", "\"BEGINNER\"")),
                Arguments.of("지역 없음", body("\"FC\"", "null", "\"BEGINNER\"")),
                Arguments.of("모르는 실력", body("\"FC\"", "\"서울 마포구\"", "\"PRO\"")),
                Arguments.of("실력 없음", body("\"FC\"", "\"서울 마포구\"", "null")));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("잘못된_입력")
    void 잘못된_입력은_400(String label, String body) {
        long memberId = signup("kim@example.com", "김팀장", "01012345678");

        var result = create(memberId, body);

        assertThat(result).hasStatus(HttpStatus.BAD_REQUEST)
                .bodyJson().extractingPath("$.code").isEqualTo("INVALID_INPUT");
        assertThat(teams.count()).isZero();
    }

    @Test
    void 같은_이름의_팀을_또_만들_수_있다() {
        long memberId = signup("kim@example.com", "김팀장", "01012345678");

        assertThat(create(memberId, VALID_BODY)).hasStatus(HttpStatus.CREATED);
        assertThat(create(memberId, VALID_BODY)).hasStatus(HttpStatus.CREATED);

        assertThat(teams.findAll()).extracting(Team::getInviteCode).hasSize(2).doesNotHaveDuplicates();
    }

    @Test
    void 사라진_회원의_토큰은_401() {
        long memberId = signup("kim@example.com", "김팀장", "01012345678");
        members.deleteAll();

        var result = create(memberId, VALID_BODY);

        assertThat(result).hasStatus(HttpStatus.UNAUTHORIZED)
                .bodyJson().extractingPath("$.code").isEqualTo("UNAUTHORIZED");
        assertThat(teams.count()).isZero();
    }

    @Test
    void 팀은_로그인_없이_본다() {
        var team = teams.save(new Team("FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345"));

        var result = mvc.get().uri("/api/v1/teams/{id}", team.getId()).exchange();

        assertThat(result).hasStatusOk().bodyJson().extractingPath("$.name").isEqualTo("FC 번개");
        assertThat(result).bodyText().doesNotContain("inviteCode", "ABCD2345", "phone", "email");
    }

    @Test
    void 깨진_토큰으로_조회하면_401() {
        var team = teams.save(new Team("FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345"));

        var result = mvc.get().uri("/api/v1/teams/{id}", team.getId())
                .header(HttpHeaders.AUTHORIZATION, "Bearer abc").exchange();

        assertThat(result).hasStatus(HttpStatus.UNAUTHORIZED)
                .bodyJson().extractingPath("$.code").isEqualTo("UNAUTHORIZED");
    }

    @Test
    void 없는_팀은_404() {
        var result = mvc.get().uri("/api/v1/teams/999999").exchange();

        assertThat(result).hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson().extractingPath("$.code").isEqualTo("NOT_FOUND");
    }

    @Test
    void 한_팀에_팀장은_한_명만_저장된다() {
        long first = signup("kim@example.com", "김팀장", "01012345678");
        long second = signup("lee@example.com", "이선수", "01099998888");
        var team = teams.save(new Team("FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345"));
        teamMembers.saveAndFlush(new TeamMember(team, members.findById(first).orElseThrow(), TeamRole.LEADER));
        var secondLeader = new TeamMember(team, members.findById(second).orElseThrow(), TeamRole.LEADER);

        assertThatThrownBy(() -> teamMembers.saveAndFlush(secondLeader))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private static String body(String name, String region, String skillLevel) {
        return "{\"name\":%s,\"region\":%s,\"skillLevel\":%s}".formatted(name, region, skillLevel);
    }

    private MvcTestResult create(long memberId, String body) {
        return mvc.post().uri("/api/v1/teams")
                .header(HttpHeaders.AUTHORIZATION, bearer(memberId))
                .contentType(MediaType.APPLICATION_JSON).content(body)
                .exchange();
    }
}
