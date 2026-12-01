package com.kickoff.team.domain;

import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** 팀 지역. "시도 시군구" 형식이며 지금은 서울만 받는다. */
public final class Regions {

    private static final Set<String> SEOUL = Stream.of(
                    "종로구", "중구", "용산구", "성동구", "광진구", "동대문구", "중랑구", "성북구", "강북구",
                    "도봉구", "노원구", "은평구", "서대문구", "마포구", "양천구", "강서구", "구로구", "금천구",
                    "영등포구", "동작구", "관악구", "서초구", "강남구", "송파구", "강동구")
            .map(district -> "서울 " + district)
            .collect(Collectors.toUnmodifiableSet());

    private Regions() {
    }

    public static boolean isSupported(String region) {
        return region != null && SEOUL.contains(region);
    }
}
