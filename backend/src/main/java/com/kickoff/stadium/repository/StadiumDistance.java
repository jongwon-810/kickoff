package com.kickoff.stadium.repository;

/** 반경 검색 결과 한 줄: 구장 정보와 중심까지의 거리. 네이티브 쿼리의 열 이름과 getter 이름이 짝이다. */
public interface StadiumDistance {

    Long getId();

    String getName();

    String getAddress();

    String getRegion();

    double getLatitude();

    double getLongitude();

    String getSurface();

    String getSource();

    /** 중심에서 구장까지의 거리(미터). */
    double getDistanceMeters();
}
