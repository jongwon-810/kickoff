package com.kickoff.team.service;

import com.kickoff.global.error.BusinessException;
import com.kickoff.game.repository.GameRepository;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.member.repository.MemberRepository;
import com.kickoff.post.repository.MatchPostRepository;
import com.kickoff.request.repository.MatchRequestRepository;
import com.kickoff.team.domain.InviteCodes;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamMember;
import com.kickoff.team.domain.TeamRole;
import com.kickoff.team.dto.CreateTeamRequest;
import com.kickoff.team.dto.ChangeRoleRequest;
import com.kickoff.team.dto.DelegateLeaderRequest;
import com.kickoff.team.dto.JoinTeamRequest;
import com.kickoff.team.dto.TeamReputationResponse;
import com.kickoff.team.dto.UpdateTeamRequest;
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
    private final MatchPostRepository matchPosts;
    private final MatchRequestRepository matchRequests;
    private final GameRepository games;

    public TeamService(TeamRepository teams, TeamMemberRepository teamMembers, MemberRepository members,
            MatchPostRepository matchPosts, MatchRequestRepository matchRequests, GameRepository games) {
        this.teams = teams;
        this.teamMembers = teamMembers;
        this.members = members;
        this.matchPosts = matchPosts;
        this.matchRequests = matchRequests;
        this.games = games;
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
        return teams.findById(teamId).filter(team -> team.getDeletedAt() == null)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
    }

    /** 누구나 보는 팀의 평판과 전적. 없거나 가려진 팀은 404다. */
    @Transactional(readOnly = true)
    public TeamReputationResponse reputation(long teamId) {
        var team = get(teamId);
        return TeamReputationResponse.from(team, games.findRecordByTeamId(teamId));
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

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Team update(long memberId, long teamId, UpdateTeamRequest request) {
        var team = lockAsLeader(memberId, teamId);
        team.changeInfo(request.name(), request.region(), request.skillLevel());
        team.changeProfile(request.intro(), request.formationsEleven(), request.formationsSix(), request.playDays(),
                request.playTimes());
        return team;
    }

    /** 새 코드를 만든다. 옛 코드는 바로 쓸 수 없게 된다. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public String reissueInviteCode(long memberId, long teamId) {
        var team = lockAsLeader(memberId, teamId);
        team.changeInviteCode(newInviteCode());
        return team.getInviteCode();
    }

    /**
     * 팀을 지운다. 되돌릴 수 없다. 예정 경기가 있으면 409이고, 경기를 한 적이 있는 팀은 상대의 기록을 지키려고
     * 행을 남기고 가린다(설계서 4.3). 경기가 없던 팀은 팀·팀원·글·신청을 모두 지운다.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void delete(long memberId, long teamId) {
        lockAsLeader(memberId, teamId);
        // 예정 경기 확인은 팀 행을 잠근 뒤에 한다. 수락은 두 팀을 잠그므로 차례로 처리된다.
        if (games.existsScheduledByTeamId(teamId)) {
            throw new BusinessException(ErrorCode.TEAM_HAS_SCHEDULED_GAME);
        }
        // 글을 먼저 잠근다: 같은 때에 들어오는 신청은 글 잠금에서 기다렸다가 사라진 글(404)을 만나고,
        // 이미 들어온 신청은 커밋될 때까지 기다려 아래에서 함께 지워진다.
        matchPosts.findAllByHostTeamIdForUpdate(teamId);
        // 경기가 생긴 글과 수락된 신청은 경기 기록이라 남긴다. 나머지는 팀을 참조하므로(FK) 지운다.
        matchRequests.deleteNotAcceptedByApplicantTeamId(teamId);
        matchRequests.deleteAllWithoutGameByHostTeamId(teamId);
        matchPosts.deleteAllWithoutGameByHostTeamId(teamId);
        teamMembers.deleteAllByTeamId(teamId);
        if (games.existsByTeamId(teamId)) {
            teams.findById(teamId).orElseThrow().anonymize();
        } else {
            teams.deleteById(teamId);
        }
    }

    /** 다른 팀원을 MANAGER와 MEMBER 사이에서 바꾼다. 팀장은 위임으로만 바뀐다. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TeamMember changeRole(long memberId, long teamId, long targetId, ChangeRoleRequest request) {
        lockAsLeader(memberId, teamId);
        requireOther(memberId, targetId);
        var target = requireTeamMember(teamId, targetId);
        target.changeRole(request.role());
        return target;
    }

    /**
     * 팀장을 다른 팀원에게 넘긴다. 대상 회원 행도 잠가, 같은 때의 번호 삭제 때문에 번호 없는 팀장이 생기지 않게 한다.
     * 이전 팀장을 먼저 내려 저장해야 한다. 순서가 바뀌면 팀당 LEADER 1행 제약에 걸린다.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void delegate(long memberId, long teamId, DelegateLeaderRequest request) {
        lockAsLeader(memberId, teamId);
        long targetId = request.memberId();
        requireOther(memberId, targetId);
        if (!teamMembers.existsByTeamIdAndMemberId(teamId, targetId)) {
            throw new BusinessException(ErrorCode.NOT_FOUND);
        }
        // 회원을 잠그기 전에 TeamMember를 읽으면 회원 엔티티가 옛 값으로 먼저 올라온다. 잠금이 먼저다.
        var targetMember = members.findByIdForUpdate(targetId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (targetMember.getPhone() == null) {
            throw new BusinessException(ErrorCode.TARGET_PHONE_REQUIRED);
        }
        var target = requireTeamMember(teamId, targetId);
        var previous = requireTeamMember(teamId, memberId);
        previous.changeRole(TeamRole.MANAGER);
        teamMembers.saveAndFlush(previous);
        target.changeRole(TeamRole.LEADER);
    }

    /**
     * 본인이면 탈퇴(코드는 그대로), 팀장이 다른 팀원이면 추방(코드 교체)이다.
     * 팀장은 위임하기 전에는 탈퇴할 수 없다. 혼자인 팀장은 팀을 지워서 그만둔다.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void removeMember(long memberId, long teamId, long targetId) {
        var team = teams.findByIdForUpdate(teamId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        var self = teamMembers.findByTeamIdAndMemberId(teamId, memberId)
                .orElseThrow(() -> new BusinessException(ErrorCode.FORBIDDEN));
        if (memberId == targetId) {
            if (self.getRole() == TeamRole.LEADER) {
                throw new BusinessException(ErrorCode.LEADER_CANNOT_LEAVE);
            }
            teamMembers.delete(self);
            return;
        }
        if (self.getRole() != TeamRole.LEADER) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
        teamMembers.delete(requireTeamMember(teamId, targetId));
        team.changeInviteCode(newInviteCode());
    }

    private void requireOther(long memberId, long targetId) {
        if (memberId == targetId) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
    }

    private TeamMember requireTeamMember(long teamId, long memberId) {
        return teamMembers.findByTeamIdAndMemberId(teamId, memberId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
    }

    /**
     * 팀 행을 잠근 뒤 요청자가 팀장인지 확인한다. 팀이 없으면 NOT_FOUND, 팀장이 아니면 FORBIDDEN.
     * 팀장 여부는 잠금을 얻은 뒤에 읽어야 같은 때의 위임 결과가 보인다.
     */
    private Team lockAsLeader(long memberId, long teamId) {
        var team = teams.findByIdForUpdate(teamId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        var self = teamMembers.findByTeamIdAndMemberId(teamId, memberId)
                .orElseThrow(() -> new BusinessException(ErrorCode.FORBIDDEN));
        if (self.getRole() != TeamRole.LEADER) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
        return team;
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
