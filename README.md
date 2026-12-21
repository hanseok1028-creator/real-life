# REAL LIFE — 대한민국 현실 인생 시뮬레이션

대한민국에서 태어나 한 사람의 인생을 살아 보는 모바일 우선 인생 시뮬레이션 게임입니다.
**2~10단계 전체가 실제로 작동하는 플레이 가능한 버전(v1.0.0)** 입니다.

- **기술**: React 19 + TypeScript + Vite + HTML/CSS + LocalStorage 저장 · PWA(홈 화면 앱 설치/오프라인) · Capacitor Android
- **화면**: 390×844 모바일 세로 화면, 메인 화면 100dvh 무스크롤
- **저장**: 자동 저장 + 수동 슬롯 3개 (`StorageAdapter` 인터페이스로 추상화 — 추후 Supabase 연동용)

## 실행 방법

```bash
cd real-life
npm install
npm run dev        # 개발 서버 (http://localhost:5173)
npm run typecheck  # npx tsc --noEmit
npm run build      # 타입체크 + 프로덕션 빌드 (dist/)
npm run preview    # 빌드 결과 미리보기 (http://localhost:4173)
npm run cap:sync   # 웹 빌드 후 Capacitor Android 프로젝트로 복사 (npm run build && npx cap sync android)
```

이 작업 환경에는 Node.js가 기본 PATH에 없어 `/workspace/.local/node/bin`의 Node 22.12.0을 사용했습니다.
일반 PC에서는 Node.js 20.19 이상이면 됩니다.

### E2E 플레이 테스트

`scripts/e2e_test.py`는 Playwright Chromium(390×844)으로 실제 플레이 전체 시나리오를 검증하고
`screenshots/{home,status,relations,map,settings}.png`를 갱신합니다.

```bash
npm run build
npx vite preview --port 4173 --host 127.0.0.1 &
REAL_LIFE_URL=http://127.0.0.1:4173/ python3 scripts/e2e_test.py
```

## PWA — 안드로이드 홈 화면에 앱으로 설치

프로덕션 빌드(`dist/`)는 PWA로 동작합니다. 주소창·앱스토어 없이 안드로이드 폰 홈 화면에 앱처럼 설치할 수 있습니다.

- **Manifest**: `public/manifest.webmanifest` — `REAL LIFE — 인생 시뮬레이션`, `standalone`, 세로 고정(`portrait`),
  테마 `#4c6ef5`, 배경 `#eef3ff`, 아이콘 192/512/maskable 512
- **아이콘**: `public/icons/` — `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, `favicon-32.png`
  (원본 일러스트는 `design/icon-source.png`)
- **Service Worker**: `public/sw.js` — 자체 구현(외부 의존성 없음), 캐시 `reallife-v1`.
  페이지 이동은 네트워크 우선 + 오프라인 시 캐시된 앱 셸 폴백, 해시 에셋·아이콘은 stale-while-revalidate.
  프로덕션 빌드에서만 등록(`src/services/pwa.ts`의 `registerServiceWorker`).
- **설치 안내**: 앱 안 `설정` 탭 맨 위의 **「📲 홈 화면에 앱으로 설치」** 카드.
  - 안드로이드 크롬이 `beforeinstallprompt` 이벤트를 주면 파란 설치 버튼이 나타나고, 누르면 바로 설치 창이 뜹니다.
  - 이벤트가 없으면 크롬 주소창 `⋮` → **홈 화면에 추가 / 앱 설치** 안내가 표시됩니다.
  - 이미 홈 화면 앱(standalone)으로 실행 중이면 **「✓ 앱으로 실행 중」**으로 바뀝니다.

### 설치 방법 (안드로이드 크롬)

1. 아래 GitHub Pages 주소(또는 배포한 HTTPS 주소)를 크롬으로 엽니다.
2. 앱의 `설정` 탭에서 **📲 홈 화면에 앱으로 설치** 버튼을 누르거나,
   크롬 주소창 오른쪽 `⋮` → **홈 화면에 추가** → **설치**를 선택합니다.
3. 홈 화면에 생긴 **REAL LIFE** 아이콘을 누르면 주소창 없는 전체 화면 앱으로 실행됩니다.
   한 번 연 뒤에는 인터넷이 없어도 저장된 게임을 이어서 할 수 있습니다.

> `vite.config.ts`의 `base: './'` 상대 경로 빌드라 `/real-life/` 같은 하위 경로(GitHub Pages)에서도
> manifest·아이콘·Service Worker가 모두 정상 동작합니다.

## GitHub Pages 자동 배포

`.github/workflows/deploy-pages.yml` 워크플로가 `main` 브랜치에 푸시(또는 Actions 탭에서 수동 실행)될 때마다
`npm ci` → `npm run build` 후 `dist/`를 GitHub Pages에 자동 배포합니다.

1. GitHub 저장소 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 설정합니다.
2. `main`에 푸시하면 `Deploy PWA to GitHub Pages` 워크플로가 실행되고,
   `https://<github-사용자명>.github.io/<저장소명>/` 주소로 PWA가 배포됩니다.
3. 그 주소를 안드로이드 크롬으로 열고 위 **설치 방법**대로 홈 화면에 추가합니다.

## Android APK 자동 빌드 (Capacitor + GitHub Actions)

Capacitor로 같은 웹 빌드를 안드로이드 네이티브 앱으로 감쌉니다.

- 설정: `capacitor.config.ts` — `appId: 'kr.reallife.app'`, `appName: 'REAL LIFE'`, `webDir: 'dist'`, `backgroundColor: '#eef3ff'`
- 네이티브 프로젝트: `android/` (앱 아이콘 `mipmap-*`·스플래시 `drawable-*/splash.png`는 `design/icon-source.png`에서 생성)
- 로컬 명령:
  ```bash
  npm run cap:sync              # npm run build && npx cap sync android
  cd android && ./gradlew assembleDebug   # Java 21 + Android SDK 필요 → app/build/outputs/apk/debug/app-debug.apk
  ```

### GitHub Actions로 APK 받기 (PC에 Android SDK 불필요)

`.github/workflows/build-apk.yml` 워크플로가 `main` 푸시 및 수동 실행(`workflow_dispatch`)마다
Node.js 22 + Java 21 + Android SDK를 준비하고 `npm ci` → `npm run build` → `npx cap sync android` →
`./gradlew assembleDebug`로 **디버그 APK**를 클라우드에서 빌드합니다.

1. `main`에 푸시하거나, GitHub 저장소 **Actions → Build Android Debug APK → Run workflow**를 실행합니다.
2. 빌드가 끝나면 실행 결과 페이지 하단 **Artifacts**에서 **`REAL-LIFE-debug-apk`**를 내려받습니다.
3. 압축을 풀면 `app-debug.apk`가 있습니다. 안드로이드 폰으로 옮겨 실행하고,
   「출처를 알 수 없는 앱 설치」를 허용하면 설치됩니다(디버그 빌드라 플레이 스토어 서명은 없습니다).

> 참고: 디버그 APK는 테스트·개인 설치용입니다. 플레이 스토어 배포용 릴리스 APK/AAB는 서명 키스토어가 필요합니다.

## 플레이 방법

1. **새 인생 시작**: 이름(성은 비워도 무작위)과 성별만 정하면 출생 지역(17개 시·도 중 무작위), 부모 2명,
   형제자매 0~4명, 가정환경 5단계, 유전·가족 특성이 정해지고 **개인 재산 0원**에서 시작합니다.
2. **메인 화면**: 상단(게임 날짜·시간·날씨·현재 돈/부모 재산 분리), 중앙(캐릭터·현재 장소·주변 환경·현재 상황),
   하단(빠른 행동 8개 + `시간 보내기`/`전체 행동`). 하단 네비게이션은 `상태` `관계` `지도` `설정` 4개 탭입니다.
3. **행동**: 식사·수면·공부·운동·놀이·친구 만들기·아르바이트·출근·취미 등은 각각 소요 시간이 있고
   시간이 흐르면 능력치·감정·날씨·NPC 일정·학교/직장·뉴스·사건이 함께 진행됩니다. 나이와 조건에 맞지 않으면
   이유를 표시하고 막습니다.
4. **성장**: `시간 보내기`로 하루/한 달/1년을 자동 일과와 함께 보낼 수 있으며, 도중에 인생 사건이 생기면 멈춥니다.
   만 7세 초등학교 입학 → 13세 중학교 → 16세 고등학교 → 19세 졸업 후 입시/진로 갈림길이 찾아옵니다.
5. **관계**: NPC별 `신뢰 · 친밀감 · 갈등 · 기억`이 분리 관리됩니다. 전화(15분), 문자(5분, 내용 키워드에 따라
   관계 변화), 단체 대화, 선물, 만나기, 화해, 고백, 청혼, 자녀 계획을 할 수 있고 NPC가 먼저 연락·약속을 제안합니다.
6. **지도**: 동네 장소(집·학교·직장·병원·마트·공원·헬스장·도서관·카페·은행·주민센터 등)를 이동(20분)하고
   장소별 행동을 합니다. 다른 지역으로 여행(고속버스·기차·비행기, 시간·비용 소모)하면 지역이 해금됩니다.
7. **설정**: 테마(라이트/다크), 글자 크기(보통/크게), 저장·불러오기, 새 인생 시작(덮어쓰기 경고), 저장 상태 확인.

## 핵심 규칙 (기존 설정 준수)

| 항목 | 구현 |
| --- | --- |
| 출생 국가 | **대한민국 고정** |
| 출생 지역 | 17개 시·도 중 **무작위** (시작 후 공개) |
| 부모 | 항상 **2명** (나이·직업·성격·재산·외모·특성·능력치·유전 특성) |
| 형제자매 | **0~4명 무작위** (나이·성별·외모·특성·성격) |
| 가정환경 | `매우 어려움 / 어려움 / 보통 / 여유로움 / 매우 여유로움` 5단계 |
| 재산 | **부모 재산과 플레이어 개인 재산 분리**, 출생 시 개인 재산 **0원** |
| 인생 단계 | 정확히 7단계: **`신생아 / 유아 / 아동 / 청소년 / 성인 / 중년 / 노년`** |
| 핵심 능력치 | 8개(0~100): `건강, 체력, 지능, 사회성, 외모, 자신감, 정신적 회복력, 기술 능력` |
| 별도 필드 | 성격, 재능, 유전·가족 특성, 감정·정신 상태(기분·스트레스), 경험, 숙련도 10종, 평판, 병환 |
| 가짜 버튼 금지 | 모든 버튼은 실제 상태 변화·이동·대화·저장 등 동작을 수행 (불가능한 행동은 이유를 표시하고 비활성) |

## 단계별 구현 요약

- **2단계 캐릭터 생성·출생·가족**: 이름/성별(무작위+직접입력), 무작위 출생 지역, 부모 2명·형제자매 0~4명 생성,
  가정환경 5단계, 부모 능력치·외모에서 유전 능력치 계산, 유전 특성 상속, 출생 사건·첫 일기·초기 대화 자동 기록.
- **3단계 능력치·가족**: 8개 능력치 + 성격·재능·감정·경험·숙련도·평판, 가계도 뷰, 부모/형제자매 상세 정보,
  부모 재산과 내 재산 분리 표시.
- **4단계 시간·행동**: 게임 달력(연·월·일·시·분) 기반 하루 24시간 진행. 행동별 소요 시간, 날씨/계절,
  NPC 일정, 학교·직장 시간표, 공휴일·생일·약속 일정, 뉴스가 같은 시간 체계로 함께 진행. 나이/조건 제한.
- **5단계 NPC·인간관계**: NPC가 이름·나이·성별·외모·성격·능력치·가족·직업·재산·목표·감정·기억·관계·일정 보유,
  플레이어와 무관하게 매월 자율적으로 취업·이직·연애·결혼·출산·이사·은퇴·별세 진행. 선연락·약속 제안,
  전화·문자·단체 대화 UI(내용·기억·감정 변화 연동). 친구에게 **놀자고 연락 / 연인·배우자에게 데이트 신청**
  (오늘·내일·주말 + 10:00~20:00 시간, 공원·카페·마트·도서관·우리 집·스튜디오 장소), 약속 30분~정각
  상대 선연락과 내 선연락(출발·도착·+30분·취소), 장소 웹툰 배경 위 플레이어·NPC 투샷 **만남 씬**(선택형
  대화 주제·직접 입력·장소별/연인 전용 활동·헤어지기 추억·일기·타임라인 기록).
- **6단계 학교·직업**: 유치원(3~6세), 초·중·고(출석·성적·시험·친구·졸업), 대학 입시와 대학교(강의·학점·등록금·졸업),
  12종 정규직(취업 조건·자격증·경력·월급·근무 시간·승진·퇴사·이직·실업·은퇴), 아르바이트 5종, 자격증 5종.
- **7단계 경제·생활**: 용돈(주간, 가정환경·나이 반영), 아르바이트·월급(3.3% 원천징수, 25일 지급), 예금(연 3% 이자),
  소비, 독립(월세·보증금), 내 집 마련(지역별 집값), 자동차(면허·유지비), 대출(한도·원리금·이자·학자금 대출), 생활비·재산세.
- **8단계 세계·사건·기록**: 17개 지역(물가·취업 기회·집값·월세·산업·거리), 여행(버스·기차·비행기, 시간·비용, 지역 해금),
  지역별 장소, 타임라인, 일기/기억, 일정·달력, 목표/꿈 14종, 선택과 결과가 있는 인생 사건 15종,
  기념일·공휴일·약속, 뉴스/사회, 나이·건강·사건 흐름에 따른 자연스러운 엔딩과 인생 요약(수동 종료 버튼 없음).
- **9단계 저장·불러오기**: 전체 게임 상태를 LocalStorage에 자동 저장 + 수동 슬롯 3개로 저장/불러오기/삭제.
  새 인생 시작 시 기존 자동 저장 덮어쓰기 경고, 수동 슬롯 보존. `StorageAdapter` 인터페이스 유지.
- **10단계 전체 연결·검증**: 타입체크·빌드 오류 0, Playwright 실플레이 시나리오 통과, 콘솔/페이지 에러 0,
  메인 100dvh 무스크롤(776px = 776px @ 390×844), 스크린샷 5종 갱신.

## 주요 파일 구조

```
real-life/
├─ index.html                       # PWA 메타태그(manifest·theme-color·apple-touch-icon)
├─ package.json / tsconfig.json / vite.config.ts
├─ capacitor.config.ts              # Capacitor Android 설정 (kr.reallife.app)
├─ design/icon-source.png           # 앱 아이콘 원본 일러스트
├─ public/
│  ├─ manifest.webmanifest          # PWA 매니페스트
│  ├─ sw.js                         # 오프라인 Service Worker (reallife-v1)
│  └─ icons/                        # 192/512/maskable/apple-touch/favicon
├─ android/                         # Capacitor Android 네이티브 프로젝트 (mipmap 아이콘 적용)
├─ .github/workflows/
│  ├─ deploy-pages.yml              # GitHub Pages 자동 배포
│  └─ build-apk.yml                 # Android 디버그 APK 자동 빌드
├─ screenshots/                     # 검증 스크린샷 (390×844, 2x)
│  ├─ home.png / status.png / relations.png / map.png / settings.png
│  ├─ hangout-park.png / hangout-date.png / chat-promise.png   # 약속·만남 씬·문자 약속
│  ├─ pwa-icon.png / settings-pwa.png   # PWA 아이콘·설치 카드
├─ scripts/
│  └─ e2e_test.py                   # Playwright 전체 플레이 검증 스크립트
└─ src/
   ├─ main.tsx / App.tsx            # 라우팅(홈·4탭·새 인생·엔딩 오버레이·모달) + SW 등록
   ├─ services/pwa.ts               # beforeinstallprompt 훅·Service Worker 등록
   ├─ types/
   │  ├─ game.ts                    # 전체 도메인 타입
   │  └─ storage.ts                 # StorageAdapter 인터페이스
   ├─ constants/
   │  ├─ lifeStages.ts              # 신생아/유아/아동/청소년/성인/중년/노년
   │  ├─ abilities.ts               # 8개 능력치·10개 숙련도
   │  ├─ traits.ts                  # 성격·재능·유전/가족 특성·NPC 직업풀
   │  ├─ names.ts / regions.ts / jobs.ts / education.ts / places.ts
   │  ├─ hangouts.ts                # 약속 장소·시간, 만남 대화 주제, 장소·연인 전용 활동, 빠른 말풍선
   │  ├─ goals.ts / events.ts / news.ts / preview.ts / navigation.ts
   ├─ services/
   │  ├─ character.ts               # 새 인생·부모·형제자매·유전 생성
   │  ├─ rng.ts / time.ts / core.ts # 시드 난수, 게임 달력·날씨, 기록/능력치 공용
   │  ├─ world.ts                   # 시간 진행 엔진(날/월/생일/사건/건강/종료/시간 건너뛰기)
   │  ├─ actions.ts                 # 행동 목록·실행
   │  ├─ relations.ts               # 관계·전화·문자·선물·약속·NPC 자율 인생
   │  ├─ education.ts               # 입학·수업·시험·입시·졸업·등록금
   │  ├─ career.ts                  # 취업·출근·야근·승진·퇴사·알바·자격증
   │  ├─ economy.ts                 # 생활비·월급·용돈·예금·대출·주거·자동차·월 정산
   │  ├─ travel.ts                  # 장소 이동·지역 여행·해금
   │  ├─ events.ts                  # 인생 사건 선택·목표 판정·자연 엔딩
   │  ├─ save.ts                    # 자동/수동 슬롯 저장·불러오기
   │  └─ storage/                   # LocalStorageAdapter · StorageAdapter 진입점
   ├─ state/
   │  ├─ GameStateContext.tsx       # 상태·자동 저장·모든 액션
   │  └─ useGameState.ts
   ├─ components/                   # TopStatusBar, BottomNav, Avatar(단계별), SceneBackdrop,
   │                                # Overlays(사건·확인·토스트·엔딩), HangoutOverlay(약속 장소 만남 씬), ScreenHeader, AbilityBar, Icons
   ├─ screens/                      # Home, Status, Relations, Map, Settings, NewLife
   ├─ styles/                       # tokens/base/layout/home/screens/game/hangout.css
   ├─ utils/format.ts
   └─ assets/fonts/                 # RealLifeSans.woff2 (Noto Sans CJK KR 부분 집합, SIL OFL 1.1)
```

## 저장 구조와 확장

- `StorageAdapter` 인터페이스: `get`, `set`, `remove`, `isAvailable`, `inspect`
- 현재 구현: `LocalStorageAdapter` — `real-life.settings`, `real-life.save.auto`, `real-life.save.slot.1~3`
- `src/services/storage/index.ts`에서 내보내는 `storage` 한 줄만 SupabaseAdapter 등으로 교체하면
  화면·게임 로직 변경 없이 클라우드 세이브로 전환할 수 있습니다.
- `vite.config.ts`의 `base: './'` 상대 경로 빌드로 Capacitor WebView 래핑에 적합합니다.

### 아직 외부 연동이 필요한 부분

- **실제 Supabase 서버 연결**: 인터페이스와 LocalStorage 구현만 있으며 Supabase 프로젝트·인증·테이블은 연결하지 않았습니다.
- **Capacitor 네이티브 빌드**: `android/` 프로젝트와 GitHub Actions APK 빌드 워크플로는 포함되어 있습니다.
  (이 저장소를 만든 컨테이너에는 Java/Android SDK가 없어 로컬 `./gradlew assembleDebug` 실행은 하지 못했고,
  실제 APK 산출은 GitHub Actions의 `Build Android Debug APK` 워크플로에서 이뤄집니다.)
- **실제 날씨 API**: 날씨는 게임 세계의 계절·날짜·시드로 생성되는 게임 내 날씨입니다(외부 API 미연동).

## 폰트

`src/assets/fonts/RealLifeSans.woff2`는 Noto Sans CJK KR(Regular)에서 한글·라틴·기호를 부분 집합으로 추출한
웹폰트입니다. 라이선스는 같은 폴더의 `OFL-NotoSansCJK.txt` (SIL Open Font License 1.1)를 따릅니다.
