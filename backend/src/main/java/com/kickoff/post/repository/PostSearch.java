package com.kickoff.post.repository;

import com.kickoff.post.domain.PostSort;
import com.kickoff.team.domain.SkillLevel;
import java.time.LocalDate;
import java.util.List;

/**
 * 목록 조건. date는 한국 시간 하루, region은 구장의 지역("서울 중구"), skillLevel은 주최 팀의 실력이다.
 * lat·lng는 함께 있거나 함께 없으며, 있으면 구장까지의 거리를 계산한다.
 * excludeTeamIds에 든 팀이 올린 글은 목록과 전체 개수에서 뺀다(우리 팀 글 숨기기). 없으면 빈 목록이다.
 */
public record PostSearch(LocalDate date, String region, SkillLevel skillLevel, PostSort sort, Double lat, Double lng,
        List<Long> excludeTeamIds, int page, int size) {

    public PostSearch {
        excludeTeamIds = excludeTeamIds == null ? List.of() : List.copyOf(excludeTeamIds);
    }

    public boolean hasOrigin() {
        return lat != null && lng != null;
    }
}
