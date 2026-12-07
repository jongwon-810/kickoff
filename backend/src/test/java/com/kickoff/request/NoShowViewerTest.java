package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.Game;
import com.kickoff.game.domain.ResultStatus;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 경기 상세의 viewer.canReportNoShow·canDisputeNoShow·canPropose·canReview와 noShowReport. */
class NoShowViewerTest extends NoShowTestBase {

    private MvcTestResult detail(Game game, Long caller) {
        var result = get("/api/v1/games/" + game.getId(), caller);
        assertThat(result).hasStatusOk();
        return result;
    }

    private void assertViewer(Game game, Long caller, boolean canReport, boolean canDispute, boolean canPropose,
            boolean canReview) {
        var result = detail(game, caller);
        assertThat(result).bodyJson().extractingPath("$.viewer.canReportNoShow").isEqualTo(canReport);
        assertThat(result).bodyJson().extractingPath("$.viewer.canDisputeNoShow").isEqualTo(canDispute);
        assertThat(result).bodyJson().extractingPath("$.viewer.canPropose").isEqualTo(canPropose);
        assertThat(result).bodyJson().extractingPath("$.viewer.canReview").isEqualTo(canReview);
    }

    @Test
    void 시작_전에는_신고할_수_없고_시작_정각부터_팀장만_신고할_수_있으며_신고_정보는_없다() {
        var game = game(START);

        clock.set(START.minusSeconds(1));
        assertViewer(game, homeLeaderId, false, false, false, false);

        clock.set(START);
        assertViewer(game, homeLeaderId, true, false, false, false);
        assertViewer(game, awayLeaderId, true, false, false, false);
        assertViewer(game, homeManagerId, false, false, false, false);
        assertViewer(game, homeMemberId, false, false, false, false);
        assertThat(detail(game, homeLeaderId)).bodyJson().extractingPath("$.noShowReport").isNull();
    }

    @Test
    void 스코어가_제안된_경기와_7일이_지난_경기는_신고할_수_없다() {
        var proposed = game(START);
        setGameResult(proposed, ResultStatus.PROPOSED, 2, 1, home, END);
        clock.set(END);
        // 스코어가 제안된 경기도 평가는 쓸 수 있다(평가는 스코어 확정을 기다리지 않는다).
        assertViewer(proposed, awayLeaderId, false, false, false, true);

        var old = game(START.plusSeconds(86400L * 30));
        clock.set(old.getMatchAt().plusSeconds(86400L * 7));
        // 평가 기간(종료 후 3일)도 지났다. 스코어는 낼 수 있다.
        assertViewer(old, homeLeaderId, false, false, true, false);
    }

    @Test
    void 신고_대기_중에는_신고받은_팀만_반박할_수_있고_스코어와_평가는_막힌다() {
        var game = game(START);
        reportedByHome(game);
        clock.set(END);

        // 신고한 팀: 신고도 반박도 평가도 스코어도 못 한다. 평가는 신고로 이미 썼다.
        assertViewer(game, homeLeaderId, false, false, false, false);
        // 신고받은 팀: 반박만 할 수 있다.
        assertViewer(game, awayLeaderId, false, true, false, false);
        assertViewer(game, awayManagerId, false, false, false, false);

        var result = detail(game, awayLeaderId);
        assertThat(result).bodyJson().extractingPath("$.noShowReport.reportedByTeamId")
                .isEqualTo(home.getId().intValue());
        assertThat(result).bodyJson().extractingPath("$.noShowReport.disputedAt").isNull();
        assertThat(result).bodyJson().extractingPath("$.noShowReport.disputeDeadline").asString()
                .startsWith("2026-12-13T00:30");
    }

    @Test
    void 반박_기간이_지나면_자동_처리_전이라도_반박할_수_없다() {
        var game = game(START);
        reportedByHome(game);

        clock.set(REPORTED.plus(DISPUTE));

        assertViewer(game, awayLeaderId, false, false, false, false);
    }

    @Test
    void 반박한_뒤에는_스코어를_낼_수_있고_신고받은_팀은_평가할_수_있다() {
        var game = game(START);
        reportedByHome(game);
        clock.set(REPORTED.plusSeconds(60));
        assertThat(dispute(game, awayLeaderId)).hasStatusOk();
        clock.set(END);

        assertViewer(game, homeLeaderId, false, false, true, false);
        assertViewer(game, awayLeaderId, false, false, true, true);
        assertThat(detail(game, awayLeaderId)).bodyJson().extractingPath("$.noShowReport.disputedAt").isNotNull();
    }
}
