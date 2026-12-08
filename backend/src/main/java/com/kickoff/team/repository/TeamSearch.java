package com.kickoff.team.repository;

import com.kickoff.team.domain.SkillLevel;

/** 팀 목록 조건. q는 이름이나 지역에 들어 있는 글자, region은 지역의 앞부분("서울 마포구"), formation은 고른 포메이션이다. */
public record TeamSearch(String q, String region, SkillLevel skillLevel, boolean openOnly, String formation, int page,
        int size) {
}
