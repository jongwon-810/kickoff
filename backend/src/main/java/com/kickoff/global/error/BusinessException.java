package com.kickoff.global.error;

/** 업무 규칙을 어긴 경우에 던진다. 응답 상태와 본문은 {@link ErrorCode}가 정한다. */
public class BusinessException extends RuntimeException {

    private final ErrorCode code;

    public BusinessException(ErrorCode code) {
        super(code.message());
        this.code = code;
    }

    public ErrorCode code() {
        return code;
    }
}
