package com.kickoff.stadium.dto;

import com.kickoff.stadium.domain.StadiumSource;
import com.kickoff.stadium.domain.Surface;
import com.kickoff.stadium.repository.StadiumDistance;

/** 반경 검색 결과 한 줄. 구장 정보에 중심까지의 거리(반올림한 미터)가 붙는다. */
public record NearbyStadiumResponse(Long id, String name, String address, String region, double latitude,
        double longitude, Surface surface, StadiumSource source, long distanceMeters) {

    public static NearbyStadiumResponse from(StadiumDistance row) {
        return new NearbyStadiumResponse(row.getId(), row.getName(), row.getAddress(), row.getRegion(),
                row.getLatitude(), row.getLongitude(), Surface.valueOf(row.getSurface()),
                StadiumSource.valueOf(row.getSource()), Math.round(row.getDistanceMeters()));
    }
}
