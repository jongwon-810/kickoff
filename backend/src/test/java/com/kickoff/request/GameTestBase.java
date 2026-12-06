package com.kickoff.request;

import com.kickoff.game.domain.Game;
import com.kickoff.post.domain.MatchPost;
import com.kickoff.stadium.domain.Stadium;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamRole;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.http.HttpMethod;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 경기 테스트의 공통 준비: 홈·원정 두 팀(팀장·운영진·멤버)과 남, 구장. */
abstract class GameTestBase extends RequestTestSupport {

    long homeLeaderId;
    long homeManagerId;
    long homeMemberId;
    long awayLeaderId;
    long awayManagerId;
    long outsiderId;
    Team home;
    Team away;
    Stadium stadium;

    @BeforeEach
    void 두_팀을_준비한다() {
        homeLeaderId = signup("home@example.com", "홈팀장", "01011112222");
        homeManagerId = signup("homem@example.com", "홈운영", "01011113333");
        homeMemberId = signup("homemem@example.com", "홈멤버", "01011114444");
        awayLeaderId = signup("away@example.com", "원정팀장", "01055556666");
        awayManagerId = signup("awaym@example.com", "원정운영", "01055557777");
        outsiderId = signup("out@example.com", "남", "01099990000");
        home = newTeam(homeLeaderId, "FC 홈", "서울 중구", SkillLevel.ADVANCED, "HOME2345");
        addMember(home, homeManagerId, TeamRole.MANAGER);
        addMember(home, homeMemberId, TeamRole.MEMBER);
        away = newTeam(awayLeaderId, "FC 원정", "서울 마포구", SkillLevel.INTERMEDIATE, "AWAY2345");
        addMember(away, awayManagerId, TeamRole.MANAGER);
        stadium = newStadium();
    }

    /** 홈 팀이 주최한 글에서 원정 팀과 확정된 경기(진행 시간 120분). 시작이 과거여도 만들 수 있다. */
    Game game(Instant start) {
        return newGame(newPost(home, stadium, start), away);
    }

    MvcTestResult get(String uri, Long caller) {
        return call(HttpMethod.GET, uri, caller, null);
    }

    MvcTestResult post(String uri, Long caller) {
        return call(HttpMethod.POST, uri, caller, null);
    }

    MvcTestResult post(String uri, Long caller, String body) {
        return call(HttpMethod.POST, uri, caller, body);
    }
}
