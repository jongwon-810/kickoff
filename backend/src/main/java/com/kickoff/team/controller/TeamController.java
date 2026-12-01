package com.kickoff.team.controller;

import com.kickoff.team.dto.CreateTeamRequest;
import com.kickoff.team.dto.InviteCodeResponse;
import com.kickoff.team.dto.JoinTeamRequest;
import com.kickoff.team.dto.TeamMemberResponse;
import com.kickoff.team.dto.TeamResponse;
import com.kickoff.team.service.TeamService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/teams")
public class TeamController {

    private final TeamService teamService;

    public TeamController(TeamService teamService) {
        this.teamService = teamService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TeamResponse create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CreateTeamRequest request) {
        return TeamResponse.from(teamService.create(memberId(jwt), request));
    }

    @PostMapping("/join")
    public TeamResponse join(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody JoinTeamRequest request) {
        return TeamResponse.from(teamService.join(memberId(jwt), request));
    }

    /** 로그인 없이 볼 수 있다(SecurityConfig). */
    @GetMapping("/{teamId}")
    public TeamResponse get(@PathVariable long teamId) {
        return TeamResponse.from(teamService.get(teamId));
    }

    @GetMapping("/{teamId}/members")
    public List<TeamMemberResponse> members(@AuthenticationPrincipal Jwt jwt, @PathVariable long teamId) {
        return teamService.members(memberId(jwt), teamId).stream().map(TeamMemberResponse::from).toList();
    }

    @GetMapping("/{teamId}/invite-code")
    public InviteCodeResponse inviteCode(@AuthenticationPrincipal Jwt jwt, @PathVariable long teamId) {
        return new InviteCodeResponse(teamService.inviteCode(memberId(jwt), teamId));
    }

    private static long memberId(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }
}
