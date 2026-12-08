package com.kickoff.team.domain;

import java.util.List;

/** 팀이 고를 수 있는 포메이션. 경기 방식(11인·6인)마다 2개까지, 먼저 고른 것이 대표다. */
public final class Formations {

    public static final List<String> ELEVEN = List.of("4-4-2", "4-3-3", "3-5-2");
    public static final List<String> SIX = List.of("2-2-1", "1-3-1", "2-1-2");
    public static final int MAX_PER_MODE = 2;

    private Formations() {
    }

    /** null(바꾸지 않음)이거나, 허용된 값만 중복 없이 최대 2개면 올바르다. 빈 목록은 비우겠다는 뜻이다. */
    public static boolean isValid(List<String> picked, List<String> allowed) {
        return picked == null
                || (picked.size() <= MAX_PER_MODE
                        && picked.stream().distinct().count() == picked.size()
                        && picked.stream().allMatch(f -> f != null && allowed.contains(f)));
    }
}
