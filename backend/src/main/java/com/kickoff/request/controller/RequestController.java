package com.kickoff.request.controller;

import com.kickoff.global.page.PagedResponse;
import com.kickoff.request.dto.AcceptResponse;
import com.kickoff.request.dto.ApplyRequest;
import com.kickoff.request.dto.RequestResponse;
import com.kickoff.request.service.RequestService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** 신청. 모두 로그인이 필요하다(SecurityConfig의 공개 목록에 없다). */
@RestController
public class RequestController {

    private final RequestService requestService;

    public RequestController(RequestService requestService) {
        this.requestService = requestService;
    }

    /** 신청과 재신청. 취소한 신청을 다시 낼 때도 201이다. */
    @PostMapping("/api/v1/posts/{postId}/requests")
    @ResponseStatus(HttpStatus.CREATED)
    public RequestResponse apply(@AuthenticationPrincipal Jwt jwt, @PathVariable long postId,
            @Valid @RequestBody ApplyRequest request) {
        return RequestResponse.from(requestService.apply(memberId(jwt), postId, request));
    }

    /** 주최 팀의 팀장·운영진이 보는 글의 신청 목록(최신순). */
    @GetMapping("/api/v1/posts/{postId}/requests")
    public List<RequestResponse> listForPost(@AuthenticationPrincipal Jwt jwt, @PathVariable long postId) {
        return requestService.listForPost(memberId(jwt), postId).stream().map(RequestResponse::from).toList();
    }

    /** 내가 팀장·운영진인 팀들이 이 글에 낸 신청(최신순). 글 상세에서 "이미 신청했나"를 한 번에 알아낸다. */
    @GetMapping("/api/v1/posts/{postId}/requests/mine")
    public List<RequestResponse> listMineForPost(@AuthenticationPrincipal Jwt jwt, @PathVariable long postId) {
        return requestService.listMineForPost(memberId(jwt), postId).stream().map(RequestResponse::from).toList();
    }

    /** 팀의 팀장·운영진이 보는 그 팀이 보낸 신청 목록(최신순). */
    @GetMapping("/api/v1/teams/{teamId}/requests")
    public PagedResponse<RequestResponse> listForTeam(@AuthenticationPrincipal Jwt jwt, @PathVariable long teamId,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return PagedResponse.from(requestService.listForTeam(memberId(jwt), teamId, page, size),
                RequestResponse::from);
    }

    /** 팀의 팀장·운영진이 보는 그 팀의 글에 온 신청 목록(대기 중 먼저, 그다음 최신순). */
    @GetMapping("/api/v1/teams/{teamId}/requests/received")
    public PagedResponse<RequestResponse> listReceivedForTeam(@AuthenticationPrincipal Jwt jwt,
            @PathVariable long teamId, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return PagedResponse.from(requestService.listReceivedForTeam(memberId(jwt), teamId, page, size),
                RequestResponse::from);
    }

    /** 신청 취소. 행은 남고 상태만 CANCELED로 바뀐다. */
    @DeleteMapping("/api/v1/requests/{requestId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(@AuthenticationPrincipal Jwt jwt, @PathVariable long requestId) {
        requestService.cancel(memberId(jwt), requestId);
    }

    @PostMapping("/api/v1/requests/{requestId}/reject")
    public RequestResponse reject(@AuthenticationPrincipal Jwt jwt, @PathVariable long requestId) {
        return RequestResponse.from(requestService.reject(memberId(jwt), requestId));
    }

    /** 수락. 경기가 확정되고 글이 마감된다. */
    @PostMapping("/api/v1/requests/{requestId}/accept")
    public AcceptResponse accept(@AuthenticationPrincipal Jwt jwt, @PathVariable long requestId) {
        return AcceptResponse.from(requestService.accept(memberId(jwt), requestId));
    }

    private static long memberId(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }
}
