package com.kickoff.team.controller;

import com.kickoff.team.dto.ChangeRoleRequest;
import com.kickoff.team.dto.CreateTeamRequest;
import com.kickoff.team.dto.DelegateLeaderRequest;
import com.kickoff.team.dto.InviteCodeResponse;
import com.kickoff.team.dto.JoinTeamRequest;
import com.kickoff.team.dto.TeamMemberResponse;
import com.kickoff.team.dto.TeamReputationResponse;
import com.kickoff.team.dto.TeamResponse;
import com.kickoff.team.dto.UpdateTeamRequest;
import com.kickoff.team.service.TeamService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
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

    /** 평판과 전적. 로그인 없이 볼 수 있다(SecurityConfig). */
    @GetMapping("/{teamId}/reputation")
    public TeamReputationResponse reputation(@PathVariable long teamId) {
        return teamService.reputation(teamId);
    }

    @GetMapping("/{teamId}/members")
    public List<TeamMemberResponse> members(@AuthenticationPrincipal Jwt jwt, @PathVariable long teamId) {
        return teamService.members(memberId(jwt), teamId).stream().map(TeamMemberResponse::from).toList();
    }

    @GetMapping("/{teamId}/invite-code")
    public InviteCodeResponse inviteCode(@AuthenticationPrincipal Jwt jwt, @PathVariable long teamId) {
        return new InviteCodeResponse(teamService.inviteCode(memberId(jwt), teamId));
    }

    @PatchMapping("/{teamId}")
    public TeamResponse update(@AuthenticationPrincipal Jwt jwt, @PathVariable long teamId,
            @Valid @RequestBody UpdateTeamRequest request) {
        return TeamResponse.from(teamService.update(memberId(jwt), teamId, request));
    }

    @PostMapping("/{teamId}/invite-code")
    public InviteCodeResponse reissueInviteCode(@AuthenticationPrincipal Jwt jwt, @PathVariable long teamId) {
        return new InviteCodeResponse(teamService.reissueInviteCode(memberId(jwt), teamId));
    }

    @PatchMapping("/{teamId}/members/{targetId}/role")
    public TeamMemberResponse changeRole(@AuthenticationPrincipal Jwt jwt, @PathVariable long teamId,
            @PathVariable long targetId, @Valid @RequestBody ChangeRoleRequest request) {
        return TeamMemberResponse.from(teamService.changeRole(memberId(jwt), teamId, targetId, request));
    }

    @PostMapping("/{teamId}/leader")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delegate(@AuthenticationPrincipal Jwt jwt, @PathVariable long teamId,
            @Valid @RequestBody DelegateLeaderRequest request) {
        teamService.delegate(memberId(jwt), teamId, request);
    }

    /** 본인이면 탈퇴, 팀장이 다른 팀원이면 추방이다. */
    @DeleteMapping("/{teamId}/members/{targetId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeMember(@AuthenticationPrincipal Jwt jwt, @PathVariable long teamId,
            @PathVariable long targetId) {
        teamService.removeMember(memberId(jwt), teamId, targetId);
    }

    @DeleteMapping("/{teamId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable long teamId) {
        teamService.delete(memberId(jwt), teamId);
    }

    private static long memberId(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }
}
