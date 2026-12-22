package com.kickoff.member.controller;

import com.kickoff.global.security.RefreshCookie;
import com.kickoff.member.dto.IssuedTokens;
import com.kickoff.member.dto.LoginRequest;
import com.kickoff.member.dto.LogoutRequest;
import com.kickoff.member.dto.MemberResponse;
import com.kickoff.member.dto.SignupRequest;
import com.kickoff.member.dto.TokenResponse;
import com.kickoff.member.service.AuthService;
import com.kickoff.member.service.MemberService;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final MemberService memberService;
    private final AuthService authService;
    private final RefreshCookie refreshCookie;

    public AuthController(MemberService memberService, AuthService authService, RefreshCookie refreshCookie) {
        this.memberService = memberService;
        this.authService = authService;
        this.refreshCookie = refreshCookie;
    }

    @PostMapping("/signup")
    @ResponseStatus(HttpStatus.CREATED)
    public MemberResponse signup(@Valid @RequestBody SignupRequest request) {
        return MemberResponse.from(memberService.signup(request));
    }

    @PostMapping("/login")
    public ResponseEntity<TokenResponse> login(@Valid @RequestBody LoginRequest request) {
        return withCookie(authService.login(request));
    }

    @PostMapping("/reissue")
    public ResponseEntity<TokenResponse> reissue(
            @CookieValue(name = RefreshCookie.NAME, required = false) String refreshToken) {
        return withCookie(authService.reissue(refreshToken));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            @CookieValue(name = RefreshCookie.NAME, required = false) String refreshToken,
            @RequestBody(required = false) LogoutRequest request) {
        authService.logout(refreshToken, request == null ? null : request.pushEndpoint());
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, refreshCookie.clear().toString())
                .build();
    }

    private ResponseEntity<TokenResponse> withCookie(IssuedTokens tokens) {
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, refreshCookie.create(tokens.refreshToken()).toString())
                .body(tokens.access());
    }
}
