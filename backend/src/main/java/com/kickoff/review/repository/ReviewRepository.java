package com.kickoff.review.repository;

import com.kickoff.review.domain.Review;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ReviewRepository extends JpaRepository<Review, Long> {

    /** 그 경기에서 그 팀이 쓴 평가. */
    Optional<Review> findByGameIdAndWriterTeamId(long gameId, long writerTeamId);

    /** 그 경기의 노쇼 신고. 경기당 한 건만 받으므로 있으면 하나다. */
    Optional<Review> findFirstByGameIdAndNoShowTrue(long gameId);

    /**
     * 신고 시각이 threshold 이전(정각 포함)이고 반박이 없는 신고의 예정 경기 id를 오래된 신고 순으로 읽는다.
     * 자동 확정이 건별로 경기를 잠그고 다시 확인한 뒤 처리한다.
     */
    @Query("""
            select r.game.id from Review r
            where r.noShow = true and r.disputedAt is null and r.createdAt <= :threshold
              and r.game.status = com.kickoff.game.domain.GameStatus.SCHEDULED
            order by r.createdAt, r.id""")
    List<Long> findAutoNoShowGameIds(Instant threshold, Pageable pageable);
}
