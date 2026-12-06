package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.request.service.RequestService;
import com.kickoff.stadium.domain.Stadium;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * 같은 요청을 동시에 쏟아 위반이 생기는지 센다. 시나리오마다 {@link #ROUNDS}번 반복하고, 위반 수와 걸린 시간을 한 줄로
 * 출력한다(단계별 측정표에 옮긴다). 위반은 데이터가 깨진 건수와, 규칙에 따른 거절이 아닌 실패(교착 등)의 수다.
 */
class RequestAcceptRaceTest extends RequestTestSupport {

    static final int ROUNDS = 20;

    @Autowired
    RequestService requestService;

    Stadium stadium;
    Instant start;

    @BeforeEach
    void 준비한다() {
        stadium = newStadium();
        start = inHours(48);
    }

    private long leader(String name) {
        return signup(name + "@example.com", name, "010" + String.format("%08d", Math.abs(name.hashCode()) % 100000000));
    }

    private Team team(String name, String code) {
        return newTeam(leader(name), name, "서울 마포구", SkillLevel.INTERMEDIATE, code);
    }

    private long leaderOf(Team team) {
        return teamMembers.findAll().stream().filter(m -> m.getTeam().getId().equals(team.getId()))
                .findFirst().orElseThrow().getMember().getId();
    }

    private void 라운드를_비운다() {
        games.deleteAll();
        matchRequests.deleteAll();
        matchPosts.deleteAll();
    }

    private static Instant plusMinutes(Instant base, long minutes) {
        return base.plus(Duration.ofMinutes(minutes));
    }

    private void report(String scenario, int violations, long nanos) {
        System.out.printf("[%s] 라운드=%d 위반=%d 시간=%dms%n", scenario, ROUNDS, violations, nanos / 1_000_000);
        assertThat(violations).isZero();
    }

    @Test
    @Disabled("3단계에서 켠다")
    void 같은_글의_여러_신청을_동시에_수락해도_경기는_하나다() throws Exception {
        var host = team("host", "HOST2345");
        long hostLeaderId = leaderOf(host);
        var applicants = new ArrayList<Team>();
        for (int i = 0; i < 5; i++) {
            applicants.add(team("applicant" + i, "APP" + i + "2345"));
        }
        int violations = 0;
        long nanos = 0;
        for (int round = 0; round < ROUNDS; round++) {
            라운드를_비운다();
            var post = newPost(host, stadium, start);
            var tasks = new ArrayList<Callable<Object>>();
            for (var applicant : applicants) {
                var request = newRequest(post, applicant);
                tasks.add(() -> requestService.accept(hostLeaderId, request.getId()));
            }
            long begin = System.nanoTime();
            var outcomes = race(tasks);
            nanos += System.nanoTime() - begin;
            violations += duplicateGames() + unexpectedFailures(outcomes);
        }
        report("같은 글 중복 수락", violations, nanos);
    }

    @Test
    @Disabled("3단계에서 켠다")
    void 같은_팀이_신청한_겹치는_두_글을_동시에_수락해도_하나만_확정된다() throws Exception {
        var hostA = team("hostA", "HOSA2345");
        var hostB = team("hostB", "HOSB2345");
        var applicant = team("applicant", "APPL2345");
        long leaderA = leaderOf(hostA);
        long leaderB = leaderOf(hostB);
        int violations = 0;
        long nanos = 0;
        for (int round = 0; round < ROUNDS; round++) {
            라운드를_비운다();
            var first = newRequest(newPost(hostA, stadium, start), applicant);
            var second = newRequest(newPost(hostB, stadium, plusMinutes(start, 30)), applicant);
            long begin = System.nanoTime();
            var outcomes = race(List.<Callable<Object>>of(
                    () -> requestService.accept(leaderA, first.getId()),
                    () -> requestService.accept(leaderB, second.getId())));
            nanos += System.nanoTime() - begin;
            violations += overlappingScheduledPairs() + unexpectedFailures(outcomes);
        }
        report("신청 팀 겹침", violations, nanos);
    }

    @Test
    @Disabled("3단계에서 켠다")
    void 같은_팀이_주최한_겹치는_두_글을_동시에_수락해도_하나만_확정된다() throws Exception {
        var host = team("host", "HOST2345");
        var applicantA = team("applicantA", "APPA2345");
        var applicantB = team("applicantB", "APPB2345");
        long hostLeaderId = leaderOf(host);
        int violations = 0;
        long nanos = 0;
        for (int round = 0; round < ROUNDS; round++) {
            라운드를_비운다();
            var first = newRequest(newPost(host, stadium, start), applicantA);
            var second = newRequest(newPost(host, stadium, plusMinutes(start, 30)), applicantB);
            long begin = System.nanoTime();
            var outcomes = race(List.<Callable<Object>>of(
                    () -> requestService.accept(hostLeaderId, first.getId()),
                    () -> requestService.accept(hostLeaderId, second.getId())));
            nanos += System.nanoTime() - begin;
            violations += overlappingScheduledPairs() + unexpectedFailures(outcomes);
        }
        report("주최 팀 겹침", violations, nanos);
    }

    @Test
    @Disabled("3단계에서 켠다")
    void 서로_상대_팀의_글을_동시에_수락해도_교착_없이_하나만_확정된다() throws Exception {
        var teamA = team("teamA", "TEAA2345");
        var teamB = team("teamB", "TEAB2345");
        long leaderA = leaderOf(teamA);
        long leaderB = leaderOf(teamB);
        int violations = 0;
        long nanos = 0;
        for (int round = 0; round < ROUNDS; round++) {
            라운드를_비운다();
            var onA = newRequest(newPost(teamA, stadium, start), teamB);
            var onB = newRequest(newPost(teamB, stadium, plusMinutes(start, 30)), teamA);
            long begin = System.nanoTime();
            var outcomes = race(List.<Callable<Object>>of(
                    () -> requestService.accept(leaderA, onA.getId()),
                    () -> requestService.accept(leaderB, onB.getId())));
            nanos += System.nanoTime() - begin;
            violations += overlappingScheduledPairs() + unexpectedFailures(outcomes);
        }
        report("서로 상대 팀 글 수락", violations, nanos);
    }
}
