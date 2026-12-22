package com.kickoff.global.schedule;

import com.kickoff.game.repository.GameRepository;
import com.kickoff.game.service.GameService;
import com.kickoff.notification.service.NotificationJobs;
import com.kickoff.post.repository.MatchPostRepository;
import com.kickoff.post.service.PostExpiryService;
import com.kickoff.review.domain.Review;
import com.kickoff.review.repository.ReviewRepository;
import java.time.Clock;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 시간이 지나서 생기는 일을 처리하는 주기 작업: 72시간 응답 없는 스코어의 자동 확정, 72시간 반박 없는 노쇼 신고의
 * 확정, 시작 시각이 지난 모집글의 마감, 경기 전날·평가 마감 알림, 30일 지난 알림 정리.
 * 처리할 id만 모아 건별로 서비스를 부른다(건마다 별도 트랜잭션, 잠근 뒤 다시 확인). 한 건이 실패해도 로그만 남기고
 * 다음 건으로 간다. 한 번에 각각 BATCH_SIZE건까지만 처리하고 나머지는 다음 실행이 맡는다.
 */
@Component
public class MaintenanceScheduler {

    static final int BATCH_SIZE = 100;

    private static final Logger log = LoggerFactory.getLogger(MaintenanceScheduler.class);

    private final GameRepository games;
    private final ReviewRepository reviews;
    private final GameService gameService;
    private final MatchPostRepository posts;
    private final PostExpiryService postExpiry;
    private final NotificationJobs notificationJobs;
    private final Clock clock;

    public MaintenanceScheduler(GameRepository games, ReviewRepository reviews, GameService gameService,
            MatchPostRepository posts, PostExpiryService postExpiry, NotificationJobs notificationJobs, Clock clock) {
        this.games = games;
        this.reviews = reviews;
        this.gameService = gameService;
        this.posts = posts;
        this.postExpiry = postExpiry;
        this.notificationJobs = notificationJobs;
        this.clock = clock;
    }

    /**
     * 한 번 실행한 결과: 스코어를 자동 확정한 경기 수, 만료한 글 수, 노쇼로 확정한 경기 수, 전날 알림을 만든 경기 수,
     * 평가 마감 알림을 받은 팀 수, 지운 알림 수.
     */
    public record Result(int confirmed, int expired, int noShows, int eves, int reviewDues, int deletedNotifications) {
    }

    /** 이전 실행이 끝난 뒤 간격(기본 5분)만큼 기다렸다가 다시 실행한다(app.maintenance.interval, ISO-8601). */
    @Scheduled(fixedDelayString = "${app.maintenance.interval:PT5M}")
    public void run() {
        runOnce();
    }

    public Result runOnce() {
        var now = clock.instant();
        int confirmed = 0;
        var gameIds = games.findAutoConfirmIds(now.minus(GameService.AUTO_CONFIRM_AFTER), PageRequest.of(0, BATCH_SIZE));
        for (long gameId : gameIds) {
            try {
                if (gameService.autoConfirm(gameId)) {
                    confirmed++;
                }
            } catch (RuntimeException e) {
                log.warn("경기 {}의 자동 확정에 실패했습니다.", gameId, e);
            }
        }
        int noShows = 0;
        var noShowGameIds = reviews.findAutoNoShowGameIds(now.minus(Review.DISPUTE_PERIOD),
                PageRequest.of(0, BATCH_SIZE));
        for (long gameId : noShowGameIds) {
            try {
                if (gameService.autoNoShow(gameId)) {
                    noShows++;
                }
            } catch (RuntimeException e) {
                log.warn("경기 {}의 노쇼 확정에 실패했습니다.", gameId, e);
            }
        }
        int expired = 0;
        var postIds = posts.findExpiredOpenIds(now, PageRequest.of(0, BATCH_SIZE));
        for (long postId : postIds) {
            try {
                if (postExpiry.expire(postId)) {
                    expired++;
                }
            } catch (RuntimeException e) {
                log.warn("모집글 {}의 만료 처리에 실패했습니다.", postId, e);
            }
        }
        int eves = 0;
        for (long gameId : games.findEveCandidateIds(now, NotificationJobs.eveWindowEnd(now),
                PageRequest.of(0, BATCH_SIZE))) {
            try {
                if (notificationJobs.sendEve(gameId)) {
                    eves++;
                }
            } catch (RuntimeException e) {
                log.warn("경기 {}의 전날 알림에 실패했습니다.", gameId, e);
            }
        }
        int reviewDues = 0;
        // 종료 후 2일 ~ 3일(평가 기간 끝) 사이의 경기. 평가 기간 끝 경계는 NotificationJobs가 다시 확인한다.
        var dueTo = now.minus(NotificationJobs.REVIEW_DUE_AFTER);
        for (long gameId : games.findReviewDueCandidateIds(now.minus(Duration.ofDays(3)), dueTo,
                PageRequest.of(0, BATCH_SIZE))) {
            try {
                reviewDues += notificationJobs.sendReviewDue(gameId);
            } catch (RuntimeException e) {
                log.warn("경기 {}의 평가 마감 알림에 실패했습니다.", gameId, e);
            }
        }
        int deleted = 0;
        try {
            deleted = notificationJobs.deleteOld();
        } catch (RuntimeException e) {
            log.warn("지난 알림을 지우지 못했습니다.", e);
        }
        return new Result(confirmed, expired, noShows, eves, reviewDues, deleted);
    }
}
