package com.kickoff.global.schedule;

import com.kickoff.game.repository.GameRepository;
import com.kickoff.game.service.GameService;
import com.kickoff.post.repository.MatchPostRepository;
import com.kickoff.post.service.PostExpiryService;
import com.kickoff.review.domain.Review;
import com.kickoff.review.repository.ReviewRepository;
import java.time.Clock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 시간이 지나서 생기는 일을 처리하는 주기 작업: 72시간 응답 없는 스코어의 자동 확정, 72시간 반박 없는 노쇼 신고의
 * 확정, 시작 시각이 지난 모집글의 마감.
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
    private final Clock clock;

    public MaintenanceScheduler(GameRepository games, ReviewRepository reviews, GameService gameService,
            MatchPostRepository posts, PostExpiryService postExpiry, Clock clock) {
        this.games = games;
        this.reviews = reviews;
        this.gameService = gameService;
        this.posts = posts;
        this.postExpiry = postExpiry;
        this.clock = clock;
    }

    /** 한 번 실행한 결과: 스코어를 자동 확정한 경기 수, 만료한 글 수, 노쇼로 확정한 경기 수. */
    public record Result(int confirmed, int expired, int noShows) {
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
        return new Result(confirmed, expired, noShows);
    }
}
