package com.kickoff.stadium.service;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.stadium.domain.Stadium;
import com.kickoff.stadium.repository.StadiumDistance;
import com.kickoff.stadium.repository.StadiumRepository;
import java.util.Locale;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StadiumService {

    private static final int MAX_KEYWORD_LENGTH = 30;
    private static final int MAX_PAGE_SIZE = 50;
    private static final int MAX_RADIUS_METERS = 20_000;
    private static final double METERS_PER_DEGREE_FOR_BOX = 111_000;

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

    /**
     * 중심 좌표에서 반경(미터) 안의 구장을 가까운 순으로 돌려준다.
     * 위도 -90~90, 경도 -180~180, 반경 1~20,000이 아니거나 페이지 값이 올바르지 않으면 INVALID_INPUT.
     */
    @Transactional(readOnly = true)
    public Page<StadiumDistance> searchNearby(double lat, double lng, int radius, int page, int size) {
        // NaN은 모든 비교가 거짓이라 "범위 안이면 통과" 꼴로 써야 걸러진다.
        boolean validPoint = lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
        if (!validPoint || radius < 1 || radius > MAX_RADIUS_METERS || page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        var pageable = PageRequest.of(page, size);
        var box = boundingBox(lat, lng, radius);
        var total = stadiums.countWithinRadius(box, lat, lng, radius);
        var items = stadiums.findWithinRadius(box, lat, lng, radius, size, pageable.getOffset());
        return new PageImpl<>(items, pageable, total);
    }

    /**
     * 반경을 덮는 사각형을 WKT(위도 경도 순서)로 만든다. 공간 인덱스로 후보를 줄이는 용도라
     * 반경 안의 구장이 하나라도 빠지면 안 되므로, 1도를 실제(약 111,195m)보다 짧은 111,000m로 잡아 조금 크게 만든다.
     * 위도 폭은 반경 그대로이고, 경도 폭은 구의 기하로 구한다(극에 가까울수록 넓어지고, 극을 덮으면 전 경도).
     */
    public static String boundingBox(double lat, double lng, int radius) {
        double angularRadius = Math.toRadians(radius / METERS_PER_DEGREE_FOR_BOX);
        double minLat = Math.max(-90, lat - Math.toDegrees(angularRadius));
        double maxLat = Math.min(90, lat + Math.toDegrees(angularRadius));
        double ratio = Math.sin(angularRadius) / Math.cos(Math.toRadians(lat));
        double halfWidth = ratio >= 1 ? 180 : Math.toDegrees(Math.asin(ratio));
        double minLng = lng - halfWidth;
        double maxLng = lng + halfWidth;
        // 극을 덮거나 날짜변경선을 넘으면 반대편까지 가야 하므로 전 경도로 본다(구장은 서울뿐이라 드문 경우다).
        if (ratio >= 1 || minLng < -180 || maxLng > 180) {
            minLng = -180;
            maxLng = 180;
        }
        // 숫자는 지수 표기(1.0E-5)가 나오지 않게 소수점 표기로 쓴다.
        return String.format(Locale.ROOT, "POLYGON((%1$.8f %3$.8f, %2$.8f %3$.8f, %2$.8f %4$.8f, %1$.8f %4$.8f, %1$.8f %3$.8f))",
                minLat, maxLat, minLng, maxLng);
    }

    /** 검색어의 %, _를 와일드카드가 아니라 글자로 찾게 한다. 이스케이프 문자는 StadiumRepository.search와 같은 '!'이다. */
    private static String escapeLike(String keyword) {
        return keyword.replace("!", "!!").replace("%", "!%").replace("_", "!_");
    }
}
