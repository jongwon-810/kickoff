package com.kickoff.notification.service;

import com.kickoff.game.domain.GameStatus;
import com.kickoff.game.repository.GameRepository;
import com.kickoff.notification.repository.NotificationRepository;
import com.kickoff.review.repository.ReviewRepository;
import com.kickoff.team.domain.Team;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalTime;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 시각이 되어 만드는 알림(알림 설계 5장, 7.3). 주기 작업이 후보 id를 모아 건마다 부른다. 건마다 경기 행을 잠근 뒤
 * 다시 확인하고 dedupe 키로 이미 만들었는지 보므로, 같은 경기를 두 번 처리하거나 서버가 둘이어도 한 번만 만든다.
 */
@Service
public class NotificationJobs {

    /** 경기 전날 알림 시각(한국 시간). */
    static final LocalTime EVE_TIME = LocalTime.of(20, 0);
    /** 평가 마감 알림: 경기 종료 후 이만큼 지나면(평가 기간 3일 중 마지막 하루). */
    public static final Duration REVIEW_DUE_AFTER = Duration.ofDays(2);
    public static final Duration KEEP = Duration.ofDays(30);

    private final GameRepository games;
    private final ReviewRepository reviews;
    private final NotificationRepository notifications;
    private final Notifier notifier;
    private final Clock clock;

    public NotificationJobs(GameRepository games, ReviewRepository reviews, NotificationRepository notifications,
            Notifier notifier, Clock clock) {
        this.games = games;
        this.reviews = reviews;
        this.notifications = notifications;
        this.notifier = notifier;
        this.clock = clock;
    }

    /** 한국 시간으로 경기 날짜 하루 전 20:00. */
    public static Instant eveAt(Instant matchAt) {
        var day = matchAt.atZone(NotificationText.SEOUL).toLocalDate().minusDays(1);
        return day.atTime(EVE_TIME).atZone(NotificationText.SEOUL).toInstant();
    }

    /**
     * 전날 20:00이 지났고 아직 시작 전인 예정 경기에 전날 알림을 만든다. 20:00 뒤에 확정된 경기는 방금 "경기 확정"을
     * 받았으므로 보내지 않는다. 만들었으면 true.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public boolean sendEve(long gameId) {
        var game = games.findByIdForUpdate(gameId).orElse(null);
        if (game == null || game.getStatus() != GameStatus.SCHEDULED) {
            return false;
        }
        var now = clock.instant();
        var eve = eveAt(game.getMatchAt());
        if (now.isBefore(eve) || !now.isBefore(game.getMatchAt()) || !game.getCreatedAt().isBefore(eve)) {
            return false;
        }
        return notifier.gameEve(game);
    }

    /**
     * 평가 기간의 마지막 하루에, 아직 평가도 노쇼 신고도 하지 않은 팀의 팀장·운영진에게 알린다. 알림을 만든 팀 수.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public int sendReviewDue(long gameId) {
        var game = games.findByIdForUpdate(gameId).orElse(null);
        if (game == null || game.getStatus() == GameStatus.CANCELED || game.getStatus() == GameStatus.NO_SHOW) {
            return 0;
        }
        var now = clock.instant();
        if (now.isBefore(game.getEndAt().plus(REVIEW_DUE_AFTER)) || game.isReviewPeriodOver(now)) {
            return 0;
        }
        int sent = 0;
        for (Team team : new Team[] {game.getHomeTeam(), game.getAwayTeam()}) {
            if (reviews.findByGameIdAndWriterTeamId(game.getId(), team.getId()).isEmpty()
                    && notifier.reviewDue(game, team)) {
                sent++;
            }
        }
        return sent;
    }

    /** 30일이 지난 알림을 지우고 지운 건수를 돌려준다. */
    public int deleteOld() {
        return notifications.deleteCreatedBefore(clock.instant().minus(KEEP));
    }

    /** 전날 알림 후보의 시작 시각 상한. 전날 20:00은 시작 28시간 전(자정 직전 경기)보다 이르지 않다. */
    public static Instant eveWindowEnd(Instant now) {
        return now.plus(Duration.ofHours(28));
    }
}
