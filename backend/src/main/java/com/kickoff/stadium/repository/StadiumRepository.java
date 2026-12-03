package com.kickoff.stadium.repository;

import com.kickoff.stadium.domain.Stadium;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface StadiumRepository extends JpaRepository<Stadium, Long> {

    /**
     * 이름이나 주소가 pattern과 맞는 구장. 이름 순, 같으면 id 순이다.
     * pattern의 이스케이프 문자는 '!'이다(StadiumService.escapeLike). 백슬래시는 HQL 문자열에서 뜻이 모호해 쓰지 않는다.
     */
    @Query("select s from Stadium s where s.name like :pattern escape '!' or s.address like :pattern escape '!'"
            + " order by s.name, s.id")
    Page<Stadium> search(String pattern, Pageable pageable);

    /**
     * 반경 검색의 조건. 사각형(:box, WKT는 위도 경도 순서)으로 공간 인덱스를 써서 후보를 줄이고,
     * 실제 거리(미터)로 반경 안인지 다시 거른다. 사각형은 반경을 덮는 모양이라 반경 밖 후보가 섞인다.
     * 성능 측정 테스트가 같은 조각으로 EXPLAIN을 하므로 상수로 둔다.
     */
    String NEARBY_FROM_WHERE = " from stadium where MBRContains(ST_GeomFromText(:box, 4326), location)"
            + " and ST_Distance_Sphere(location, ST_SRID(POINT(:lng, :lat), 4326)) <= :radius";

    /** 반경 안의 구장을 가까운 순으로, 같은 거리면 id 순으로. 위치 컬럼을 직접 써야 해서 네이티브 SQL이다. */
    @Query(value = "select id, name, address, region, latitude, longitude, surface, source,"
            + " ST_Distance_Sphere(location, ST_SRID(POINT(:lng, :lat), 4326)) as distanceMeters"
            + NEARBY_FROM_WHERE + " order by distanceMeters, id limit :limit offset :offset", nativeQuery = true)
    List<StadiumDistance> findWithinRadius(String box, double lat, double lng, int radius, int limit, long offset);

    @Query(value = "select count(*)" + NEARBY_FROM_WHERE, nativeQuery = true)
    long countWithinRadius(String box, double lat, double lng, int radius);
}
