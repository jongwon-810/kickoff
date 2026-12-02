package com.kickoff.team.dto;

import com.kickoff.team.domain.Regions;
import com.kickoff.team.domain.SkillLevel;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Size;

/** 팀 정보 수정. 필드가 없거나 null이면 바꾸지 않는다. */
public record UpdateTeamRequest(
        @Size(min = 2, max = 20) String name,
        String region,
        SkillLevel skillLevel) {

    public UpdateTeamRequest {
        name = name == null ? null : name.strip();
    }

    @AssertTrue
    boolean isRegionSupported() {
        return region == null || Regions.isSupported(region);
    }
}
