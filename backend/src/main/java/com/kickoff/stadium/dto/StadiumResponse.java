package com.kickoff.stadium.dto;

import com.kickoff.stadium.domain.Stadium;
import com.kickoff.stadium.domain.StadiumSource;
import com.kickoff.stadium.domain.Surface;

/** 구장 정보. 공공 데이터를 알아보는 외부 키는 넣지 않는다. */
public record StadiumResponse(Long id, String name, String address, String region, double latitude,
        double longitude, Surface surface, StadiumSource source) {

    public static StadiumResponse from(Stadium stadium) {
        return new StadiumResponse(stadium.getId(), stadium.getName(), stadium.getAddress(), stadium.getRegion(),
                stadium.getLatitude(), stadium.getLongitude(), stadium.getSurface(), stadium.getSource());
    }
}
