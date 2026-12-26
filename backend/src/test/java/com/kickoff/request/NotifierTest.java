package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.game.domain.Game;
import com.kickoff.notification.domain.Notification;
import com.kickoff.notification.service.Notifier;
import com.kickoff.team.domain.TeamRole;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.support.TransactionTemplate;

/** 사건마다 누가 받고, 어떤 문구와 링크가 남는지(알림 설계 5장의 표). */
class NotifierTest extends GameTestBase {

    /** 12/24(목) 19:00 한국 시간. */
    static final Instant MATCH_AT = Instant.parse("2026-12-24T10:00:00Z");

    @Autowired
    Notifier notifier;

    /** 트랜잭션 안에서 경기를 다시 읽어 부른다(Notifier는 원래 동작의 트랜잭션 안에서만 쓴다). */
    void inTx(Game game, Consumer<Game> action) {
        new TransactionTemplate(transactionManager).executeWithoutResult(status -> action.accept(reload(game)));
    }

    Map<Long, List<Notification>> byMember() {
        return notifications.findAll().stream().collect(Collectors.groupingBy(Notification::getMemberId));
    }

    String messageOf(long memberId) {
        var list = byMember().get(memberId);
        assertThat(list).hasSize(1);
        return list.get(0).getMessage();
    }

    @Test
    void 경기_확정은_두_팀_모두에게_가고_행동한_사람은_빠진다() {
        var game = game(MATCH_AT);
        inTx(game, g -> notifier.gameConfirmed(g, homeLeaderId));

        assertThat(byMember().keySet())
                .containsExactlyInAnyOrder(homeManagerId, homeMemberId, awayLeaderId, awayManagerId);
        assertThat(messageOf(awayLeaderId)).isEqualTo("12/24(목) 19:00 손기정체육공원, FC 홈과 경기가 잡혔어요");
        assertThat(messageOf(homeMemberId)).isEqualTo("12/24(목) 19:00 손기정체육공원, FC 원정과 경기가 잡혔어요");
        assertThat(byMember().get(awayLeaderId).get(0).getLink()).isEqualTo("/games/" + game.getId());
    }

    @Test
    void 스코어_제안은_상대_팀_팀장_운영진만_받는다() {
        var game = game(MATCH_AT);
        setGameResult(game, com.kickoff.game.domain.ResultStatus.PROPOSED, 3, 2, home, MATCH_AT.plusSeconds(9000));
        inTx(game, g -> notifier.resultProposed(g, g.getHomeTeam(), homeLeaderId));

        assertThat(byMember().keySet()).containsExactlyInAnyOrder(awayLeaderId, awayManagerId);
        assertThat(messageOf(awayManagerId))
                .isEqualTo("FC 홈이 스코어를 입력했어요. 확인해 주세요\nFC 원정 2 : 3 FC 홈");
    }

    @Test
    void 원정_팀이_스코어를_제안하면_홈_팀_점수를_앞에_쓴다() {
        var game = game(MATCH_AT);
        setGameResult(game, com.kickoff.game.domain.ResultStatus.PROPOSED, 3, 2, away, MATCH_AT.plusSeconds(9000));
        inTx(game, g -> notifier.resultProposed(g, g.getAwayTeam(), awayLeaderId));

        assertThat(messageOf(homeLeaderId))
                .isEqualTo("FC 원정이 스코어를 입력했어요. 확인해 주세요\nFC 홈 3 : 2 FC 원정");
    }

    @Test
    void 취소는_취소한_팀_문구가_다르다() {
        var game = game(MATCH_AT);
        inTx(game, g -> notifier.gameCanceled(g, g.getHomeTeam(), homeLeaderId));

        assertThat(messageOf(homeManagerId)).isEqualTo("우리 팀이 12/24(목) 19:00 FC 원정전을 취소했어요");
        assertThat(messageOf(awayLeaderId)).isEqualTo("FC 홈이 12/24(목) 19:00 경기를 취소했어요");
    }

    @Test
    void 두_팀에_다_속한_회원은_한_번만_받는다() {
        addMember(away, homeManagerId, TeamRole.MEMBER);
        var game = game(MATCH_AT);
        inTx(game, g -> notifier.gameConfirmed(g, homeLeaderId));

        assertThat(byMember().get(homeManagerId)).hasSize(1);
    }

    @Test
    void 자동_확정은_두_팀_모두가_받는다() {
        var game = game(MATCH_AT);
        setGameResult(game, com.kickoff.game.domain.ResultStatus.CONFIRMED, 3, 2, home, MATCH_AT.plusSeconds(9000));
        inTx(game, g -> notifier.resultConfirmed(g, null));

        assertThat(byMember().keySet()).containsExactlyInAnyOrder(homeLeaderId, homeManagerId, homeMemberId,
                awayLeaderId, awayManagerId);
        assertThat(messageOf(homeLeaderId)).isEqualTo("FC 원정전 결과가 3:2로 확정됐어요");
        assertThat(messageOf(awayLeaderId)).isEqualTo("FC 홈전 결과가 2:3으로 확정됐어요");
    }

    @Test
    void 신청이_들어오면_글_팀_팀장_운영진만_받는다() {
        var post = newPost(home, stadium, MATCH_AT);
        var request = newRequest(post, away);
        new TransactionTemplate(transactionManager).executeWithoutResult(status ->
                notifier.requestReceived(matchRequests.findById(request.getId()).orElseThrow(), awayLeaderId));

        assertThat(byMember().keySet()).containsExactlyInAnyOrder(homeLeaderId, homeManagerId);
        assertThat(messageOf(homeLeaderId)).isEqualTo("FC 원정이 12/24(목) 19:00 경기에 신청했어요");
        assertThat(byMember().get(homeLeaderId).get(0).getLink()).isEqualTo("/requests?post=" + post.getId());
    }

    @Test
    void 받은_뒤_팀_이름이_바뀌어도_문구는_그대로다() {
        var game = game(MATCH_AT);
        inTx(game, g -> notifier.gameConfirmed(g, homeLeaderId));
        jdbc.update("update team set name = ? where id = ?", "FC 새이름", away.getId());

        assertThat(messageOf(homeMemberId)).contains("FC 원정과");
    }

    @Test
    void 트랜잭션_밖에서_부르면_실패한다() {
        var game = game(MATCH_AT);
        assertThatThrownBy(() -> notifier.gameConfirmed(game, homeLeaderId))
                .isInstanceOf(IllegalTransactionStateException.class);
    }
}
