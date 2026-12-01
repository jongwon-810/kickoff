package com.kickoff.team.dto;

import com.kickoff.team.domain.Regions;
import com.kickoff.team.domain.SkillLevel;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateTeamRequest(
        @NotNull @Size(min = 2, max = 20) String name,
        @NotNull String region,
        @NotNull SkillLevel skillLevel) {

    public CreateTeamRequest {
        name = name == null ? null : name.strip();
    }

    @AssertTrue
    boolean isRegionSupported() {
        return region == null || Regions.isSupported(region);
    }
}
