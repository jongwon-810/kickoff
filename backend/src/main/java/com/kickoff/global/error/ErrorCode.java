package com.kickoff.global.error;

import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;

/** API가 돌려주는 에러 코드. 기능별 코드는 해당 기능을 만들 때 여기에 추가한다. */
public enum ErrorCode {

    INVALID_INPUT(HttpStatus.BAD_REQUEST, "요청 값이 올바르지 않습니다."),
    UNAUTHORIZED(HttpStatus.UNAUTHORIZED, "로그인이 필요합니다."),
    FORBIDDEN(HttpStatus.FORBIDDEN, "권한이 없습니다."),
    NOT_FOUND(HttpStatus.NOT_FOUND, "대상을 찾을 수 없습니다."),
    METHOD_NOT_ALLOWED(HttpStatus.METHOD_NOT_ALLOWED, "지원하지 않는 요청 방식입니다."),
    UNSUPPORTED_MEDIA_TYPE(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "지원하지 않는 형식입니다."),
    INTERNAL_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "서버에서 오류가 발생했습니다."),

    EMAIL_ALREADY_USED(HttpStatus.CONFLICT, "이미 가입된 이메일입니다."),
    LOGIN_FAILED(HttpStatus.UNAUTHORIZED, "이메일 또는 비밀번호가 올바르지 않습니다."),
    INVALID_REFRESH_TOKEN(HttpStatus.UNAUTHORIZED, "다시 로그인해 주세요."),

    PHONE_REQUIRED(HttpStatus.CONFLICT, "팀을 만들려면 전화번호를 먼저 등록해 주세요."),
    INVITE_CODE_NOT_FOUND(HttpStatus.NOT_FOUND, "초대 코드를 확인해 주세요."),
    ALREADY_TEAM_MEMBER(HttpStatus.CONFLICT, "이미 가입한 팀입니다."),
    LEADER_PHONE_REQUIRED(HttpStatus.CONFLICT, "팀장인 동안에는 전화번호를 지울 수 없습니다."),
    TARGET_PHONE_REQUIRED(HttpStatus.CONFLICT, "전화번호가 없는 팀원에게는 위임할 수 없습니다."),
    LEADER_CANNOT_LEAVE(HttpStatus.CONFLICT, "팀장은 위임한 뒤에 나갈 수 있습니다."),
    TEAM_HAS_SCHEDULED_GAME(HttpStatus.CONFLICT, "예정된 경기가 있는 팀은 삭제할 수 없습니다."),

    POST_NOT_OPEN(HttpStatus.CONFLICT, "모집 중인 글이 아닙니다."),
    POST_HAS_PENDING_REQUESTS(HttpStatus.CONFLICT, "대기 중인 신청이 있으면 일시·진행 시간·구장을 바꿀 수 없습니다."),
    HOST_TIME_CONFLICT(HttpStatus.CONFLICT, "우리 팀에 같은 시간대의 확정 경기가 있습니다."),
    APPLICANT_TIME_CONFLICT(HttpStatus.CONFLICT, "신청 팀에 같은 시간대의 확정 경기가 있습니다."),

    OWN_POST_REQUEST(HttpStatus.CONFLICT, "우리 팀의 글에는 신청할 수 없습니다."),
    ALREADY_REQUESTED(HttpStatus.CONFLICT, "이미 신청한 글입니다."),
    REQUEST_REJECTED(HttpStatus.CONFLICT, "거절된 신청은 다시 낼 수 없습니다."),
    REQUEST_NOT_PENDING(HttpStatus.CONFLICT, "대기 중인 신청이 아닙니다."),

    GAME_NOT_SCHEDULED(HttpStatus.CONFLICT, "예정된 경기가 아닙니다."),
    GAME_ALREADY_STARTED(HttpStatus.CONFLICT, "이미 시작한 경기는 취소할 수 없습니다."),
    GAME_NOT_ENDED(HttpStatus.CONFLICT, "경기가 끝난 뒤에 스코어를 입력할 수 있습니다."),
    RESULT_NOT_PROPOSABLE(HttpStatus.CONFLICT, "지금은 스코어를 입력할 수 없습니다."),
    RESULT_NOT_PROPOSED(HttpStatus.CONFLICT, "확인할 스코어가 없습니다."),

    REVIEW_GAME_CANCELED(HttpStatus.CONFLICT, "취소된 경기에는 평가를 남길 수 없습니다."),
    REVIEW_NOT_ENDED(HttpStatus.CONFLICT, "경기가 끝난 뒤에 평가를 남길 수 있습니다."),
    REVIEW_PERIOD_OVER(HttpStatus.CONFLICT, "평가를 남길 수 있는 기간이 지났습니다."),
    ALREADY_REVIEWED(HttpStatus.CONFLICT, "이미 평가를 남겼습니다."),
    REVIEW_GAME_NO_SHOW(HttpStatus.CONFLICT, "노쇼로 확정된 경기에는 평가를 남길 수 없습니다."),

    NO_SHOW_NOT_STARTED(HttpStatus.CONFLICT, "경기가 시작된 뒤에 노쇼를 신고할 수 있습니다."),
    NO_SHOW_PERIOD_OVER(HttpStatus.CONFLICT, "노쇼를 신고할 수 있는 기간이 지났습니다."),
    NO_SHOW_RESULT_PROPOSED(HttpStatus.CONFLICT, "스코어가 입력된 경기는 노쇼를 신고할 수 없습니다."),
    NO_SHOW_ALREADY_REPORTED(HttpStatus.CONFLICT, "이미 노쇼가 신고된 경기입니다."),
    NO_SHOW_PENDING(HttpStatus.CONFLICT, "노쇼 신고가 처리되기 전에는 할 수 없습니다."),
    NO_SHOW_NOT_REPORTED(HttpStatus.CONFLICT, "반박할 노쇼 신고가 없습니다."),
    NO_SHOW_DISPUTE_PERIOD_OVER(HttpStatus.CONFLICT, "노쇼 신고에 반박할 수 있는 기간이 지났습니다.");

    private final HttpStatus status;
    private final String message;

    ErrorCode(HttpStatus status, String message) {
        this.status = status;
        this.message = message;
    }

    /** 업무 예외가 아닌 에러(스프링, 서블릿 컨테이너)의 상태 코드에 맞는 에러 코드. */
    public static ErrorCode fromStatus(HttpStatusCode status) {
        return switch (status.value()) {
            case 401 -> UNAUTHORIZED;
            case 403 -> FORBIDDEN;
            case 404 -> NOT_FOUND;
            case 405 -> METHOD_NOT_ALLOWED;
            case 415 -> UNSUPPORTED_MEDIA_TYPE;
            default -> status.is5xxServerError() ? INTERNAL_ERROR : INVALID_INPUT;
        };
    }

    public HttpStatus status() {
        return status;
    }

    public String message() {
        return message;
    }
}
