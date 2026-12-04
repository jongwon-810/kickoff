package com.kickoff.post.repository;

import com.kickoff.post.domain.PostSort;
import com.kickoff.team.domain.SkillLevel;
import java.time.LocalDate;

/**
 * 목록 조건. date는 한국 시간 하루, region은 구장의 지역("서울 중구"), skillLevel은 주최 팀의 실력이다.
 * lat·lng는 함께 있거나 함께 없으며, 있으면 구장까지의 거리를 계산한다.
 */
public record PostSearch(LocalDate date, String region, SkillLevel skillLevel, PostSort sort, Double lat, Double lng,
        int page, int size) {

    public boolean hasOrigin() {
        return lat != null && lng != null;
    }
}
