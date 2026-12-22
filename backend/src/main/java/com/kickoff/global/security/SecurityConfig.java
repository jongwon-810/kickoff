package com.kickoff.global.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.server.resource.web.BearerTokenResolver;
import org.springframework.security.oauth2.server.resource.web.DefaultBearerTokenResolver;
import org.springframework.security.web.SecurityFilterChain;

/** 어떤 요청에 로그인이 필요한지 정한다. 목록에 없는 요청은 모두 로그인이 필요하다. */
@Configuration
public class SecurityConfig {

    private static final String AUTH_PATH = "/api/v1/auth/";

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, SecurityErrorHandler errorHandler) throws Exception {
        return http
                // 인증은 Authorization 헤더로 한다. 쿠키를 쓰는 재발급·로그아웃은 SameSite=Lax 쿠키로 막는다.
                .csrf(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(requests -> requests
                        .requestMatchers(HttpMethod.POST,
                                AUTH_PATH + "signup", AUTH_PATH + "login",
                                AUTH_PATH + "reissue", AUTH_PATH + "logout").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/hello").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/push/public-key").permitAll()
                        // 팀 목록·상세·프로필과 평판·전적만 공개한다. "*"는 한 단계라서 명단과 초대 코드에는 적용되지 않는다.
                        .requestMatchers(HttpMethod.GET, "/api/v1/teams", "/api/v1/teams/*", "/api/v1/teams/*/reputation",
                                "/api/v1/teams/*/profile").permitAll()
                        // 구장 검색과 상세만 공개한다. 하위 경로에는 적용되지 않는다.
                        .requestMatchers(HttpMethod.GET, "/api/v1/stadiums", "/api/v1/stadiums/*").permitAll()
                        // 모집글 목록과 상세만 공개한다. 하위 경로에는 적용되지 않는다.
                        .requestMatchers(HttpMethod.GET, "/api/v1/posts", "/api/v1/posts/*").permitAll()
                        .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html", "/error").permitAll()
                        .anyRequest().authenticated())
                .oauth2ResourceServer(resourceServer -> resourceServer
                        .bearerTokenResolver(bearerTokenResolver())
                        .jwt(Customizer.withDefaults())
                        .authenticationEntryPoint(errorHandler)
                        .accessDeniedHandler(errorHandler))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(errorHandler)
                        .accessDeniedHandler(errorHandler))
                .build();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    /** 만료된 토큰이 헤더에 남아 있어도 로그인·재발급이 되도록, 인증 API에서는 헤더를 읽지 않는다. */
    private static BearerTokenResolver bearerTokenResolver() {
        var headerResolver = new DefaultBearerTokenResolver();
        return request -> request.getRequestURI().startsWith(request.getContextPath() + AUTH_PATH)
                ? null
                : headerResolver.resolve(request);
    }
}
