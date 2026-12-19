# CLAUDE.md — 만능 학교 투표 (Firebase + GitHub Pages, 저장소 adsvote)

선거·작품 투표·순위 매기기·찬반 설문을 하나로 하는 학교 투표 웹앱. **여러 투표를 동시에** 열 수 있다(투표마다 설정·투표 대상·후보·표가 따로, 학급 인원·직책·교직원 코드는 학교 공통). 결과는 개표방송(막대·달리기·수영·자동차)으로 발표.
처음엔 2026-12 한려초 정보통신윤리교육주간 **공익광고 투표**(작품 2편 고르기 + 자기 반 몰표 보정)로 만들었고, 그 설정은 기본값으로 그대로 돌아간다.

## 1. 한눈에 보기

| 파일 | 하는 일 |
|---|---|
| `index.html` + `js/vote.js` + `css/vote.css` | 투표(아이패드). `?p=투표ID` 면 그 투표로 바로, 없으면 plist 의 **열린 투표 카드**(하나뿐이면 바로 들어감, 처음 화면에 '다른 투표 하기'). 첫 화면 버튼 = 투표 대상(groups) 순서. how=tally: 교직원 코드 → 반 → 개별 투표와 같은 카드(썸네일 누르면 재생) + 카드 아래 − 숫자 ＋ 로 손 든 수(0보다 크면 카드 강조) / how=ind: 반 → 번호 → 고르기 (stuPin 이면 🔑 PIN 6자리 → 반·번호 확인 → 고르기, 끝나면 다시 PIN 화면) / how=staff: 코드 → 직책 → 고르기. **👀 미리 보기 공개**(config.preview, 2026-12-14): 투표가 닫혀 있고 preview 면 처음 화면 대신 `previewScreen` — 후보·작품 카드(썸네일·번호·제목·설명, 누르면 재생, 투표 단추 없음)를 `listIds()` 차례로(작품 = **제목 가나다순** — 번호 순서는 반 순서와 겹칠 수 있어서, 선거 후보 = 기호순) + 🔍 제목 찾기 + 📺 모두 보기, '내 작품이 빠졌거나 틀렸으면 선생님께' 안내. 반·모둠 이름은 안 보임. 열린 투표 목록에도 '👀 미리 보기'로 나옴(plist.pv). **닫혀 있고 미리 보기도 아니면 작품을 보여 주지 않는다**(처음 화면 📺 모두 보기는 열려 있을 때만, 투표가 닫히거나 미리 보기가 끝나면 열려 있던 영상 창 `V.pl` 도 닫음 — 2026-12-14 고침). **규칙도** `polls/$p/works` 는 **열림 또는 미리 보기일 때만** 읽힘(관리자는 언제나) → vote.js `syncWorks` 가 그때만 works 를 구독하고 닫히면 끊고 비움(규칙이 끊으면 onErr 로 비우고 1.5초 뒤 다시 확인). 반·번호를 고르는 중에 닫히면 처음 화면으로. 종류별 화면: pick(카드 N개, 섞음) · elect(기호 번호, 1명 / **부문 선거**면 부문 제목 줄 + 부문마다 1명, 같은 부문을 또 누르면 바꿈, 거수 입력은 부문마다 합계 ≤ 학생 수) · rank(고른 순서 = 1위…, 섞음) · survey(질문 + 큰 보기 버튼) |
| 🔢 **보여 주는 차례** (2026-12-15, vote.js `listIds`) | 처음 화면 📺 모두 보기 · 👀 미리 보기 · 담임 일괄 입력: 작품 투표(pick·rank)는 **제목 가나다순**, 선거는 (부문 →) **기호 번호순**, 설문은 번호순. 투표 화면의 pick·rank 는 지금처럼 **사람마다 섞는다**(앞에 나온 작품이 유리하지 않게) |
| `admin.html` + `js/admin.js` + `css/admin.css` | 관리자. 머리의 열기·닫기 단추 아래 **[👀 미리 보기]**(닫혀 있을 때만 보임, config.preview 켜고 끄기 — 투표를 열면 저절로 꺼짐). 맨 위 **🗂️ 투표 고르기**(select) + **[📦 보관하기 / ↩ 보관 풀기]**(2026-12-15, 닫힌 투표만, `plist.ar` — 고르기 목록이 '진행·준비 중' / '📦 보관함' 두 묶음, 보관한 투표는 머리 아래 안내 띠, 데이터는 그대로라 결과·기록·CSV·공개 모두 됨, 보관하면 미리 보기는 끔, 열려고 하면 보관을 풀지 묻기) + [＋ 새 투표 만들기](지금 투표의 종류·점수·투표 대상 복사 또는 기본값, 후보·표는 복사 안 함). `selectPoll` 이 투표마다 데이터(PKEYS)만 다시 구독. 처음 들어올 때 예전 '투표 하나' 데이터를 `migrateOld` 로 polls/p1 에 옮김. 📊 결과(참여 현황·단순 득표/설정 점수 두 순위·반별 몰표 보정 표·개표방송 공개·CSV) / 🎬 후보·작품(링크 한꺼번에 읽어오기 → 카드에 반·모둠·제목, 하나씩 추가는 유튜브·그림·설명 선택, 목록 위 [📋 영상 링크 모아 보기] = 번호순으로 한 줄에 하나 `ytLinksModal`, '번호·제목 같이' 선택·복사) / 📋 투표 기록(지우기, 비밀투표면 🔒 + 실명 기록 지우기) / ⚙️ 설정(제목·종류·개수·순위 점수·질문·1위 문구·비밀투표·점수 방식·투표 대상·교직원 코드·학급·직책·🛡️ 보안 규칙(복사·콘솔 링크·최신 확인)·초기화) / 🔗 주소 |
| `result.html` + `js/result.js` + `css/result.css` | 개표방송(교실 TV). `?p=` 투표의 `public/result`만 읽음(없으면 가장 최근 공개 — 📦 보관한 투표는 빼고, 다른 공개 결과는 처음 화면 버튼 — 📦 보관한 투표는 결과 화면에 내지 않는다(2026-12-17, 주소 ?p= 로만). 🧪 샘플 미리보기 단추(`demoRow`)는 공개 전·자동 마감 기다리는 화면에도 있고, 샘플 중·샘플 결과 화면엔 늘 [↩ 기다리는 화면으로 / 실제 결과로]. 샘플을 보다가도 `demoGuard`(1초마다)가 자동 마감 1분 전·함께 시작이 걸린 진짜 결과가 오면 샘플을 끝내고 돌려보낸다). 연출(3D 🏃 달리기(기본) · 🏊 수영 · 🏎️ 자동차 + 2D 📺 방송 막대 · 🏃 달리기 — 예전 이름 '3d'·'swim'·'car' 는 `normTheme` 이 3D 로 바꿈, 3D 를 못 켜면 같은 종목 2D)·시간 고르기 → 3·2·1 → 시간순으로 표 더하기 → 1위 + 꽃가루 + 순위표(3D 는 시상대). **⏰ 함께 시작**(2026-12-14, `public/result.go` = 서버 시각 ms): 관리자 📊 공개 칸 '⏰ 함께 시작' 시각(오늘, 15초 뒤부터 — `goFrom`)을 넣어 공개하면, 이 결과 링크를 연 모든 화면이 `goWait`(남은 시간 큰 숫자) → 서버 시계(`FB.now`)에 맞춘 3·2·1 → 정한 시각에 동시에 개표. 개표 시간은 공개 때 고른 것으로 고정, **연출은 기다리는 화면에서 교실마다 바꿀 수 있음**(`RS.goTheme`, 그림만 달라 함께 보기에 문제없음 — 3D 는 늦게 준비되므로 시작 순간 `thNow` 로 다시 정함, 예전엔 처음 그릴 때 3D 가 안 됐으면 끝까지 2D 였다), 멈춤·결과로·결과만 바로 보기는 숨김(다른 교실보다 먼저 1위를 알지 않게). 늦게 연 화면은 지난 만큼 건너뛰고 이어서(`race(th, P, late)`), 끝난 뒤 연 화면은 바로 결과. 끝난 뒤 [다시 보기]는 그 교실 혼자(`RS.solo`). 공개 뒤에도 [⏰ 위 시각으로 바꾸기]·[함께 시작 끄기]. **🔒 잠금**(2026-12-14 j): 함께 시작이면 admin `pubWrite` 가 ev·rows·winners·winWorks 를 `polls/{pid}/sealed` 로 떼어 두고 public/result 엔 `seal:1` 만 — 규칙이 서버 `now >= go - 3000` 일 때만 sealed 읽기 허용 → 시각 전엔 결과 화면도 순위를 모름(예전엔 다 받아 둬서 시계·개발자 도구로 미리 보였다). result.js `getSeal` 이 2.5초 전부터 받으러 가고, 받은 뒤 출발(못 받으면 '1'에서 기다림). 시각 바꾸기·끄기는 `fullPub` 로 합쳐 다시 `pubWrite`. **샘플로 시험**: 샘플 처음 화면 '⏰ 함께 시작 시험 [15초 뒤]·[1분 뒤]'(고른 연출·시간으로) · 주소 `?demo=pick&go=30`(30초 뒤) · `&at=1430`(오늘 그 시각 — 두 교실에서 같은 주소를 열어 맞는지 보기) · 관리자 [⏰ 샘플로 함께 시작 시험 ↗](함께 시작 칸에 시각이 있으면 at, 없으면 go=30). 샘플 시각은 Firebase 가 없으면 이 기기 시계(`nowMs`). **🧪 샘플 미리보기**: `?demo=1`(선거)·`?demo=pick`·`?demo=survey` 또는 처음 화면 버튼 — `makeDemo` 가 표·선두 교체·저학년 투표함이 섞인 가짜 결과를 만든다(Firebase 안 씀, 샘플 중엔 공개 결과가 와도 화면 유지) |
| ⏰ **자동 마감·개표** (2026-12-16, admin.js `autoTick`·`autoHtml`·`publishWith`) | 바쁠 때: 📊 결과 탭 '⏰ 자동 마감·개표'에 마감 시각(오늘, 1분 뒤부터)을 넣어 [예약하기] → `config.closeAt`(서버 ms) + `config.auto`(그때 고른 기준·연출·개표 시간·순위표·점수·반 이름, JSON 글자). ① 그 시각부터 **보안 규칙이 서버 시각으로 새 표(votes·svotes·tallies)를 거절**하고 `cfgOf().open` 이 false(`ended`) → 학생 화면 1초마다 확인해 '투표가 끝났어요', 목록(plist.ca)에서도 빠짐. ② **관리 화면이 열린 기기**가 마감 3초 뒤 `auto` 를 지우고(다른 관리 화면이 또 하지 않게) open:false → 마감까지의 표로 `publishWith` 공개, ⏰ 함께 시작 = 마감 + 30초(`AUTO_LEAD`). 결과 페이지는 plist.ca 가 있고 그 뒤 공개가 없으면 `autoWait`(마감까지 카운트다운 → '개표 준비 중') → 공개되면 보통 함께 시작 화면. **결과 계산엔 투표 원본(관리자만 읽음)이 필요해서 ②는 관리 화면이 켜져 있어야 한다** — 꺼져 있으면 투표만 닫히고, 다음에 관리 화면을 열 때 곧바로 공개. 부문 선거는 자동 개표 안 됨(부문마다 공개). 마감 뒤 [투표 열기] = 예약 끄고 다시 열기, 수동으로 닫아도 예약은 남음(예약 취소 단추). 공개 칸 선택값은 표가 들어와 다시 그려도 유지(tabResult keepV) |
| `js/stage3d.js` | 🏟️ 3D 운동장(모듈, three.js 0.170 CDN) — **와글와글 팀게임(teamgamewagle) `js/stage3d.js`에서 가져와 줄인 것**(밤 운동장·꼬마 캐릭터·툰 재질·이름표 겹침 풀기). `Stage3D.ready(labels, nums, kind)`(kind = run·swim·car) → `race(values, max, tags, lead, live, plates)` → `podium(top, rest)`, `show(on)`, `setTop(px)`. 경기장(`buildTrack`)은 종목마다: 흙빛 트랙 / 수영장(물이 몸을 덮음·레인 로프·출발대·도착 벽, 자유형 `swim`·물에 서기 `tread`) / 아스팔트·연석(차에 태움 `gear`, `drive`). 셋 다 **출발·도착 아치** + 땅에 '출발'. 시상대 때는 경기장을 숨김(잔디 위). WebGL 없음·짧은 변 420px 미만·`?3d=0` 이면 `Stage3D.on=false` → 2D 달리기. **후보 11개~ 는 3D 에 마지막 점수 상위 10개만**(2026-12-17, result.js `lanesOf` — 레인은 번호순, 등수·득표율은 전체 기준. 함께 시작이면 순위가 잠겨 있어 잠금이 풀린 뒤(약 2.5초 전) 캐릭터를 세움 `ready3d`). 3D 결과 화면 오른쪽 **📋 순위표**(`sideRank` = 공개한 rows 그대로 — 관리자 '마지막 순위표'가 '전체'여야 모든 작품이 나옴, 점수는 showScore), `podium(top, rest, sx)` 의 sx 로 무대를 순위표 자리만큼 왼쪽으로. 샘플 `?demo=many`(14편). **[⏩ 결과로]·[결과만 바로 보기]는 그 공개를 이 기기에서 끝까지 한 번 본 뒤에만**(`seenRes`, localStorage `av_seen_{pid}_{at}` — 샘플은 늘 보임, [잠깐 멈춤]은 그대로) |
| `setup.html` + `js/setup.js` + `css/setup.css` | 다른 선생님 공유용: `#guide` 앱 소개 / `#connect` Firebase 연결 |
| `js/common.js` | 공통: fbReady·toast·store·esc·openModal, **TYPES·cfgOf**(설정 읽기, 빈 값 기본값), 기본 학급·투표 대상·직책, `picksOf`(p1…p5, 예전 a/b), `optLabel`, `parseYT`, **`calcScores`** |
| `js/fb.js` | Firebase 연결(모듈). 다른 파일은 SDK 대신 `window.FB`만 쓴다. 저장 키 `av_fb`. **경로 바꾸기**: `FB.setPoll(pid)` 뒤 `POLL_KEYS`(config·groups·cmode·works·votes·voted·svotes·svoted·tallies·tallied·anon·public)로 시작하는 경로는 자동으로 `polls/{pid}/…` (update('',{…})는 키마다). 화면 코드는 예전처럼 'config' 라고 쓴다. 안 바꾸는 `get0`·`update0` 도 있음 |
| `js/config.js` | `DEFAULT_FB` 연결 코드 (adsvote 프로젝트, 비밀 아님) |
| `database.rules.json` | 보안 규칙 — setup.html·⚙️ 설정 [규칙 복사]가 이 파일을 그대로 복사해 준다. **바꾸면 Firebase 콘솔에 다시 게시해야 함**. 맨 끝 `_rv/{버전}` 은 읽기 확인용: admin.js `RULES_VER` 과 같은 글자일 때만 읽힘 → 설정 화면 ✅/⚠️. **규칙을 바꾸면 둘 다 올린다** |
| `tools/test-score.cjs` | 점수 계산 시험: `node tools/test-score.cjs` |
| `tools/e2e.py` + `tools/fake/*.js` | 🧪 흐름 시험(2026-12-16): `python3 tools/e2e.py` → '모두 통과 ✅'. **진짜 js/fb.js 를 그대로 쓰고** 그 밑의 Firebase SDK(gstatic)·REST 주소만 가짜로 바꾼다(가짜 DB 가 규칙 핵심 흉내: 작품 읽기·잠금 시각·표 한 번·자동 마감). 학생 투표·접속 아끼기·자동 마감·관리자 예약 공개·결과 화면(가볍게/REST 막힘)·샘플. 새 경로·규칙을 만들면 `tools/fake/firebase-database.js` 의 canRead/canWrite 도 함께 |
| 🔌 **접속 아끼기** (2026-12-16, fb.js `FB.save`·`peek`·`goLite`·`sub`) | 무료 Firebase 는 **동시에 붙은 기기 100대**까지(탭 하나 = 1대, 못 늘림) → 전교가 한꺼번에 투표하거나 모든 교실이 결과 화면을 열면 넘을 수 있다. ① **투표 화면 = 아끼기**(`FB.save()`): 평소엔 `goOffline`, 고르는 화면(처음·반·번호·직책·PIN)을 누를 때 4초·읽기/쓰기 동안·처음 화면에 켜 둔 기기는 30~50초마다 3.5초만 붙는다. 작품을 고르는 동안(가장 긴 시간)은 끊겨 있고 받아 둔 데이터로 움직인다. 표는 붙은 뒤 서버가 받아야 '완료'. 처음 데이터를 다 받기 전엔 끊지 않는다. ② **결과 화면 = 가볍게**(`FB.goLite()`): 서버 시계만 받고 끊은 뒤 REST 로 — 작은 목록 `plist` 를 5초마다, 공개 도장 `plist/{pid}/pub`(admin `pubWrite` 가 공개·시각 바꾸기·끄기 때마다 새로 찍음)이 바뀌면 `public/result` 를 **한 번** 받는다(그림이 들어 있어 클 수 있어 자주 받지 않음), `public/result/go` 는 15초마다(옛 관리 화면 대비), 잠금(sealed)도 REST. REST 가 두 번 연달아 안 되면 저절로 실시간(`goLive`). ③ 관리 화면은 늘 붙어 있음. `?live=1` = 둘 다 끄기. 일부러 끊어 둔 동안은 빨간 연결 띠를 띄우지 않는다. **새로 FB.on 을 쓰면 아끼기 화면에선 5초 붙었다 끊긴다 — 계속 들어야 하는 것이 생기면 peek 주기를 본다** |

빌드 도구 없음. 고치고 푸시하면 GitHub Pages에 그대로 올라간다.
**Pages는 최대 10분 캐시** → js/css를 고치면 html 네 개의 `?v=날짜+글자`를 함께 올린다 (예 `20261212d` → `20261212e`).

## 2. 상태 흐름

```
관리자: 처음 비밀번호 → 기본값 자동(설정 = 작품 2개 + 몰표 보정 / 투표 대상: 1~3학년(일괄 1-1·2-1·3-1·3-2) · 4~6학년(개별) · 교직원 / 학생 25명 / 직책 19개)
        예전 데이터면 빠진 config.type·pick·self와 groups만 채운다(start)
      → ⚙️ 종류·점수 방식·투표 대상·코드 → 🎬 후보·작품 → 시험 투표 → ⚠️ 초기화 → [투표 열기]
투표: 대상 버튼 → (반·번호 / 코드·직책 / 코드·반) → 고르기(정확히 pick개) → 확인 → 완료
관리자: [투표 닫기] → (비밀투표면 📋 실명 기록 지우기) → 📊 기준·연출·시간 골라 [결과 공개] → result.html [개표 시작]
여러 투표: 관리자 🗂️ 로 투표를 바꿔 가며 각각 열고 닫는다. 학생은 열린 투표 카드 또는 투표별 QR(?p=).
config.open=false면 투표·일괄 입력이 규칙에서 막힌다. 표가 하나라도 있으면 종류·개수·표 있는 반의 방식은 못 바꾼다.
```

## 3. 점수 (js/common.js `calcScores(works, ballots, tallies, opt)`)
- **부문 선거**(예: 전교회장 = 차기 6학년 1명 + 차기 5학년 1명): `config.secs = '차기 6학년,차기 5학년'`(2~5개, 아니면 지움) → `cfgOf().secs` 배열, pick = 부문 수. 후보 `works.sec` = 부문 번호(1부터, 부문마다 기호 1번부터). 표 p1 = 1부문 후보 … (규칙·`calcScores(opt.secs)` 둘 다 확인, 틀린 표는 뺌). 순위·1위는 부문마다. 관리자 공개는 **부문 하나씩**(pSec → 제목에 ' · 부문', opts·ev·total 그 부문만).
- **단순 득표(raw)**: 1번 고름 = 1. 거수 입력도 손 하나 = 1.
- **설정 점수(score)** = 순위 점수(rank일 때 `pts[i]`, 아니면 1) × 그룹 가중치(`useW`일 때) × 자기 반 보정 w(`self`일 때)
  - 자기 반 보정(반마다, 점수 기준): `b = 그 반 작품 수 ÷ 전체`, `r = 자기 반에 준 점수 ÷ 그 반이 준 점수`, `허용선 = min(1, tol × b)`, `r ≤ 허용선`이면 w=1, 넘으면 `허용선 ÷ r`. 반 없는 작품·반 없는 투표자는 보정 없음.
  - 거수 입력: rank는 "가장 좋은 1개에 손" = 1위 점수, 그 밖은 손 하나 = 한 번 고름. 합계 상한 = 학생 수 × (rank면 1, 아니면 pick).
  - 교직원 직책에 `5-1`·`5학년 1반`이 들어 있으면 그 반 투표자로 본다(보정용). 가중치는 교직원 대상의 w.
- 순위: 점수 높은 순, 같으면 번호 순, 같은 점수 같은 등수(1,1,3) → 공동 1위.
- `events`: 시간순 [시각, 작품ID, raw, score, 투표한 반, 일괄이면 1] → 개표방송.
- 반반 섞기(득표 50% + 보정 50%)는 상한선이 사라져 몰표가 다시 이득이므로 쓰지 않기로 함. 너그럽게는 허용 배수로.

## 4. Firebase 데이터 구조

학교 공통은 최상위, 투표마다 다른 것은 `polls/{pid}/` 아래(아래 표의 config~public). 규칙도 `polls/$p` 아래에서 `root.child('polls/' + $p + '/config/…')` 처럼 자기 투표를 본다.

```
plist/{pid}                {t:제목, o:순서, open, pv?(👀 미리 보기 공개 중), ar?(📦 보관함), ico, pub?(공개 시각), at}  누구나 읽기 — 학생 첫 화면·결과 페이지의 투표 목록. admin `syncList` 가 config 에 맞춰 씀
adm                        데이터 없음. 관리자만 읽기 → 로그인 확인용
polls/{pid}/pins/{PIN6}     '반/번호'(예 '6-1/07') — 🔑 학생 PIN 투표(config.stuPin). 관리자만 전체 읽기·쓰기, 학생은 자기 PIN 하나만 읽기(목록 못 봄). 🔗 주소 탭에서 만들기·인쇄(pinCardInit). votes 에 k(PIN)가 함께 저장되고 규칙이 pins/{k} === '$cls/$num' 확인. 실명 기록 지우기는 k 를 안 옮김
polls/{pid}/cmode/{g-c}    ind|tally — 이 투표에서 그 반의 방식(예전 classes/{c}/mode 자리). 화면은 mergeMode 로 classes[c].mode 에 합쳐 씀
(예전 최상위 config·votes… 자리는 관리자만 읽기·쓰기 — 옮기기용으로만 남김)
secret/pin                 관리자 비밀번호 (아무도 못 읽음)
secret/staff               교직원 코드 (아무도 못 읽음). 교직원 투표·일괄 입력 기록의 k와 규칙이 비교
hosts/{uid}                이 기기가 넣은 비밀번호 → 규칙이 secret/pin과 비교해 관리자로 인정
config                     {title, open, type:pick|elect|rank|survey, pick:1~5(규칙이 표 개수 확인에 씀, elect는 1 또는 부문 수), rankPts:"3,2,1", secs?(부문 선거),
                            self, tol, useW, secret, question, prize, stuPin?(학생 PIN 투표), preview?(👀 미리 보기 공개 — 닫혀 있을 때 후보만 보여 줌), view?(card|half — 후보 보기: 기본/사진 왼쪽·글 오른쪽 반반, 글은 fitText 로 칸에 맞춤), at, keyAt}  누구나 읽기
groups/{gID}               {name, sub, ico, how:ind|tally|staff, w(0~10), o(순서), cls:{'5-1':true}}  = 첫 화면 버튼. 반은 한 그룹에만, staff 그룹은 하나만
classes/{g-c}              {n, nums:{01:true…}}  학교 공통. (mode 는 이제 polls/{pid}/cmode)
staff/{sNN}                {r:직책, o, cls?}
works/{wID}                {no, title, sec?(부문 번호), cls?, team?, desc?, yt? | img?(https 주소 또는 📷 첨부 사진 data:image/jpeg;base64 ≤200000자 — common.js shrinkPhoto 가 긴 변 480px로 줄임, 공개 저장소에 안 올림), at}  열림·미리 보기일 때만 읽기(관리자는 언제나, 화면엔 번호·제목·설명만)
votes/{g-c}/{번호2자리}     {p1…pK, at, k?(PIN 모드)}  관리자만 읽기. 열림·처음·ind 반·nums 번호일 때 한 번. K = config/pick, 서로 다름, 실제 작품
voted/{g-c}/{번호}          시각 — ✓ 표시(누구나 읽기). votes가 있을 때만 쓰기
svotes/{sNN} · svoted      {p1…pK, at, k} / 시각
tallies/{g-c} · tallied    {counts:{wID:수}, at, k} / 시각. 각 수 ≤ n
anon/{aID}                 {c?, s?, p1…, at}  실명 기록 지우기 뒤의 익명 표(관리자만)
_rv/{RULES_VER}            데이터 없음. 규칙 버전 확인용(읽기만 허용)
sealed                     ⏰ 함께 시작일 때 시각 전까지 잠그는 {ev, rows, winners, winWorks}. 규칙: 관리자 또는 서버 now ≥ public/result/go − 3초
public/result              개표방송용 사진(함께 시작이면 ev·rows·winners·winWorks 대신 seal:1): {title, type, mode, unit, showScore, showCls, prize, question, theme, dur, opts{id:{no,title,cls?,yt?|img?}},
                            ev[[초, id, 값, 반(일괄만)]], rows[{id,no,title,cls?,score,rank}], winners[반], winWorks[id], total, t0, at, go?(⏰ 함께 시작 서버 시각 ms)}
```

## 5. 고칠 때 지킬 것
- 코드 응답은 **전체 파일**로. 주석은 한국어로 "무엇을, 왜". 화면 문구는 존댓말, 초등학생이 읽을 수 있게.
- 새 Firebase 경로·필드를 만들면 `database.rules.json`도 함께(필드마다 `$other: false`라 빠뜨리면 저장이 거절됨). 사용자에게 **규칙 다시 게시**를 꼭 알린다.
- 투표 저장 순서: `votes` → `voted`(규칙이 votes 존재 확인) — 꼭 차례로. 지울 때는 둘을 함께.
- **투표 화면에 반·모둠 이름을 보여 주지 않는다**. pick·rank는 순서 섞기를 없애지 않는다.
- 투표 원본(votes·svotes·tallies·anon)에 `.read`를 넓히지 않는다. 결과는 `public/result` 사진으로만. 개인 표의 사건(ev)에는 반을 붙이지 않는다(비밀 보장 — 일괄 입력만 반 표시).
- 아래 고정 막대처럼 입력 칸 바로 옆 버튼이 있는 곳은 막대를 **통째로 다시 그리지 않는다**(change → 다시 그리기 → 누른 버튼이 사라짐). 글자·disabled만 바꾼다.
- 3D 개표는 **옆에서 보는 화면: 출발 왼쪽(START_X=-15) → 도착 오른쪽(FINISH_X=15)**, 트랙 길이 30(짧으면 어색함). 값 ÷ 최종 1위 값만큼 x로 나아감. 레인 = 후보 고정(1번이 맨 뒤=화면 위). 레인 전광판은 왼쪽 세로 칸(각 레인 높이에 맞춤). **머리 위 이름표는 짧게(메달 + 번호)**, 이름·표·득표율은 화면 왼쪽 **레인 전광판**(`.s3-plate`, 출발선 왼쪽에 레인마다 한 칸) — 머리 위에 다 쓰면 옆 레인끼리 겹쳐 %가 가려졌다. 머리 위 이름표는 달리는 중에도 겹치면 한 단씩 위로(지난 단 유지 → 깜박임 없음), HUD(`setTop`) 밑으로는 안 들어감. HUD는 한 줄(제목 | 개표율), 알림·버튼은 HUD 바로 아래. 카메라 `raceCam` 은 앞쪽 위에서 비스듬히 출발 아치~도착 아치가 한 화면(왼쪽 전광판 자리 남김), 시상대는 위 1위 띠 자리만큼 아래로(0.19).
- 🎥 **3D 중계 감독**(2026-12-19, 문제 이어달리기·와글와글과 같은 방식 — stage3d `direct`·`aim`, 개표 중 `race(…, live=true)` 에서만): wide(예전 raceCam 한 화면) → chase(옆에서 무리를 따라감) → hero(1위 가까이) → wide → low(도착 쪽 땅에서) … (`ROT`). 1위가 바뀌면 그 후보에 붙는다. 개표가 끝나면(live=false) 다시 wide 고정 + 1위 말고는 'jog'(제자리 뛰기, 달리기 종목). 화면 밖 이름표는 숨김.
  **wide 가 아닐 때 왼쪽 레인 전광판은 순위판으로 바뀐다**(`placePlates`: 등수 `ranks` = result.js rankOf 순서대로 왼쪽 위에 쌓이고 줄이 미끄러지며 자리 바꿈, `.s3-plate` transition). 전광판 아래에 득표율 막대(`.pbar` — 후보 색 그라데이션·반사광·흐르는 줄무늬·끝 불빛).
- 2D 레인(막대·달리기)은 남는 화면을 다 쓰고 글자·아이콘이 줄 높이에 맞춰 커진다(`.track` container-type:size, `cqh / var(--lanes)`) — 다 같이 보는 TV용. 와글 쪽 캐릭터·운동장을 고치면 여기에도 옮길지 본다.
- 개표방송 레인(run·swim·car)은 자기 레인 고정(작품 > 10개일 때만 순위대로), 막대는 0.8초마다만 순서 바꿈 — 비슷한 점수에서 줄이 겹쳐 깜박이지 않게.
- Firebase SDK가 거부하는 것: 빈 경로 `''`(fb.js가 최상위로 처리), 한 update 안 겹치는 경로, `undefined`, 키의 `. # $ [ ] /`.
- 점수 규칙을 바꾸면 `tools/test-score.cjs`도 고치고 돌린다.

## 🧰 공용 도우미 `appkit.js` · 홈 화면 아이콘 · vendor (2026-12-16, 자체개발앱 공용 — rules-card.js 처럼 여러 앱이 같은 파일)
- **확인·입력 창**: 브라우저 기본 `confirm`·`prompt` 대신 `await AK.confirm(글, {danger, ok, cancel})` · `await AK.prompt(글, {value, password})` · `await AK.alert(글)` — **부르는 함수는 async**. 새 코드에 기본 창을 쓰지 않는다(아이패드에서 투박하고 전체 화면이 풀림). 시험에서는 `window.__AK_AUTO = true`(늘 '예') 또는 AK 대역.
- **새 버전 알림**: 서버 html 에 적힌 `appkit.js?v=` 가 지금 화면 것보다 새것이면 아래에 '🔄 새 버전이 나왔어요' 알약(누르면 새로 고침), 5분 넘게 덮어 두었다 다시 연 화면은 글을 쓰는 중이 아니면 저절로 새로 고침. **appkit.js 태그의 ?v 도 다른 파일과 함께 올려야 알림이 뜬다.** 방해하면 안 되는 화면은 `data-fresh="off"`.
- **연결 끊김 띠**: 인터넷이 끊기면 위에 띠(`AK.net(false)` 로 앱이 직접 알릴 수도). 자기 띠(#conn)가 있는 화면은 `data-net="off"`.
- **🏠 홈 화면 아이콘**: `icons/icon-180·512.png`(직접 그린 그림) + `manifest.webmanifest`. display 는 일부러 `browser`(홈 화면에 추가해도 사파리로 열림 — standalone 은 로그인·저장이 사파리와 따로 놀고 다른 앱으로 가는 새 탭이 겹친 창으로 열린다).
- **📦 바깥 도구는 `vendor/` 에**(학교망이 외부 주소를 막아도 열리게, 같은 버전 파일 그대로): three.js 0.170 `three.module.min.js`(3D 개표 — stage3d.js 가 vendor 를 먼저, 못 읽으면 CDN) · qrcodejs 1.0.0 `qrcode.min.js`. 글꼴(Jua·Pretendard)과 Firebase SDK 는 그대로 CDN — 글꼴은 못 받아도 기기 글꼴로 보이고, Firebase 는 서버가 막히면 어차피 못 쓴다. 버전을 올릴 때는 파일을 바꿔 넣는다.
- **♿** 밝은 화면 고정(`color-scheme:light`) · 기기의 '움직임 줄이기'를 따른다(css 끝).
- `result.html` 은 `data-fresh="off"`(개표방송 중 알림이 뜨면 안 됨). 시험 `tools/e2e.py` 는 `__AK_AUTO` 로 확인 창을 자동 통과(⑥에서만 진짜 창을 누름).
