# PR D-3-1 모집글 목록과 카드

- 브랜치: `feat/d3-posts-redesign` (`main`에서 땄습니다)
- 설계서: [모집글 화면 개편 설계](../superpowers/specs/2026-12-08-post-redesign-design.md), 계획서: [D-3 구현 계획](../superpowers/plans/2026-12-08-d3-posts-redesign.md) 묶음 A
- 모집 탭의 **목록 카드**와 **날짜 묶음**을 새 디자인으로 바꿨습니다. 프론트만 바뀌고 API·백엔드는 그대로입니다. 상세·신청(B), 쓰기(C), 우리 팀 글(D)은 뒤 묶음입니다.
- 커밋과 푸시는 종원이 직접 합니다.

## 무엇이 바뀌나

- **카드(`PostCard`)**: 시각이 가장 크게 나오고(`14:00 – 16:00 2시간`), 그 아래 팀(이니셜 원 + 이름 + `지역 · 실력`), 구장(+거리), 기록 칩 순으로 읽힙니다. 참가비 방식은 오른쪽 위 칩입니다.
  - 기록 칩은 `매너 4.6`(평가 전이면 `매너 평가 전`)과 `노쇼·당일 취소 없음`입니다. 노쇼나 당일 취소가 있으면 두 건수를 붉은 칩으로 보여 줍니다.
  - 팀 이니셜은 이름에서 `FC`를 뺀 첫 글자입니다(`FC 번개` → `번`). 이름이 `FC`뿐이면 `F`로 대신합니다.
  - 내 팀이 올린 글이면 이름 옆에 `우리 팀` 칩이 붙습니다.
- **목록(`HomePage`)**:
  - **시간순**이면 한국 시간 날짜별로 묶습니다. 머리는 `12월 9일 수요일` + 상대일 칩(`오늘`·`내일`·`모레`·`D-n`) + `N개`.
  - **거리순·매너순**이면 묶지 않고 평평한 목록입니다. 묶으면 정렬이 깨지므로, 대신 카드가 `12/13 일`처럼 날짜를 직접 보여 줍니다.
  - 로그인했을 때만 `GET /members/me/teams`를 불러 `우리 팀`을 가립니다. 로그아웃 상태에서는 부르지 않습니다.
- **`postRules.ts`**: 화면 규칙을 순수 함수로 뺐습니다. `teamInitial`, `relativeDayLabel`, `formatMatchDate`, `groupPostsByDay`, `mannerChip`, `recordChip`.
- **`index.css`**: 옛 `.post-card*`를 새 카드 모양으로 바꾸고 `.post-group*`, `.record-chip`을 더했습니다.

마이그레이션, 새 에러 코드, 새 엔드포인트는 없습니다.

## 읽는 순서

| 순서 | 파일 | 볼 것 |
|---|---|---|
| 1 | `frontend/src/pages/postRules.ts` | 새 함수 여섯 개. `relativeDayLabel`이 `now`를 인자로 받는 점, `groupPostsByDay`가 **이어진** 같은 날만 묶는 점 |
| 2 | `frontend/src/pages/postRules.test.ts` | 자정 경계, 지난 날짜(`''`), 이름이 `FC`뿐인 팀 |
| 3 | `frontend/src/components/PostCard.tsx` | 한 `<Link>` 안의 읽는 순서, `mine`·`showDate` |
| 4 | `frontend/src/components/PostCard.test.tsx` | 칩 문구, 붉은 기록 칩 |
| 5 | `frontend/src/pages/HomePage.tsx` | `PostList`의 시간순 묶음 / 그 외 평평한 목록 분기, `useMyTeams`를 로그인 때만 켜는 곳, `now`를 `useState`로 고정 |
| 6 | `frontend/src/pages/HomePage.test.tsx` | 새 describe 두 개(날짜 묶음, 우리 팀 표시) |
| 7 | `frontend/src/index.css` | `.post-card*` 교체 구간과 `.post-group*` |

## 확인한 것

- `npx vitest run` 전체 33개 파일, 448개 통과. `npm run build` 통과(큰 청크 경고는 이전부터 있던 것).
- 브라우저(390px 폭)로 목록을 직접 확인했습니다. 시간순은 `12월 9일 수요일 · 내일 · 2개` 머리 아래 카드, 거리순은 머리 없이 카드마다 날짜가 붙습니다.

## 확인해 주세요

- 새 문구: 상대일 칩(`내일`·`D-n`), `노쇼·당일 취소 없음`, `매너 평가 전`.
- 날짜 묶음 머리가 시간순에서만 나오는 점(거리순·매너순은 카드 날짜).
- 팀 이니셜 원이 이름 첫 글자라 같은 글자의 팀이 겹쳐 보일 수 있는 점.

## 제안 커밋 메시지

```
feat: 모집글 목록 카드와 날짜 묶음 리디자인

- 카드: 시각 → 팀 → 구장 → 기록 칩 순으로 읽히게 바꿈, 우리 팀 칩 추가
- 시간순 목록은 날짜별로 묶고 상대일 칩을 붙임, 거리순·매너순은 카드에 날짜 표시
- 화면 규칙(이니셜, 상대일, 날짜 묶음, 기록·매너 칩)을 postRules로 분리
```
