package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.game.domain.GameStatus;
import com.kickoff.game.domain.ResultStatus;
import com.kickoff.team.domain.Team;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.dao.DataIntegrityViolationException;

class GameRepositoryTest extends RequestTestSupport {

    Team home;
    Team away;
    Instant start;

    @BeforeEach
    void 팀을_준비한다() {
        home = newTeam(signup("kim@example.com", "김팀장", "01012345678"), "ABCD2345");
        away = newTeam(signup("lee@example.com", "이팀장", "01099998888"), "WXYZ2345");
        start = inHours(48);
    }

    private static Instant plusMinutes(Instant base, long minutes) {
        return base.plus(Duration.ofMinutes(minutes));
    }

    @Test
    void 경기를_저장하고_다시_읽으면_홈_원정_시각이_같고_종료는_시작_120분_뒤다() {
        var post = newPost(home, newStadium(), start);

        var saved = newGame(post, away);

        var found = games.findById(saved.getId()).orElseThrow();
        assertThat(found.getPost().getId()).isEqualTo(post.getId());
        assertThat(found.getHomeTeam().getId()).isEqualTo(home.getId());
        assertThat(found.getAwayTeam().getId()).isEqualTo(away.getId());
        assertThat(found.getMatchAt()).isEqualTo(start);
        assertThat(found.getEndAt()).isEqualTo(plusMinutes(start, 120));
        assertThat(found.getStatus()).isEqualTo(GameStatus.SCHEDULED);
        assertThat(found.getCreatedAt()).isNotNull();
        assertThat(found.getResultStatus()).isEqualTo(ResultStatus.NONE);
        assertThat(found.getHomeScore()).isNull();
        assertThat(found.getAwayScore()).isNull();
        assertThat(found.getResultProposedBy()).isNull();
        assertThat(found.getResultProposedAt()).isNull();
        assertThat(found.getCanceledBy()).isNull();
        assertThat(found.getCanceledAt()).isNull();
    }

    @Test
    void 겹치는_구간이면_홈과_원정_어느_쪽_팀으로도_true() {
        newGame(newPost(home, newStadium(), start), away);

        var from = plusMinutes(start, 60);
        var to = plusMinutes(start, 180);
        assertThat(games.existsOverlapping(home.getId(), from, to)).isTrue();
        assertThat(games.existsOverlapping(away.getId(), from, to)).isTrue();
    }

    @Test
    void 맞닿는_구간은_겹치지_않는다() {
        newGame(newPost(home, newStadium(), start), away);

        assertThat(games.existsOverlapping(home.getId(), plusMinutes(start, -120), start)).isFalse();
        assertThat(games.existsOverlapping(home.getId(), plusMinutes(start, 120), plusMinutes(start, 240)))
                .isFalse();
        assertThat(games.existsOverlapping(away.getId(), plusMinutes(start, 120), plusMinutes(start, 240)))
                .isFalse();
    }

    @ParameterizedTest
    @EnumSource(value = GameStatus.class, names = {"FINISHED", "CANCELED", "NO_SHOW"})
    void 예정이_아닌_경기는_세지_않는다(GameStatus status) {
        var game = newGame(newPost(home, newStadium(), start), away);
        setGameStatus(game, status);

        assertThat(games.existsOverlapping(home.getId(), plusMinutes(start, 60), plusMinutes(start, 180)))
                .isFalse();
    }

    @Test
    void 다른_팀의_경기는_세지_않는다() {
        var other = newTeam(signup("park@example.com", "박팀장", "01055556666"), "QRST2345");
        newGame(newPost(home, newStadium(), start), away);

        assertThat(games.existsOverlapping(other.getId(), plusMinutes(start, 60), plusMinutes(start, 180)))
                .isFalse();
    }

    @Test
    void 예정_경기와_경기_존재를_구분한다() {
        var game = newGame(newPost(home, newStadium(), start), away);

        assertThat(games.existsScheduledByTeamId(home.getId())).isTrue();
        assertThat(games.existsScheduledByTeamId(away.getId())).isTrue();

        setGameStatus(game, GameStatus.FINISHED);

        assertThat(games.existsScheduledByTeamId(home.getId())).isFalse();
        assertThat(games.existsByTeamId(home.getId())).isTrue();
        assertThat(games.existsByTeamId(away.getId())).isTrue();
    }

    @Test
    void 경기가_없는_팀은_경기_존재가_false다() {
        assertThat(games.existsByTeamId(home.getId())).isFalse();
        assertThat(games.existsScheduledByTeamId(home.getId())).isFalse();
    }

    @Test
    void 같은_글에_경기를_둘_저장하면_DataIntegrityViolationException() {
        var post = newPost(home, newStadium(), start);
        var other = newTeam(signup("park@example.com", "박팀장", "01055556666"), "QRST2345");
        games.saveAndFlush(new com.kickoff.game.domain.Game(post, away));

        assertThatThrownBy(() -> games.saveAndFlush(new com.kickoff.game.domain.Game(post, other)))
                .isInstanceOf(DataIntegrityViolationException.class);
    }
}
