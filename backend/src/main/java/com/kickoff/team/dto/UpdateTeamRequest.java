package com.kickoff.team.dto;

import com.kickoff.team.domain.Formations;
import com.kickoff.team.domain.PlayTime;
import com.kickoff.team.domain.Regions;
import com.kickoff.team.domain.SkillLevel;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Size;
import java.time.DayOfWeek;
import java.util.List;

/**
 * 팀 정보 수정. 필드가 없거나 null이면 바꾸지 않고, 빈 목록이나 빈 소개는 비운다.
 * 포메이션은 경기 방식마다 2개까지이고 먼저 오는 것이 대표다.
 */
public record UpdateTeamRequest(
        @Size(min = 2, max = 20) String name,
        String region,
        SkillLevel skillLevel,
        @Size(max = 80) String intro,
        List<String> formationsEleven,
        List<String> formationsSix,
        List<DayOfWeek> playDays,
        List<PlayTime> playTimes) {

    public UpdateTeamRequest {
        name = name == null ? null : name.strip();
    }

    /** 이름·지역·실력만 바꾸는 요청. */
    public UpdateTeamRequest(String name, String region, SkillLevel skillLevel) {
        this(name, region, skillLevel, null, null, null, null, null);
    }

    @AssertTrue
    boolean isRegionSupported() {
        return region == null || Regions.isSupported(region);
    }

    @AssertTrue
    boolean isFormationsSupported() {
        return Formations.isValid(formationsEleven, Formations.ELEVEN) && Formations.isValid(formationsSix, Formations.SIX);
    }

    @AssertTrue
    boolean isPlayDaysAndTimesDistinct() {
        return (playDays == null || playDays.stream().distinct().count() == playDays.size())
                && (playTimes == null || playTimes.stream().distinct().count() == playTimes.size());
    }

    @AssertTrue
    boolean isNoNullEntries() {
        return (playDays == null || !playDays.contains(null)) && (playTimes == null || !playTimes.contains(null))
                && (formationsEleven == null || !formationsEleven.contains(null))
                && (formationsSix == null || !formationsSix.contains(null));
    }
}
