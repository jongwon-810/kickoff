package com.kickoff.post.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.kickoff.post.domain.FeePolicy;
import com.kickoff.post.domain.MatchPost;
import com.kickoff.post.domain.PostFormat;
import com.kickoff.post.domain.PostStatus;
import com.kickoff.stadium.domain.Stadium;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import java.time.Instant;

/**
 * 모집글 한 건. 주최 팀의 신뢰 지표와 구장 위치를 함께 담는다. 전화번호와 초대 코드는 넣지 않는다.
 * {@code distanceMeters}는 목록에서 기준 좌표를 보냈을 때만, {@code canManage}는 상세와 등록 응답에서만 있다.
 */
public record PostResponse(
        Long id,
        PostStatus status,
        Instant matchAt,
        int durationMin,
        PostFormat format,
        FeePolicy feePolicy,
        String note,
        Host host,
        StadiumInfo stadium,
        @JsonInclude(JsonInclude.Include.NON_NULL) Long distanceMeters,
        @JsonInclude(JsonInclude.Include.NON_NULL) Boolean canManage) {

    /** 주최 팀. {@code mannerScore}는 평가가 없으면 null이고, 있으면 평균을 소수 둘째 자리까지 반올림한 값이다. */
    public record Host(Long id, String name, String region, SkillLevel skillLevel, Double mannerScore,
            int reviewCount, int noShowCount, int lateCancelCount) {

        public static Host from(Team team) {
            Double mannerScore = team.getReviewCount() == 0
                    ? null
                    : Math.round(team.getMannerScoreSum() * 100.0 / team.getReviewCount()) / 100.0;
            return new Host(team.getId(), team.getName(), team.getRegion(), team.getSkillLevel(), mannerScore,
                    team.getReviewCount(), team.getNoShowCount(), team.getLateCancelCount());
        }
    }

    public record StadiumInfo(Long id, String name, String address, String region, double latitude,
            double longitude) {

        public static StadiumInfo from(Stadium stadium) {
            return new StadiumInfo(stadium.getId(), stadium.getName(), stadium.getAddress(), stadium.getRegion(),
                    stadium.getLatitude(), stadium.getLongitude());
        }
    }

    /** 팀과 구장을 이미 읽어 둔 글을 응답으로 바꾼다. distanceMeters, canManage는 없으면 null. */
    public static PostResponse from(MatchPost post, Double distanceMeters, Boolean canManage) {
        return new PostResponse(post.getId(), post.getStatus(), post.getMatchAt(), post.getDurationMin(),
                post.getFormat(), post.getFeePolicy(), post.getNote(), Host.from(post.getHostTeam()),
                StadiumInfo.from(post.getStadium()),
                distanceMeters == null ? null : Math.round(distanceMeters), canManage);
    }
}
