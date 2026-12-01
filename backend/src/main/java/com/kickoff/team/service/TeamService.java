package com.kickoff.team.service;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.member.repository.MemberRepository;
import com.kickoff.team.domain.InviteCodes;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamMember;
import com.kickoff.team.domain.TeamRole;
import com.kickoff.team.dto.CreateTeamRequest;
import com.kickoff.team.dto.JoinTeamRequest;
import com.kickoff.team.repository.TeamMemberRepository;
import com.kickoff.team.repository.TeamRepository;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TeamService {

    private final TeamRepository teams;
    private final TeamMemberRepository teamMembers;
    private final MemberRepository members;

    public TeamService(TeamRepository teams, TeamMemberRepository teamMembers, MemberRepository members) {
        this.teams = teams;
        this.teamMembers = teamMembers;
        this.members = members;
    }

    /**
     * 만든 회원이 팀장이 된다. 회원 행을 잠근 뒤 전화번호를 확인해,
     * 같은 때의 번호 삭제 때문에 번호 없는 팀장이 생기지 않게 한다.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Team create(long memberId, CreateTeamRequest request) {
        var member = members.findByIdForUpdate(memberId)
                .orElseThrow(() -> new BusinessException(ErrorCode.UNAUTHORIZED));
        if (member.getPhone() == null) {
            throw new BusinessException(ErrorCode.PHONE_REQUIRED);
        }
        var team = teams.save(new Team(request.name(), request.region(), request.skillLevel(), newInviteCode()));
        teamMembers.save(new TeamMember(team, member, TeamRole.LEADER));
        return team;
    }

    /**
     * 팀 행을 잠근 뒤 코드를 다시 확인해, 같은 때에 바뀐 옛 코드로는 들어오지 못하게 한다.
     * 코드로 바로 잠그지 않는 이유는, 코드 인덱스와 팀 행의 잠금 순서가 엇갈려 교착이 생길 수 있어서다.
     * READ_COMMITTED라서 잠금을 기다린 뒤의 조회에는 먼저 끝난 요청의 결과가 보인다.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Team join(long memberId, JoinTeamRequest request) {
        var team = teams.findIdByInviteCode(request.inviteCode())
                .flatMap(teams::findByIdForUpdate)
                .filter(locked -> locked.getInviteCode().equals(request.inviteCode()))
                .orElseThrow(() -> new BusinessException(ErrorCode.INVITE_CODE_NOT_FOUND));
        var member = members.findById(memberId)
                .orElseThrow(() -> new BusinessException(ErrorCode.UNAUTHORIZED));
        if (teamMembers.existsByTeamIdAndMemberId(team.getId(), memberId)) {
            throw new BusinessException(ErrorCode.ALREADY_TEAM_MEMBER);
        }
        teamMembers.save(new TeamMember(team, member, TeamRole.MEMBER));
        return team;
    }

    @Transactional(readOnly = true)
    public Team get(long teamId) {
        return teams.findById(teamId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
    }

    @Transactional(readOnly = true)
    public List<TeamMember> myTeams(long memberId) {
        return teamMembers.findAllByMemberIdWithTeam(memberId);
    }

    @Transactional(readOnly = true)
    public List<TeamMember> members(long memberId, long teamId) {
        requireMember(memberId, teamId);
        return teamMembers.findAllByTeamIdWithMember(teamId);
    }

    @Transactional(readOnly = true)
    public String inviteCode(long memberId, long teamId) {
        return requireMember(memberId, teamId).getInviteCode();
    }

    /** 팀이 없으면 NOT_FOUND, 팀원이 아니면 FORBIDDEN. */
    private Team requireMember(long memberId, long teamId) {
        var team = get(teamId);
        if (!teamMembers.existsByTeamIdAndMemberId(teamId, memberId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
        return team;
    }

    /** 겹칠 가능성은 매우 낮지만 확인한다. 그래도 겹치면 DB의 unique 제약이 막는다. */
    private String newInviteCode() {
        String code;
        do {
            code = InviteCodes.generate();
        } while (teams.existsByInviteCode(code));
        return code;
    }
}
