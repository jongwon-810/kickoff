-- 팀 소개와 상대에게 보여 줄 프로필. 모두 비어 있을 수 있다.
-- 포메이션은 경기 방식(11인·6인)마다 쉼표로 이은 값이고, 먼저 오는 것이 대표다. 요일과 시간대도 쉼표로 잇는다.
ALTER TABLE team
    ADD COLUMN intro             VARCHAR(80) NULL,
    ADD COLUMN formations_eleven VARCHAR(30) NULL,
    ADD COLUMN formations_six    VARCHAR(30) NULL,
    ADD COLUMN play_days         VARCHAR(70) NULL,
    ADD COLUMN play_times        VARCHAR(40) NULL;
