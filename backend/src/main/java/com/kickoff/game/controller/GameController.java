package com.kickoff.game.controller;

import com.kickoff.game.dto.GameDetailResponse;
import com.kickoff.game.dto.GameResponse;
import com.kickoff.game.dto.ResultRequest;
import com.kickoff.game.dto.ReviewRequest;
import com.kickoff.game.service.GameScope;
import com.kickoff.game.service.GameService;
import com.kickoff.global.page.PagedResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** 경기. 모두 로그인이 필요하다(SecurityConfig의 공개 목록에 없다). */
@RestController
public class GameController {

    private final GameService gameService;

    public GameController(GameService gameService) {
        this.gameService = gameService;
    }

    /** 팀원이 보는 그 팀의 경기 목록. */
    @GetMapping("/api/v1/teams/{teamId}/games")
    public PagedResponse<GameResponse> listForTeam(@AuthenticationPrincipal Jwt jwt, @PathVariable long teamId,
            @RequestParam(defaultValue = "ACTIVE") GameScope scope, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return gameService.listForTeam(memberId(jwt), teamId, scope, page, size);
    }

    /** 두 팀의 팀원이 보는 경기 상세. */
    @GetMapping("/api/v1/games/{gameId}")
    public GameDetailResponse detail(@AuthenticationPrincipal Jwt jwt, @PathVariable long gameId) {
        return gameService.detail(memberId(jwt), gameId);
    }

    /** 두 팀 중 한 팀의 팀장이 시작 전의 경기를 취소한다. */
    @PostMapping("/api/v1/games/{gameId}/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(@AuthenticationPrincipal Jwt jwt, @PathVariable long gameId) {
        gameService.cancel(memberId(jwt), gameId);
    }

    /** 두 팀 중 한 팀의 팀장이 끝난 경기의 스코어를 제안한다. */
    @PostMapping("/api/v1/games/{gameId}/result")
    public GameDetailResponse propose(@AuthenticationPrincipal Jwt jwt, @PathVariable long gameId,
            @Valid @RequestBody ResultRequest request) {
        return gameService.propose(memberId(jwt), gameId, request);
    }

    /** 제안하지 않은 팀의 팀장이 제안된 스코어를 확인한다. */
    @PostMapping("/api/v1/games/{gameId}/result/confirm")
    public GameDetailResponse confirm(@AuthenticationPrincipal Jwt jwt, @PathVariable long gameId) {
        return gameService.confirm(memberId(jwt), gameId);
    }

    /** 제안하지 않은 팀의 팀장이 제안된 스코어에 이의를 낸다. */
    @PostMapping("/api/v1/games/{gameId}/result/dispute")
    public GameDetailResponse dispute(@AuthenticationPrincipal Jwt jwt, @PathVariable long gameId) {
        return gameService.dispute(memberId(jwt), gameId);
    }

    /** 두 팀 중 한 팀의 팀장이 끝난 경기의 상대 팀에 매너 점수를 남긴다. */
    @PostMapping("/api/v1/games/{gameId}/review")
    public GameDetailResponse review(@AuthenticationPrincipal Jwt jwt, @PathVariable long gameId,
            @Valid @RequestBody ReviewRequest request) {
        return gameService.review(memberId(jwt), gameId, request);
    }

    /** 두 팀 중 한 팀의 팀장이 시작한 경기의 상대 팀을 노쇼로 신고한다. */
    @PostMapping("/api/v1/games/{gameId}/no-show")
    public GameDetailResponse reportNoShow(@AuthenticationPrincipal Jwt jwt, @PathVariable long gameId) {
        return gameService.reportNoShow(memberId(jwt), gameId);
    }

    /** 신고받은 팀의 팀장이 노쇼 신고에 반박한다. */
    @PostMapping("/api/v1/games/{gameId}/no-show/dispute")
    public GameDetailResponse disputeNoShow(@AuthenticationPrincipal Jwt jwt, @PathVariable long gameId) {
        return gameService.disputeNoShow(memberId(jwt), gameId);
    }

    private static long memberId(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }
}
