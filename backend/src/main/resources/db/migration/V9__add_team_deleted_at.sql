-- 경기를 한 팀은 지우지 않고 가린다(이름 "알 수 없음", 팀원·초대 코드 제거). 가린 시각을 남긴다.
ALTER TABLE team ADD COLUMN deleted_at DATETIME(6) NULL;
