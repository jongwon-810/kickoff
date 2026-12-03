package com.kickoff.stadium.service;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.stadium.domain.Stadium;
import com.kickoff.stadium.repository.StadiumRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StadiumService {

    private static final int MAX_KEYWORD_LENGTH = 30;
    private static final int MAX_PAGE_SIZE = 50;

    private final StadiumRepository stadiums;

    public StadiumService(StadiumRepository stadiums) {
        this.stadiums = stadiums;
    }

    /** 이름이나 주소에 검색어가 들어 있는 구장을 이름 순으로 돌려준다. 검색어가 올바르지 않으면 INVALID_INPUT. */
    @Transactional(readOnly = true)
    public Page<Stadium> search(String keyword, int page, int size) {
        var trimmed = keyword.strip();
        boolean validKeyword = !trimmed.isEmpty() && trimmed.codePointCount(0, trimmed.length()) <= MAX_KEYWORD_LENGTH;
        if (!validKeyword || page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        return stadiums.search("%" + escapeLike(trimmed) + "%", PageRequest.of(page, size));
    }

    @Transactional(readOnly = true)
    public Stadium get(long stadiumId) {
        return stadiums.findById(stadiumId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
    }

    /** 검색어의 %, _를 와일드카드가 아니라 글자로 찾게 한다. 이스케이프 문자는 StadiumRepository.search와 같은 '!'이다. */
    private static String escapeLike(String keyword) {
        return keyword.replace("!", "!!").replace("%", "!%").replace("_", "!_");
    }
}
