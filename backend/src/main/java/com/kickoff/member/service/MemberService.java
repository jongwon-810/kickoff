package com.kickoff.member.service;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.member.domain.Member;
import com.kickoff.member.dto.SignupRequest;
import com.kickoff.member.dto.UpdateMemberRequest;
import com.kickoff.member.repository.MemberRepository;
import com.kickoff.team.domain.TeamRole;
import com.kickoff.team.repository.TeamMemberRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MemberService {

    private final MemberRepository members;
    private final PasswordEncoder passwordEncoder;
    private final TeamMemberRepository teamMembers;

    public MemberService(MemberRepository members, PasswordEncoder passwordEncoder,
            TeamMemberRepository teamMembers) {
        this.members = members;
        this.passwordEncoder = passwordEncoder;
        this.teamMembers = teamMembers;
    }

    /** 토큰의 회원이 DB에 없으면 로그인하지 않은 것으로 본다. */
    public Member get(long memberId) {
        return members.findById(memberId)
                .orElseThrow(() -> new BusinessException(ErrorCode.UNAUTHORIZED));
    }

    /**
     * 팀장은 전화번호를 지울 수 없다. 회원 행을 잠근 뒤 확인해, 같은 때에 팀을 만드는 요청과 순서를 맞춘다.
     * READ_COMMITTED라서 잠금을 기다린 뒤의 조회에는 방금 만든 팀이 보인다.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Member update(long memberId, UpdateMemberRequest request) {
        var member = members.findByIdForUpdate(memberId)
                .orElseThrow(() -> new BusinessException(ErrorCode.UNAUTHORIZED));
        if ("".equals(request.phone()) && teamMembers.existsByMemberIdAndRole(memberId, TeamRole.LEADER)) {
            throw new BusinessException(ErrorCode.LEADER_PHONE_REQUIRED);
        }
        if (request.nickname() != null) {
            member.changeNickname(request.nickname());
        }
        if (request.phone() != null) {
            member.changePhone(request.phone().isEmpty() ? null : request.phone());
        }
        return member;
    }

    /**
     * 트랜잭션으로 묶지 않는다. 저장이 자기 트랜잭션에서 끝나야 unique 위반을 여기서 잡을 수 있다.
     */
    public Member signup(SignupRequest request) {
        if (members.existsByEmail(request.email())) {
            throw new BusinessException(ErrorCode.EMAIL_ALREADY_USED);
        }
        var member = new Member(request.email(), passwordEncoder.encode(request.password()),
                request.nickname(), request.phone());
        try {
            return members.saveAndFlush(member);
        } catch (DataIntegrityViolationException e) {
            // 위의 확인과 저장 사이에 같은 이메일이 먼저 저장된 경우. 최종 판단은 DB의 unique 제약이 한다.
            if (members.existsByEmail(request.email())) {
                throw new BusinessException(ErrorCode.EMAIL_ALREADY_USED);
            }
            throw e;
        }
    }
}
