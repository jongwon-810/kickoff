package com.kickoff.stadium.repository;

import com.kickoff.stadium.domain.Stadium;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface StadiumRepository extends JpaRepository<Stadium, Long> {

    /**
     * 이름이나 주소가 pattern과 맞는 구장. 이름 순, 같으면 id 순이다.
     * pattern의 이스케이프 문자는 '!'이다(StadiumService.escapeLike). 백슬래시는 HQL 문자열에서 뜻이 모호해 쓰지 않는다.
     */
    @Query("select s from Stadium s where s.name like :pattern escape '!' or s.address like :pattern escape '!'"
            + " order by s.name, s.id")
    Page<Stadium> search(String pattern, Pageable pageable);
}
