# 오늘의 공부 운세 카드

하루 한 장 **공부 부적 카드**를 뽑아 오늘의 학습 미션·응원 메시지·생각 질문을 받고, 교실에서는 같은 날 같은 **우리 반 카드**로 짧게 이야기하는 가벼운 의식 앱입니다.

**배포 주소**: https://wbmaker2.github.io/study-fortune-card/

- 점술·예언이 아니라 응원과 행동 제안만 담았습니다. 화면·카드·PNG·인쇄물·프로젝터에 `재미와 응원을 위한 카드 · 미래를 예언하지 않아요`를 항상 표시합니다.
- **백엔드 없음**: 로그인·서버·API·광고·결제·AI 생성이 없고, 모든 기록은 기기의 브라우저 저장 공간에만 남습니다. 외부 요청 0건, CSP `connect-src 'none'`.
- 외부 이미지·글꼴·CDN 없이 동작하며, 첫 방문 뒤에는 인터넷 연결 없이도 전체 기능을 쓸 수 있습니다(PWA).
- 카드 **96장**: 기본 48장 + 계절 팩 4종(시험 기간·방학·새 학기·마음 충전, 각 12장). 설정에서 팩을 바꾸면 팩별 덱·도감·의향을 따로 관리하고, **하루 한 장은 모든 팩을 합쳐서** 지킵니다.

설계 문서: [`docs/design/study-fortune-card.md`](docs/design/study-fortune-card.md) · 개선·발전 방향: [`docs/IMPROVEMENT-ROADMAP.md`](docs/IMPROVEMENT-ROADMAP.md) · 구현 계획: [`docs/implementation-plan-2026-12-25.md`](docs/implementation-plan-2026-12-25.md) · 변경 내역: [`docs/UPDATELOG.md`](docs/UPDATELOG.md)

## 실행

```bash
npm install
npm run dev        # 개발 서버
npm run build      # 타입 검사 + 프로덕션 빌드 (dist/)
npm run preview    # 빌드 결과 미리 보기
```

## 확인

```bash
npm run validate:cards                    # 카드 96장(팩 5개) 개수·길이·금지어·중복 검증
npm run validate:cards -- --require-reviewed  # 교사 검수(teacher-reviewed) 않은 카드가 있으면 실패
npm test                                  # Vitest 단위 테스트
npx playwright test                       # E2E: Chromium 전체 + WebKit·Firefox 핵심(@core) + axe 접근성
npm run audit:lighthouse                  # 빌드 후 Lighthouse 접근성 90점 이상 확인
```

CI: `.github/workflows/ci.yml`이 push·PR마다 카드 검증 → 단위 테스트 → 빌드 → 3개 브라우저 E2E → Lighthouse를 실행합니다.
배포: `.github/workflows/deploy-pages.yml`이 `main` 브랜치에 푸시될 때마다 카드 검증 → 단위 테스트 → 빌드 후 GitHub Pages로 자동 배포합니다.

## 주요 기능

| 화면 | 내용 |
| --- | --- |
| 홈 `#/home` | 오늘 날짜, 현재 카드 팩, 덱/오늘 뽑은 카드, 도감 진행, 우리 반 카드 버튼, 어제 미션 회고, 다른 팩에서 오늘 카드를 뽑았을 때 안내 |
| 오늘의 카드 `#/card` | 카드 앞면, `오늘 이 미션 해볼래요`, PNG 저장, 문장 복사, 인쇄, 카드 읽어주기(TTS, 지원 기기), 팩 완성 축하 |
| 도감 `#/collection` | 팩별 그리드, 분류 필터, 잠긴 카드, 만난 카드 다시 보기, 도감 인쇄, 미니 카드 인쇄로 이동 |
| 우리 반 카드 `#/class` | 날짜+팩으로 정해지는 학급 카드, 프로젝터 큰 글씨, 도전 +1/−1/0으로, 전체 화면, PNG, 인쇄, 질문 크게 보기(1분·3분 타이머·질문 인쇄) |
| 미니 카드 인쇄 `#/print` | A4 한 장에 8장씩(2×4) 접이식 미니 카드, 8장마다 쪽 나눔, 인쇄 버튼 |
| 설정 `#/settings` | 테마(종이/밤), 글자 크기, 모션 줄이기, 카드 팩 고르기, 최근 30일 돌아보기, JSON 백업 내보내기·불러오기, 두 번 확인하는 초기화 |
| 도움말 `#/help` | 점술이 아니라는 안내, 도움 요청 문구, 분류·카드 팩 소개, 사용법, 1차시 수업 꾸러미·가정 연계 안내, 기기·개인정보, 인쇄 |

그 밖에: 새 서비스 워커가 준비되면 "새 버전이 준비됐어요" 배너, 여러 탭 상태 동기화(`storage` 이벤트), 자정 날짜 변경 감지, 모션 줄이기에서 모든 애니메이션·펄스 끄기.

## 저장 키 (`localStorage`, 모두 `study-fortune:v1:` 접두사)

| 키 | 내용 |
| --- | --- |
| `deck` | 지금 고른 팩의 섞인 덱 순서·바퀴 |
| `draws` | 지금 고른 팩의 날짜별 뽑은 카드 (최근 365일) |
| `collection` | 지금 고른 팩에서 만난 카드 ID |
| `intentions` | 지금 고른 팩의 날짜별 의향·회고 (최근 60일) |
| `classCounts` | 오늘 도전 인원 숫자 (`{ date, count }`) |
| `settings` | 테마·글자 크기·모션 줄이기 |
| `packs` | 활성 팩, 다른 팩들의 기록 묶음, 마지막으로 뽑은 날짜/팩(하루 한 장 잠금) |

- 카드팩에 없는 ID·형식이 깨진 값은 읽을 때 정리합니다.
- 백업 파일(`schemaVersion: 2`)에는 모든 팩의 기록·마지막 뽑기·설정이 들어가며, 불러올 때 모든 값을 다시 검증합니다(최대 512KB).

## 구조

```
index.html
public/               manifest, 아이콘, 파비콘
src/
  main.ts             셸·라우팅·포커스·날짜 점검·서비스 워커 업데이트 배너·탭 동기화
  app/                store(상태·저장·팩·백업), router, ui-state, view-context
  domain/             cards(검증), deck, class-card, intention, collection, class-counts,
                      settings, date, backup(팩 메타·백업), stats(30일 요약), text(복사·TTS), types
  data/cards.json     기본 팩 48장
  data/packs/*.json   계절 팩 4종 (exam, vacation, new-term, recharge) 각 12장
  data/packs.ts       모든 팩 묶음
  storage/local.ts    localStorage 래퍼
  ui/                 홈·카드·도감·우리 반·설정·도움말·미니 카드 인쇄·회고·PNG·업데이트 내역·타이머·아이콘
  styles/main.css     Lo-Fi 인쇄소 스타일 + 인쇄(@media print) 스타일
scripts/
  validate-cards.mjs  카드 검증 스크립트 (--require-reviewed)
  banned-words.json   교사가 추가·수정할 수 있는 금지어 목록 (73개)
  generate-icons.mjs  PWA 아이콘 PNG 생성
  audit-lighthouse.mjs Lighthouse 접근성 확인
tests/unit/           도메인·스토어·팩·백업·통계·타이머 단위 테스트
tests/e2e/            Playwright E2E + axe 접근성 검사
docs/                 설계 문서, 로드맵, 구현 계획, 업데이트 내역
```

## 카드 문구 고치기

1. `src/data/cards.json`(기본 팩) 또는 `src/data/packs/*.json`(계절 팩)에서 카드 문구를 고칩니다.
2. `scripts/banned-words.json`에 금지어를 더하거나 줄입니다.
3. `npm run validate:cards`로 확인합니다. 문구가 바뀌면 `docs/UPDATELOG.md`에 날짜와 카드 ID를 기록합니다.
4. 교실에서 쓰기 전에 교사가 96장 문구의 톤(부정·불안·차별·의료·점술 표현이 없는지)을 한 번 읽어 검수하고, 검수를 마친 카드는 `"review": "teacher-reviewed"`로 바꿔 주세요. 모두 검수한 뒤 `npm run validate:cards -- --require-reviewed`로 확인할 수 있습니다.
5. 상단의 "업데이트 내역" 모달은 `docs/UPDATELOG.md`를 그대로 읽어 보여 줍니다.

## 배포

`main` 브랜치에 푸시하면 `.github/workflows/deploy-pages.yml`이 `dist/`를 GitHub Pages(`https://wbmaker2.github.io/study-fortune-card/`)로 배포합니다. 자산 경로는 상대 경로(`base: "./"`)라 하위 폴더 배포에서도 동작하고, 빌드가 만든 `sw.js`가 앱 셸 전체를 미리 캐시합니다. 빌드 결과 `index.html`에는 다음 CSP가 들어갑니다.

```
default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'
```

## 이번 범위에서 남겨 둔 것

- **다국어(영어) 카드 팩·UI**: 기본 48장+계절 48장과 전체 UI 문구의 번역·표현 검수가 필요해 별도 작업으로 남겼습니다. 팩이 JSON으로 분리되어 있어 `en` 팩과 UI 문자열 표를 추가하는 방식으로 확장할 수 있습니다.
- **실시간 우리 반 카드판**: 서버(백엔드)가 반드시 필요해 백엔드 없음 원칙에 따라 넣지 않았습니다.
- **실기기 수동 QA**: VoiceOver·NVDA·iOS·Android 실기기 확인은 자동화로 완전히 대체할 수 없어 출시 전 체크리스트로 남겼습니다(자동 axe 검사·3개 브라우저 E2E·320px/1366px/1920px·인쇄 미디어 테스트로 보완).
