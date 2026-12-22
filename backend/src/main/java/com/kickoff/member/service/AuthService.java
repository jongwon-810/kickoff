package com.kickoff.member.service;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.global.security.RefreshTokenStore;
import com.kickoff.global.security.TokenService;
import com.kickoff.member.domain.Member;
import com.kickoff.member.dto.IssuedTokens;
import com.kickoff.member.dto.LoginRequest;
import com.kickoff.member.repository.MemberRepository;
import java.nio.charset.StandardCharsets;
import com.kickoff.push.service.PushSubscriptionService;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

    private static final int MAX_PASSWORD_BYTES = 72;

    private final MemberRepository members;
    private final PasswordEncoder passwordEncoder;
    private final TokenService tokenService;
    private final PushSubscriptionService pushSubscriptions;
    private final RefreshTokenStore refreshTokens;
    /** 없는 이메일일 때 비교할 해시. */
    private final String dummyHash;

    public AuthService(MemberRepository members, PasswordEncoder passwordEncoder,
            TokenService tokenService, RefreshTokenStore refreshTokens, PushSubscriptionService pushSubscriptions) {
        this.members = members;
        this.passwordEncoder = passwordEncoder;
        this.tokenService = tokenService;
        this.refreshTokens = refreshTokens;
        this.pushSubscriptions = pushSubscriptions;
        this.dummyHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    public IssuedTokens login(LoginRequest request) {
        return issueTokens(authenticate(request).getId());
    }

    /** 쓴 Refresh 토큰은 버리고 새로 발급한다. 같은 토큰은 한 번만 쓸 수 있다. */
    public IssuedTokens reissue(String refreshToken) {
        if (refreshToken == null) {
            throw new BusinessException(ErrorCode.INVALID_REFRESH_TOKEN);
        }
        long memberId = refreshTokens.consume(refreshToken)
                .orElseThrow(() -> new BusinessException(ErrorCode.INVALID_REFRESH_TOKEN));
        return issueTokens(memberId);
    }

    /** 이 기기의 토큰만 없앤다. 이미 발급한 Access 토큰은 만료될 때까지 유효하다. */
    /** Refresh 토큰을 지우고, pushEndpoint가 있으면 그 기기가 더는 푸시를 받지 않게 구독도 지운다. */
    public void logout(String refreshToken, String pushEndpoint) {
        if (refreshToken != null) {
            refreshTokens.revoke(refreshToken);
        }
        pushSubscriptions.removeOnLogout(pushEndpoint);
    }

    private IssuedTokens issueTokens(long memberId) {
        return new IssuedTokens(tokenService.issueAccessToken(memberId), refreshTokens.issue(memberId));
    }

    /** 이메일과 비밀번호가 맞는 회원을 돌려준다. 어느 쪽이 틀렸는지는 알려주지 않는다. */
    public Member authenticate(LoginRequest request) {
        var member = members.findByEmail(request.email());
        // 가입하지 않은 이메일도 해시 비교를 해서, 응답 시간으로 가입 여부를 알 수 없게 한다.
        var hash = member.map(Member::getPassword).orElse(dummyHash);
        boolean matches = request.password().getBytes(StandardCharsets.UTF_8).length <= MAX_PASSWORD_BYTES
                && passwordEncoder.matches(request.password(), hash);
        if (member.isEmpty() || !matches) {
            throw new BusinessException(ErrorCode.LOGIN_FAILED);
        }
        return member.get();
    }
}
