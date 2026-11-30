package com.kickoff.member.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;

@Entity
public class Member {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String email;

    /** BCrypt 해시. 원문 비밀번호는 저장하지 않는다. */
    @Column(nullable = false, length = 100)
    private String password;

    @Column(nullable = false, length = 20)
    private String nickname;

    @Column(length = 11)
    private String phone;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    protected Member() {
    }

    public Member(String email, String encodedPassword, String nickname, String phone) {
        this.email = email;
        this.password = encodedPassword;
        this.nickname = nickname;
        this.phone = phone;
        this.createdAt = Instant.now();
    }

    public void changeNickname(String nickname) {
        this.nickname = nickname;
    }

    /** null이면 전화번호를 지운다. */
    public void changePhone(String phone) {
        this.phone = phone;
    }

    public Long getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    public String getPassword() {
        return password;
    }

    public String getNickname() {
        return nickname;
    }

    public String getPhone() {
        return phone;
    }
}
