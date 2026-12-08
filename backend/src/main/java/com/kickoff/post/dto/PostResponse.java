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
 * {@code requestCount}는 상세에서만 있고, 취소한 신청을 뺀 받은 신청 수다.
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
        @JsonInclude(JsonInclude.Include.NON_NULL) Boolean canManage,
        @JsonInclude(JsonInclude.Include.NON_NULL) Long requestCount) {

    /** 주최 팀. {@code mannerScore}는 평가가 없으면 null이고, 있으면 평균을 소수 둘째 자리까지 반올림한 값이다. */
    public record Host(Long id, String name, String region, SkillLevel skillLevel, Double mannerScore,
            int reviewCount, int noShowCount, int lateCancelCount) {

        public static Host from(Team team) {
            return new Host(team.getId(), team.getName(), team.getRegion(), team.getSkillLevel(),
                    team.mannerScoreAverage(),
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
                distanceMeters == null ? null : Math.round(distanceMeters), canManage, null);
    }

    /** 받은 신청 수를 더한 응답. 상세에서만 쓴다. */
    public PostResponse withRequestCount(long count) {
        return new PostResponse(id, status, matchAt, durationMin, format, feePolicy, note, host, stadium,
                distanceMeters, canManage, count);
    }
}
