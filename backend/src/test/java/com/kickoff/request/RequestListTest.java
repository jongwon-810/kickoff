package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.post.domain.MatchPost;
import com.kickoff.request.domain.RequestStatus;
import com.kickoff.stadium.domain.Stadium;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamRole;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 글의 신청 목록(주최 팀의 팀장·운영진)과 팀이 보낸 신청 목록(그 팀의 팀장·운영진). */
class RequestListTest extends RequestTestSupport {

    @Autowired
    EntityManagerFactory entityManagerFactory;

    long hostLeaderId;
    long hostManagerId;
    long hostMemberId;
    long outsiderId;
    Team host;
    Stadium stadium;
    MatchPost post;
    int seq;

    @BeforeEach
    void 글을_준비한다() {
        hostLeaderId = signup("jung@example.com", "정주최", "01044443333");
        hostManagerId = signup("han@example.com", "한운영", "01022221111");
        hostMemberId = signup("choi@example.com", "최멤버", "01077776666");
        outsiderId = signup("park@example.com", "박감독", "01055556666");
        host = newTeam(hostLeaderId, "FC 주최", "서울 중구", SkillLevel.ADVANCED, "WXYZ2345");
        addMember(host, hostManagerId, TeamRole.MANAGER);
        addMember(host, hostMemberId, TeamRole.MEMBER);
        stadium = newStadium();
        post = newPost(host, stadium, inHours(48));
    }

    /** 팀장 한 명짜리 신청 팀을 만든다. */
    private Team applicantTeam(String name) {
        var n = ++seq;
        var leader = signup("leader" + n + "@example.com", "팀장" + n, "0107000" + String.format("%04d", n));
        return newTeam(leader, name, "서울 마포구", SkillLevel.INTERMEDIATE, "CODE" + String.format("%04d", n));
    }

    private long leaderOf(Team team) {
        return teamMembers.findAll().stream()
                .filter(tm -> tm.getTeam().getId().equals(team.getId()) && tm.getRole() == TeamRole.LEADER)
                .findFirst().orElseThrow().getMember().getId();
    }

    private MvcTestResult postRequests(Long caller) {
        return call(HttpMethod.GET, "/api/v1/posts/" + post.getId() + "/requests", caller, null);
    }

    private MvcTestResult teamRequests(Long caller, Team team, String query) {
        return call(HttpMethod.GET, "/api/v1/teams/" + team.getId() + "/requests" + query, caller, null);
    }

    // ---- 글의 신청 목록 ----

    @Test
    void 주최_팀의_팀장과_운영진은_글의_신청_목록을_최신순으로_본다() {
        var first = applicantTeam("FC 일번");
        var second = applicantTeam("FC 이번");
        newRequest(post, first);
        newRequest(post, second);
        setReputation(second, 9, 2, 1, 0);

        for (var caller : new long[] {hostLeaderId, hostManagerId}) {
            var result = postRequests(caller);

            assertThat(result).hasStatusOk();
            assertThat(result).bodyJson().extractingPath("$.length()").isEqualTo(2);
            assertThat(result).bodyJson().extractingPath("$[0].applicant.name").isEqualTo("FC 이번");
            assertThat(result).bodyJson().extractingPath("$[0].applicant.mannerScore").isEqualTo(4.5);
            assertThat(result).bodyJson().extractingPath("$[0].applicant.lateCancelCount").isEqualTo(1);
            assertThat(result).bodyJson().extractingPath("$[0].status").isEqualTo("PENDING");
            assertThat(result).bodyJson().extractingPath("$[0].post.id").isEqualTo(post.getId().intValue());
            assertThat(result).bodyJson().extractingPath("$[1].applicant.name").isEqualTo("FC 일번");
            assertThat(result).bodyText().doesNotContain("0107000").doesNotContain("CODE0").doesNotContain("inviteCode");
        }
    }

    @Test
    void 멤버와_다른_팀과_신청한_팀은_글의_신청_목록을_볼_수_없다() {
        var applicant = applicantTeam("FC 일번");
        newRequest(post, applicant);

        assertThat(postRequests(hostMemberId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(postRequests(outsiderId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(postRequests(leaderOf(applicant))).hasStatus(HttpStatus.FORBIDDEN);
    }

    @Test
    void 글의_신청_목록은_비로그인이면_401이고_없는_글이면_404이다() {
        assertThat(postRequests(null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(call(HttpMethod.GET, "/api/v1/posts/999999/requests", hostLeaderId, null))
                .hasStatus(HttpStatus.NOT_FOUND);
    }

    // ---- 이 글에 내 팀이 낸 신청 ----

    private MvcTestResult mineForPost(Long caller) {
        return call(HttpMethod.GET, "/api/v1/posts/" + post.getId() + "/requests/mine", caller, null);
    }

    @Test
    void 내가_팀장이나_운영진인_팀의_신청만_이_글에서_최신순으로_본다() {
        var mine = applicantTeam("FC 내팀");
        var second = applicantTeam("FC 둘째");
        var me = leaderOf(mine);
        // 같은 사람이 둘째 팀에서는 운영진이고, 셋째 팀에서는 멤버일 뿐이다.
        addMember(second, me, TeamRole.MANAGER);
        var third = applicantTeam("FC 셋째");
        addMember(third, me, TeamRole.MEMBER);
        var stranger = applicantTeam("FC 남의팀");
        newRequest(post, mine);
        newRequest(post, second);
        newRequest(post, third);
        newRequest(post, stranger);

        var result = mineForPost(me);

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.length()").isEqualTo(2);
        assertThat(result).bodyJson().extractingPath("$[0].applicant.name").isEqualTo("FC 둘째");
        assertThat(result).bodyJson().extractingPath("$[1].applicant.name").isEqualTo("FC 내팀");
        assertThat(result).bodyJson().extractingPath("$[0].status").isEqualTo("PENDING");
        assertThat(result).bodyText().doesNotContain("0107000").doesNotContain("CODE0").doesNotContain("inviteCode");
    }

    @Test
    void 신청한_팀이_없으면_빈_목록이다() {
        var result = mineForPost(hostLeaderId);

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.length()").isEqualTo(0);
    }

    @Test
    void 이_글에_낸_신청의_상태가_모두_보인다() {
        var canceled = applicantTeam("FC 취소");
        var rejected = applicantTeam("FC 거절");
        setRequestStatus(newRequest(post, canceled), RequestStatus.CANCELED);
        setRequestStatus(newRequest(post, rejected), RequestStatus.REJECTED);
        var both = leaderOf(canceled);
        addMember(rejected, both, TeamRole.MANAGER);

        var result = mineForPost(both);

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.length()").isEqualTo(2);
        assertThat(result).bodyJson().extractingPath("$[0].status").isEqualTo("REJECTED");
        assertThat(result).bodyJson().extractingPath("$[1].status").isEqualTo("CANCELED");
    }

    @Test
    void 이_글에_낸_내_신청은_비로그인이면_401이고_없는_글이면_404이다() {
        assertThat(mineForPost(null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(call(HttpMethod.GET, "/api/v1/posts/999999/requests/mine", hostLeaderId, null))
                .hasStatus(HttpStatus.NOT_FOUND);
    }

    // ---- 팀이 받은 신청 ----

    private MvcTestResult received(Long caller, Team team, String query) {
        return call(HttpMethod.GET, "/api/v1/teams/" + team.getId() + "/requests/received" + query, caller, null);
    }

    @Test
    void 주최_팀의_팀장과_운영진은_팀의_모든_글에_온_신청을_대기_중_먼저_최신순으로_본다() {
        var secondPost = newPost(host, newStadium("연희구장", "서울 서대문구", 37.5791, 126.9368), inHours(72));
        var accepted = newRequest(post, applicantTeam("FC 수락"));
        var oldPending = newRequest(post, applicantTeam("FC 먼저"));
        var newPending = newRequest(secondPost, applicantTeam("FC 나중"));
        setRequestStatus(accepted, RequestStatus.ACCEPTED);
        // 다른 팀 글에 온 신청은 섞이지 않는다.
        var otherHost = applicantTeam("FC 다른주최");
        newRequest(newPost(otherHost, stadium, inHours(10)), applicantTeam("FC 외부"));

        for (var caller : new long[] {hostLeaderId, hostManagerId}) {
            var result = received(caller, host, "");

            assertThat(result).hasStatusOk();
            assertThat(result).bodyJson().extractingPath("$.totalElements").isEqualTo(3);
            assertThat(result).bodyJson().extractingPath("$.items[0].id").isEqualTo(newPending.getId().intValue());
            assertThat(result).bodyJson().extractingPath("$.items[1].id").isEqualTo(oldPending.getId().intValue());
            assertThat(result).bodyJson().extractingPath("$.items[2].status").isEqualTo("ACCEPTED");
            assertThat(result).bodyJson().extractingPath("$.items[0].applicant.name").isEqualTo("FC 나중");
            assertThat(result).bodyJson().extractingPath("$.items[0].post.id").isEqualTo(secondPost.getId().intValue());
            assertThat(result).bodyText().doesNotContain("0107000").doesNotContain("CODE0").doesNotContain("inviteCode");
        }
    }

    @Test
    void 취소한_신청과_지운_글의_신청은_받은_신청에서_빠진다() {
        var canceled = newRequest(post, applicantTeam("FC 취소"));
        setRequestStatus(canceled, RequestStatus.CANCELED);
        var rejected = newRequest(post, applicantTeam("FC 거절"));
        setRequestStatus(rejected, RequestStatus.REJECTED);
        var deletedPost = newPost(host, newStadium("연희구장", "서울 서대문구", 37.5791, 126.9368), inHours(72));
        newRequest(deletedPost, applicantTeam("FC 지운글"));
        setPostStatus(deletedPost, "CANCELED");

        var result = received(hostLeaderId, host, "");

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.totalElements").isEqualTo(1);
        assertThat(result).bodyJson().extractingPath("$.items[0].status").isEqualTo("REJECTED");
    }

    @Test
    void 멤버와_다른_팀_사람은_받은_신청을_볼_수_없고_비로그인은_401이다() {
        var applicant = applicantTeam("FC 일번");
        newRequest(post, applicant);

        assertThat(received(hostMemberId, host, "")).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(received(outsiderId, host, "")).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(received(leaderOf(applicant), host, "")).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(received(null, host, "")).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @ParameterizedTest
    @ValueSource(strings = {"?page=-1", "?size=0", "?size=51"})
    void 받은_신청의_페이지_값이_올바르지_않으면_400이다(String query) {
        assertThat(received(hostLeaderId, host, query)).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void 신청이_늘어도_받은_신청_목록_조회_횟수는_늘지_않는다() {
        addApplicantsTo(post, 1);
        var statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.setStatisticsEnabled(true);

        statistics.clear();
        assertThat(received(hostLeaderId, host, "")).hasStatusOk();
        long withOne = statistics.getPrepareStatementCount();

        addApplicantsTo(post, 4);
        statistics.clear();
        assertThat(received(hostLeaderId, host, "")).hasStatusOk();
        long withFive = statistics.getPrepareStatementCount();

        assertThat(withFive).isEqualTo(withOne);
    }

    // ---- 팀이 보낸 신청 ----

    @Test
    void 팀의_팀장과_운영진은_보낸_신청을_최신순으로_본다() {
        var applicant = applicantTeam("FC 일번");
        var manager = signup("manager@example.com", "신청운영", "01088887777");
        addMember(applicant, manager, TeamRole.MANAGER);
        var otherHost = newTeam(signup("other@example.com", "기타주최", "01033332222"), "FC 기타", "서울 강남구",
                SkillLevel.BEGINNER, "OTHR2345");
        var otherPost = newPost(otherHost, newStadium("연희구장", "서울 서대문구", 37.5791, 126.9368), inHours(72));
        newRequest(post, applicant);
        newRequest(otherPost, applicant);
        // 다른 팀의 신청은 섞이지 않는다.
        newRequest(otherPost, applicantTeam("FC 이번"));

        for (var caller : new long[] {leaderOf(applicant), manager}) {
            var result = teamRequests(caller, applicant, "");

            assertThat(result).hasStatusOk();
            assertThat(result).bodyJson().extractingPath("$.totalElements").isEqualTo(2);
            assertThat(result).bodyJson().extractingPath("$.items[0].post.id").isEqualTo(otherPost.getId().intValue());
            assertThat(result).bodyJson().extractingPath("$.items[1].post.id").isEqualTo(post.getId().intValue());
            assertThat(result).bodyJson().extractingPath("$.items[0].post.host.name").isEqualTo("FC 기타");
        }
    }

    @Test
    void 멤버와_다른_팀_사람은_보낸_신청을_볼_수_없고_비로그인은_401이다() {
        var applicant = applicantTeam("FC 일번");
        var member = signup("member@example.com", "신청멤버", "01066665555");
        addMember(applicant, member, TeamRole.MEMBER);

        assertThat(teamRequests(member, applicant, "")).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(teamRequests(outsiderId, applicant, "")).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(teamRequests(hostLeaderId, applicant, "")).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(teamRequests(null, applicant, "")).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @ParameterizedTest
    @ValueSource(strings = {"?page=-1", "?size=0", "?size=51"})
    void 페이지_값이_올바르지_않으면_400이다(String query) {
        var applicant = applicantTeam("FC 일번");

        assertThat(teamRequests(leaderOf(applicant), applicant, query)).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void 보낸_신청은_페이지로_나뉜다() {
        var applicant = applicantTeam("FC 일번");
        for (int i = 0; i < 3; i++) {
            var otherHost = applicantTeam("주최" + i);
            newRequest(newPost(otherHost, stadium, inHours(10 + i)), applicant);
        }

        var result = teamRequests(leaderOf(applicant), applicant, "?size=2&page=1");

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.items.length()").isEqualTo(1);
        assertThat(result).bodyJson().extractingPath("$.totalElements").isEqualTo(3);
        assertThat(result).bodyJson().extractingPath("$.page").isEqualTo(1);
    }

    // ---- 시작 전 경기만 ----

    @Test
    void 보낸_신청에는_시작한_글의_신청이_나오지_않는다() {
        var applicant = applicantTeam("FC 일번");
        var started = newPost(applicantTeam("FC 지난주최"), stadium, inHours(-1));
        var upcoming = newPost(applicantTeam("FC 앞주최"), stadium, inHours(5));
        newRequest(started, applicant);
        newRequest(upcoming, applicant);

        var result = teamRequests(leaderOf(applicant), applicant, "");

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.totalElements").isEqualTo(1);
        assertThat(result).bodyJson().extractingPath("$.items[0].post.id").isEqualTo(upcoming.getId().intValue());
    }

    @Test
    void 정각에_시작하는_글의_신청은_빠지고_1초_전은_나온다() {
        var now = inHours(0);
        clock.set(now);
        var applicant = applicantTeam("FC 일번");
        var atNow = newPost(applicantTeam("FC 정각"), stadium, now);
        var secondBefore = newPost(host, stadium, now.plusSeconds(1));
        newRequest(atNow, applicant);
        newRequest(secondBefore, applicant);
        newRequest(newPost(host, stadium, now), applicantTeam("FC 정각신청"));
        var other = newRequest(secondBefore, applicantTeam("FC 곧신청"));

        var sent = teamRequests(leaderOf(applicant), applicant, "");
        var received = received(hostLeaderId, host, "");

        assertThat(sent).bodyJson().extractingPath("$.totalElements").isEqualTo(1);
        assertThat(sent).bodyJson().extractingPath("$.items[0].post.id").isEqualTo(secondBefore.getId().intValue());
        assertThat(received).bodyJson().extractingPath("$.totalElements").isEqualTo(2);
        assertThat(received).bodyJson().extractingPath("$.items[0].post.id")
                .isEqualTo(secondBefore.getId().intValue());
        assertThat(other.getId()).isNotNull();
    }

    @Test
    void 받은_신청도_시작_전_글만_나오고_건수와_쪽_나누기가_같다() {
        var past = newPost(host, stadium, inHours(-3));
        for (int i = 0; i < 3; i++) {
            newRequest(past, applicantTeam("FC 지난" + i));
        }
        newRequest(post, applicantTeam("FC 앞일"));
        newRequest(post, applicantTeam("FC 앞이"));

        var result = received(hostLeaderId, host, "?size=1&page=1");

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.totalElements").isEqualTo(2);
        assertThat(result).bodyJson().extractingPath("$.items.length()").isEqualTo(1);
    }

    // ---- 경기 id ----

    @Test
    void 수락된_신청에는_경기_id가_있고_나머지는_null이다() {
        var applicant = applicantTeam("FC 일번");
        var accepted = newPost(applicantTeam("FC 수락주최"), stadium, inHours(5));
        var pending = newPost(applicantTeam("FC 대기주최"), stadium, inHours(6));
        var rejected = newPost(applicantTeam("FC 거절주최"), stadium, inHours(7));
        setRequestStatus(newRequest(accepted, applicant), RequestStatus.ACCEPTED);
        var game = newGame(accepted, applicant);
        newRequest(pending, applicant);
        setRequestStatus(newRequest(rejected, applicant), RequestStatus.REJECTED);

        var result = teamRequests(leaderOf(applicant), applicant, "");

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.items[?(@.status=='ACCEPTED')].gameId")
                .isEqualTo(java.util.List.of(game.getId().intValue()));
        assertThat(result).bodyJson().extractingPath("$.items[?(@.status!='ACCEPTED')].gameId")
                .isEqualTo(java.util.Arrays.asList(null, null));
    }

    @Test
    void 받은_신청과_글의_신청_목록에도_글마다_맞는_경기_id가_붙는다() {
        var secondPost = newPost(host, newStadium("연희구장", "서울 서대문구", 37.5791, 126.9368), inHours(72));
        var teamA = applicantTeam("FC 에이");
        var teamB = applicantTeam("FC 비");
        setRequestStatus(newRequest(post, teamA), RequestStatus.ACCEPTED);
        setRequestStatus(newRequest(secondPost, teamB), RequestStatus.ACCEPTED);
        var gameA = newGame(post, teamA);
        var gameB = newGame(secondPost, teamB);

        var received = received(hostLeaderId, host, "");
        var forPost = postRequests(hostLeaderId);

        assertThat(received).bodyJson().extractingPath("$.items[?(@.applicant.name=='FC 에이')].gameId")
                .isEqualTo(java.util.List.of(gameA.getId().intValue()));
        assertThat(received).bodyJson().extractingPath("$.items[?(@.applicant.name=='FC 비')].gameId")
                .isEqualTo(java.util.List.of(gameB.getId().intValue()));
        assertThat(forPost).bodyJson().extractingPath("$[0].gameId").isEqualTo(gameA.getId().intValue());
    }

    @Test
    void 수락된_신청이_늘어도_목록_조회_횟수는_늘지_않는다() {
        var applicant = applicantTeam("FC 일번");
        var caller = leaderOf(applicant);
        sendAcceptedRequests(applicant, 1);
        var statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.setStatisticsEnabled(true);

        statistics.clear();
        assertThat(teamRequests(caller, applicant, "")).hasStatusOk();
        long withOne = statistics.getPrepareStatementCount();

        sendAcceptedRequests(applicant, 4);
        statistics.clear();
        assertThat(teamRequests(caller, applicant, "")).hasStatusOk();
        long withFive = statistics.getPrepareStatementCount();

        assertThat(withFive).isEqualTo(withOne);
    }

    @Test
    void 신청과_거절_응답의_gameId는_null이다() {
        var applicant = applicantTeam("FC 일번");
        var applied = call(HttpMethod.POST, "/api/v1/posts/" + post.getId() + "/requests", leaderOf(applicant),
                "{\"applicantTeamId\":" + applicant.getId() + "}");
        assertThat(applied).hasStatus(HttpStatus.CREATED);
        assertThat(applied).bodyJson().extractingPath("$.gameId").isNull();
        var pendingRequest = newRequest(post, applicantTeam("FC 이번"));

        var rejected = call(HttpMethod.POST, "/api/v1/requests/" + pendingRequest.getId() + "/reject", hostLeaderId, null);

        assertThat(rejected).hasStatusOk();
        assertThat(rejected).bodyJson().extractingPath("$.gameId").isNull();
    }

    // ---- 조회 횟수 ----

    @Test
    void 신청이_늘어도_글의_신청_목록_조회_횟수는_늘지_않는다() {
        addApplicantsTo(post, 1);
        var statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.setStatisticsEnabled(true);

        statistics.clear();
        assertThat(postRequests(hostLeaderId)).hasStatusOk();
        long withOne = statistics.getPrepareStatementCount();

        addApplicantsTo(post, 4);
        statistics.clear();
        assertThat(postRequests(hostLeaderId)).hasStatusOk();
        long withFive = statistics.getPrepareStatementCount();

        assertThat(withFive).isEqualTo(withOne);
    }

    @Test
    void 신청이_늘어도_보낸_신청_목록_조회_횟수는_늘지_않는다() {
        var applicant = applicantTeam("FC 일번");
        var caller = leaderOf(applicant);
        sendRequests(applicant, 1);
        var statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.setStatisticsEnabled(true);

        statistics.clear();
        assertThat(teamRequests(caller, applicant, "")).hasStatusOk();
        long withOne = statistics.getPrepareStatementCount();

        sendRequests(applicant, 4);
        statistics.clear();
        assertThat(teamRequests(caller, applicant, "")).hasStatusOk();
        long withFive = statistics.getPrepareStatementCount();

        assertThat(withFive).isEqualTo(withOne);
    }

    private void addApplicantsTo(MatchPost target, int count) {
        for (int i = 0; i < count; i++) {
            newRequest(target, applicantTeam("신청팀" + (seq + 1)));
        }
    }

    /** 서로 다른 주최 팀의 글마다 수락된 신청과 경기를 하나씩 만든다. */
    private void sendAcceptedRequests(Team applicant, int count) {
        for (int i = 0; i < count; i++) {
            var otherHost = applicantTeam("수락주최" + (seq + 1));
            var otherStadium = newStadium("수락구장" + seq, "서울 중구", 37.55 + seq * 0.0001, 126.97);
            var otherPost = newPost(otherHost, otherStadium, inHours(10 + seq));
            setRequestStatus(newRequest(otherPost, applicant), RequestStatus.ACCEPTED);
            newGame(otherPost, applicant);
        }
    }

    /** 서로 다른 주최 팀·구장의 글마다 신청 하나씩을 보낸다. */
    private void sendRequests(Team applicant, int count) {
        for (int i = 0; i < count; i++) {
            var otherHost = applicantTeam("주최팀" + (seq + 1));
            var otherStadium = newStadium("구장" + seq, "서울 중구", 37.55 + seq * 0.0001, 126.97);
            newRequest(newPost(otherHost, otherStadium, inHours(10 + seq)), applicant);
        }
    }
}
