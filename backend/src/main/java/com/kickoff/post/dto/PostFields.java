package com.kickoff.post.dto;

/** 등록과 수정이 같은 규칙으로 입력을 정리하고 검사하게 한다. */
final class PostFields {

    static final int MIN_DURATION = 60;
    static final int MAX_DURATION = 180;
    static final int DURATION_STEP = 30;
    static final int DEFAULT_DURATION = 120;

    private PostFields() {
    }

    /** 앞뒤 공백을 없애고, 비었으면 null로 둔다. */
    static String note(String value) {
        if (value == null) {
            return null;
        }
        var stripped = value.strip();
        return stripped.isEmpty() ? null : stripped;
    }

    /** 진행 시간(분)은 60~180이고 30분 단위다. 값이 없으면 바꾸지 않는 것이라 통과한다. */
    static boolean validDuration(Integer minutes) {
        return minutes == null
                || (minutes >= MIN_DURATION && minutes <= MAX_DURATION && minutes % DURATION_STEP == 0);
    }
}
