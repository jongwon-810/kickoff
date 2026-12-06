package com.kickoff.review.repository;

import com.kickoff.review.domain.Review;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ReviewRepository extends JpaRepository<Review, Long> {

    /** 그 경기에서 그 팀이 쓴 평가. */
    Optional<Review> findByGameIdAndWriterTeamId(long gameId, long writerTeamId);
}
