package com.kickoff.global.page;

import java.util.List;
import java.util.function.Function;
import org.springframework.data.domain.Page;

/** 목록 응답의 공통 모양. 페이지 번호는 0부터 시작한다. */
public record PagedResponse<T>(List<T> items, int page, int size, long totalElements) {

    public static <E, T> PagedResponse<T> from(Page<E> page, Function<E, T> mapper) {
        return new PagedResponse<>(
                page.getContent().stream().map(mapper).toList(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements());
    }
}
