package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.GameStatus;
import com.kickoff.game.domain.ResultStatus;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import jakarta.persistence.EntityManagerFactory;
import java.util.LinkedHashMap;
import java.util.Map;
import org.hibernate.SessionFactory;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * 목록 API의 쿼리 수가 데이터 수에 따라 늘지 않는지(N+1이 없는지) 한곳에서 확인한다.
 * 글·신청·경기·알림이 1건씩일 때와 10건씩일 때의 쿼리 수를 비교한다. 연관(상대 팀, 구장)은 건마다 다르게 만든다.
 * 같은 팀이면 영속성 컨텍스트에서 다시 쓰여 N+1이 가려지기 때문이다.
 * 한 페이지가 가득 차면 전체 개수를 세는 쿼리가 하나 늘어나므로(N+1이 아니다), 가득 차지 않게 50건씩 읽는다.
 */
class ListQueryCountTest extends GameTestBase {

    @Autowired
    EntityManagerFactory entityManagerFactory;

    @Test
    void 목록의_쿼리_수는_건수와_관계없이_같다() {
        addOneOfEach(0);
        var one = countAll(1);
        for (int i = 1; i < 10; i++) {
            addOneOfEach(i);
        }
        var ten = countAll(10);

        System.out.println("\n[목록 쿼리 수]\n| API | 1건 | 10건 |");
        one.forEach((uri, count) -> System.out.printf("| %s | %d | %d |%n", uri, count, ten.get(uri)));
        assertThat(ten).isEqualTo(one);
    }

    /** 상대 팀과 구장을 새로 만들고, 홈 팀 기준의 글·받은 신청·보낸 신청·예정 경기·지난 경기·알림을 하나씩 더한다. */
    private void addOneOfEach(int i) {
        long leader = signup("rival" + i + "@example.com", "상대" + i, "01000000000");
        Team rival = newTeam(leader, "상대 " + i, "서울 중구", SkillLevel.BEGINNER, "RIVAL22" + (char) ('A' + i));
        // 홈 팀장이 속한 팀도 늘려 내 팀 목록을 함께 본다.
        addMember(rival, homeLeaderId, com.kickoff.team.domain.TeamRole.MEMBER);
        var place = newStadium("구장" + i, "서울 중구", 37.55 + i * 0.001, 126.97);

        newRequest(newPost(home, place, inHours(48 + i)), rival);
        newRequest(newPost(rival, place, inHours(72 + i)), home);

        // 수락된 신청은 경기 번호를 더 읽으므로 1건일 때도 넣어 둔다.
        var accepted = newPost(home, place, inHours(200 + i * 3));
        setPostStatus(accepted, "CLOSED");
        var request = newRequest(accepted, rival);
        jdbc.update("update match_request set status = 'ACCEPTED' where id = ?", request.getId());
        newGame(accepted, rival);

        var played = newGame(newPost(home, place, inHours(-200 - i * 3)), rival);
        setGameResult(played, ResultStatus.CONFIRMED, 2, 1, home, inHours(-190));
        setGameStatus(played, GameStatus.FINISHED);

        jdbc.update("insert into notification (member_id, type, message, link, created_at)"
                + " values (?, 'GAME_EVE', '알림', '/games/1', now(6))", homeLeaderId);
    }

    private Map<String, Long> countAll(int expectedItems) {
        String team = "/api/v1/teams/" + home.getId();
        var counts = new LinkedHashMap<String, Long>();
        // 이름과 주소, 최소 건수. 쿼리 수가 같아도 목록이 비어 있으면 뜻이 없으므로 건수를 함께 본다.
        count(counts, "모집글 목록", "/api/v1/posts?size=50", expectedItems);
        count(counts, "모집글 목록(거리순)", "/api/v1/posts?sort=DISTANCE&lat=37.55&lng=126.97&size=50", expectedItems);
        count(counts, "우리 팀 글", team + "/posts?size=50", expectedItems);
        count(counts, "보낸 신청", team + "/requests?size=50", expectedItems);
        count(counts, "받은 신청", team + "/requests/received?size=50", expectedItems);
        count(counts, "예정 경기", team + "/games?scope=ACTIVE&size=50", expectedItems);
        count(counts, "지난 경기", team + "/games?scope=PAST&size=50", expectedItems);
        count(counts, "팀 목록", "/api/v1/teams?size=50", expectedItems);
        count(counts, "내 팀", "/api/v1/members/me/teams", 0);
        count(counts, "알림", "/api/v1/notifications?size=50", expectedItems);
        return counts;
    }

    private void count(Map<String, Long> counts, String name, String uri, int minItems) {
        var statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        boolean wasEnabled = statistics.isStatisticsEnabled();
        statistics.setStatisticsEnabled(true);
        try {
            statistics.clear();
            var result = get(uri, homeLeaderId);
            counts.put(name, statistics.getPrepareStatementCount());
            assertThat(result).as(name).hasStatusOk();
            if (minItems > 0) {
                assertThat(result).as(name).bodyJson().extractingPath("$.totalElements").asNumber()
                        .satisfies(total -> assertThat(total.intValue()).isGreaterThanOrEqualTo(minItems));
            }
        } finally {
            statistics.setStatisticsEnabled(wasEnabled);
        }
    }
}
