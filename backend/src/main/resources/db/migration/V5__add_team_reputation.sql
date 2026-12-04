-- 상대 팀을 고를 때 보는 신뢰 지표. 값은 평가와 노쇼 기능(PR 11)이 채우고, 그전에는 모두 0이다.
-- 매너 점수의 평균은 manner_score_sum / review_count로 계산한다(review_count가 0이면 평가 없음).
ALTER TABLE team
    ADD COLUMN manner_score_sum INT NOT NULL DEFAULT 0,
    ADD COLUMN review_count     INT NOT NULL DEFAULT 0,
    ADD COLUMN late_cancel_count INT NOT NULL DEFAULT 0,
    ADD COLUMN no_show_count    INT NOT NULL DEFAULT 0;
