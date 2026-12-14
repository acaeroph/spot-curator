# AGENTS.md — PinNote (`spot-curator`) 공용 에이전트 가이드 (Gemini & Claude Code)

> **단일 원본 문서 (Single Source of Truth)**:
> `CLAUDE.md`는 이 파일(`AGENTS.md`)을 가리키는 심볼릭 링크입니다.
> **Gemini(Antigravity)**와 **Claude Code** 모두 이 파일 하나를 기준으로 작업하며, 세션을 마칠 때 반드시 하단 **[6. 작업 인수인계 로그]**를 최신 상태로 업데이트해 다음 에이전트가 바로 이어받을 수 있게 하세요.

> **작업 범위 주의**: 반드시 `/Users/minkicho/Desktop/codex/spot-curator` 폴더 안에서만 작업하세요. 상위 폴더의 다른 프로젝트(`structure_analysis/`, `foam-gui/`)는 절대 수정하지 마세요.

---

## 1. 프로젝트 개요

- **프로젝트 경로**: `/Users/minkicho/Desktop/codex/spot-curator`
- **GitHub 저장소**: `https://github.com/acaeroph/spot-curator` (브랜치: `main`)
- **목표**: 샤오홍슈(小红书)와 인스타그램에서 수집·정리한 글로벌 **뷰티(`beauty`) · 맛집/카페(`food`) · 세계 여행/포토스팟(`travel`)** 정보를 API 키 없이 지도 기반으로 탐색하고 코스(경로선)로 관리하는 반응형 웹 앱.

---

## 2. 기술 스택 & 실행 명령어

- **Framework**: Next.js 15 (App Router), React 19, TypeScript
- **Styling**: Tailwind CSS v4, `lucide-react`
- **Map**: `leaflet` (API 키 불필요 — **Esri World Street Map** 기본, **OpenStreetMap**, **Esri Satellite** 3종 무료 전환 + 픽셀 거리 기반 핀 클러스터링)
- **Storage**: `data/db.json` (메모리 캐시 + `mtimeMs` 변경 자동 감지 + 원자적 파일 쓰기)

```bash
cd /Users/minkicho/Desktop/codex/spot-curator
npm install
npm run dev        # http://localhost:3000
npm run typecheck  # tsc --noEmit
npm run build      # next build  → 결과는 .next-build/ (개발 서버의 .next/ 와 분리)
```

> **빌드 폴더 분리**: `next.config.ts`가 `next dev`는 `.next/`, `next build`·`next start`는 `.next-build/`를 쓰도록 나눠 둡니다. 그래서 개발 서버가 켜져 있어도 `npm run build`를 마음껏 돌려도 됩니다. 이 설정을 되돌리지 마세요. (예전에는 빌드가 `.next/`를 덮어써 실행 중인 개발 서버 화면의 CSS가 깨졌습니다.)
> 개발 서버 화면이 깨졌다면: 개발 서버 종료 → `rm -rf .next` → `npm run dev` 재시작.

---

## 3. 주요 파일 구조

| 경로 | 역할 |
|---|---|
| `AGENTS.md` (`CLAUDE.md` 심볼릭 링크) | Gemini · Claude Code 공용 프로젝트 규칙 & 인수인계 로그 |
| `data/db.json` | 스팟(`spots`) 및 코스(`courses`) 영구 저장소 (`mtimeMs` 감지로 파일 수정 시 서버 재시작 없이 즉시 반영) |
| `src/types/index.ts` | `Spot`, `Course`, `Category`, `SourcePlatform`, `IngestDraft` 타입 정의 |
| `src/lib/store.ts` | JSON 파일 기반 저장소 (`getSpots`, `addSpot`, `addSpotsBatch`, `updateSpotImage`, `deleteSpot`, `getCourses`, `addCourse`) |
| `src/lib/constants.ts` | 카테고리/출처 메타데이터 및 도시별 지도 줌/좌표 프리셋 (`CITY_COORDS`) |
| `src/lib/parser.ts` | API 키 없는 샤오홍슈/인스타 원문·링크 자동 정리 파서 및 도시 프리셋 (`CITY_PRESETS`) |
| `src/components/MapView.tsx` | Leaflet 지도, Esri/OSM/위성 전환, 픽셀 기반 핀 클러스터링, 코스 번호 핀 & 경로선(Polyline), 좌표 클릭 피커, 화면 영역 콜백(`onBoundsChange`) |
| `src/components/SpotExplorer.tsx` | 메인 Split View, 헤더의 **도시 드롭다운(기본 런던)** + 검색, 카테고리 필터, **목록 = 지도에 보이는 영역의 스팟**(검색 중에는 영역 무시), 코스 생성 바, `?admin` 관리 모드 |
| `src/components/SpotDetailModal.tsx` | 스팟 상세 드로어, 에디토리얼 폴백 카드, 구글 지도 버튼, (관리 모드에서만) 사진 URL 등록(`PATCH /api/spots`)·삭제 |
| `src/components/IngestModal.tsx` | 단건 원문/링크 자동 정리 업로드 + 사전 정리 JSON 일괄 업로드 모달 |
| `src/app/api/spots/route.ts` | `GET`, `POST`(단건/배치), `PATCH`(사진 URL 수정), `DELETE` |
| `src/app/api/courses/route.ts` | `GET`, `POST`, `DELETE` |
| `src/app/api/ingest/route.ts` | `POST` URL 메타데이터 + 원문 텍스트 파싱 |

---

## 4. 데이터 추가 및 품질 규칙 (필수 준수)

### 4.1 저작권 안전한 사진 정책 (매우 중요)
- **절대 엉뚱한 공용 스톡 사진이나 다른 가게 사진을 억지로 매칭하지 마세요.**
- **유지/등록 허용 사진**:
  1. 실제 그 장소가 100% 확실한 **Wikipedia / Wikimedia Commons CC·퍼블릭 도메인 사진**
  2. 사용자가 직접 제공한 저작권 프리/본인 촬영 이미지 URL
- **실제 CC 사진이 없는 개별 카페·맛집·뷰티 매장**:
  - `imageUrl`을 반드시 빈 문자열 `""`로 두세요.
  - UI가 자동으로 저작권 0% **에디토리얼 컬러 카드**를 표시하고, 상세 화면의 `구글 지도` 버튼으로 실제 사진·길찾기를 볼 수 있습니다.

### 4.2 데이터 수집 & 언어 규칙
- **샤오홍슈(小红书 / Rednote)**: 반드시 **중국어 키워드**로 검색 (예: `巴黎 美食 探店`, `东京 美妆 购物`). 단, 웹에서 연속 클릭 시 계정 보호 제한(`300011`)이 걸릴 수 있으므로 무리한 대량 자동 클릭을 피하세요.
- **인스타그램(Instagram)**: 반드시 **영어 키워드**로 검색 (예: `paris food`, `tokyo beauty shopping`, `london photo spots`).
- **원본 출처 기록**: 실제 게시물에서 수집한 경우 `sourceUrl`에 정확한 게시물 URL, `authorHandle`에 실제 작성자 핸들, `savedCount`에 실제 좋아요/저장 수를 기록하세요.
- **웹 검증 큐레이션 (게시물 없이 추가한 스팟)**: id를 `spot-uk-web-*`처럼 `-web-`으로 표시하고, `sourceUrl`은 검색 링크(샤오홍슈 중국어 키워드 / 인스타 영어 해시태그), `authorHandle`은 `""`, `savedCount`는 `0`으로 둡니다. **작성자·좋아요 수를 지어내지 마세요.** 좌표는 OpenStreetMap(Nominatim, 1초 1건)으로 확인하고, 폐업 여부를 웹으로 확인합니다.
- 참고: 2026-12-10 이전 런던 스팟 중 약 320개는 `sourceUrl`이 검색 링크이고 `authorHandle`이 임의 이름(`@london.ig.guide`, `@london_red_1` 등)입니다. 실제 게시물 수집분은 약 27개뿐입니다. (화면에는 표시되지 않음)

### 4.3 화면에 출처 플랫폼 이름 노출 금지 (2026-12-10 오너 요청)
- 사용자에게 보이는 텍스트(`title`, `subtitle`, `summary`, `highlights`, `tips`, `tags`, 코스 `title`/`description`)와 UI에 **샤오홍슈 / 小红书 / 레드북 / 인스타(그램) / RED / IG 같은 플랫폼 이름(틱톡 포함)을 쓰지 마세요.** 좋아요·저장·조회 수(`22K 좋아요` 등)와 "SNS 화제/바이럴" 같은 출처 냄새 나는 표현도 쓰지 말고, 장소 자체의 매력으로 설명하세요 (2026-12-11 오너 요청).
- 플랫폼 이름이 들어간 태그(`#인스타핫플`, `#틱톡뷰티` 등)는 만들지 마세요.
- 수집 기록용 필드 `source`, `sourceUrl`, `authorHandle`, `savedCount`는 계속 정확히 기록하되 화면에는 표시하지 않습니다.
- 관리 기능(정보 올리기·사진 등록·삭제)은 `http://localhost:3000/?admin` 으로 접속했을 때만 보입니다.

### 4.4 신규 도시 확장 시 체크리스트
1. `data/db.json`에 스팟(`id` 중복 금지, 정확한 `lat`/`lng`, `district`, `summary` 2~3줄, `highlights`, `tips`, `tags`) 및 추천 코스 추가
2. `src/lib/constants.ts`의 `CITY_COORDS`에 새 도시 중심 좌표와 줌 레벨 추가
3. `src/lib/parser.ts`의 `CITY_PRESETS`에 새 도시와 다국어 별칭(한국어/영어/중국어) 추가

### 4.5 `Spot` 스키마 예시
```json
{
  "id": "spot-uk-ig-example",
  "title": "장소 한글명 (English Name)",
  "subtitle": "한 줄 핵심 소개",
  "category": "beauty | food | travel",
  "source": "xiaohongshu | instagram",
  "sourceUrl": "https://www.instagram.com/p/...",
  "authorHandle": "@real_creator",
  "country": "영국",
  "city": "런던",
  "district": "소호",
  "address": "실제 주소",
  "lat": 51.5133,
  "lng": -0.1392,
  "summary": ["핵심 요약 1", "핵심 요약 2", "핵심 요약 3"],
  "highlights": ["추천 메뉴/아이템 1", "포인트 2"],
  "tips": "웨이팅, 예약, 방문 시간대 등 현지 꿀팁",
  "priceRange": "£15 ~ £30",
  "tags": ["태그1", "태그2", "태그3"],
  "imageUrl": "",
  "savedCount": 12000,
  "createdAt": "2026-12-10T14:00:00.000Z"
}
```

---

## 5. 커밋 & 푸시 전 필수 체크리스트

모든 코드·데이터 변경 후 아래 순서를 지켜 커밋·푸시하세요.
1. `AGENTS.md`의 **[6. 작업 인수인계 로그]**에 오늘 작업 요약·현재 스팟 수·다음 할 일을 최신으로 기록
2. 검증 및 푸시:
   ```bash
   cd /Users/minkicho/Desktop/codex/spot-curator
   npm run typecheck
   npm run build
   git status
   git add <changed-files>
   git commit -m "<clear message>"
   git push origin main
   ```

---

## 6. 작업 인수인계 로그 (Handoff Log — 양쪽 에이전트 공용)

> **규칙**: 작업을 마칠 때마다 **맨 위에 새 항목을 추가**하세요.

### [2026-12-14] Gemini (Antigravity) — 전 세계 국가별 인구 상위 20% 도시 2,272곳 대규모 추가 (총 2,730+ 도시 지원)
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** · **전 세계 197개국 · 총 2,730+ 도시(GeoNames 인구 상위 20% 기반)**
- **변경 내역**:
  1. **GeoNames `cities15000` 기반 국가별 인구 상위 20% 도시 구축 (`src/lib/worldTopCities.ts`, `src/lib/worldCapitals.ts`)**:
     - 전 세계 34,280개 도시 인구 데이터를 분석해 155개국별 인구 상위 20%(국가당 최대 60개, 16km 이내 중복 제거) **2,272개 도시**를 한글명·영문명·정확한 위경도와 함께 컴팩트 튜플(136KB)로 추가.
     - 기존 197개국 수도 + 영국 50개 도시(실제 OSM 경계) + 주요국 210+ 여행 도시와 통합해 총 **2,730+ 글로벌 도시** 완성.
  2. **영문·오타 허용 퍼지 검색 전면 연동 (`src/lib/citySearch.ts`)**:
     - 새로 추가된 2,272개 도시의 영문명까지 자동 색인해 2단 나라·도시 선택기, 상단 메인 검색창, `내 일정` 도시 연결, 파스텔 섬 지도, `🧭 도시 연결 루트`에 모두 즉시 연동.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-14] Gemini (Antigravity) — 영문 도시·나라 검색 및 오타 허용 퍼지 검색(Damerau-Levenshtein + 한글 자모) 구현
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** · **전 세계 197개국·수도 + 영국 50개 도시 + 전 세계 주요 도시 210+곳**
- **변경 내역**:
  1. **한영 통합 오타 허용 퍼지 검색 엔진 (`src/lib/citySearch.ts`)**:
     - 전 세계 국가 영문명·별칭(`uk`, `usa`, `france`, `italy`, `이태리` 등) 및 450+ 도시 영문명 매핑 구축.
     - Damerau-Levenshtein 편집 거리 + 한글 자모 분해(초·중·종성) 매칭으로 `paris`/`pariss`/`londn`/`machester`/`tokoy`/`맨채스터`/`애든버러`/`파릴` 같은 영문 입력과 한·영 오타 모두 가장 근사한 도시를 정확히 추천.
  2. **3곳 검색창 전면 연동 (`src/components/SpotExplorer.tsx`)**:
     - 상단 메인 검색창에 영문/오타 도시 입력 시 즉시 **도시 바로 이동 드롭다운 + Enter 이동** 지원, 나라·도시 선택 팝오버 검색창 및 `내 일정` 도시 연결 검색창에도 동일하게 적용.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-14] Gemini (Antigravity) — 사이드바 `코스` 탭 제거 (2단 `스팟 · 내 일정` 구조로 단순화)
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** · **전 세계 197개국·수도 + 영국 50개 도시 + 전 세계 주요 도시 210+곳**
- **변경 내역**:
  1. **사이드바 `코스` 탭 숨김/제거 (`src/components/SpotExplorer.tsx`)**:
     - 왼쪽 사이드바 상단 3단 탭(`스팟 / 코스 / 내 일정`)에서 `코스` 탭을 제거하고 깔끔한 2단(`스팟 / 내 일정`) 구조로 단순화.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-14] Gemini (Antigravity) — 전 세계 40개 주요국 210+ 대표 도시 대규모 확장
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** · **전 세계 197개국·수도 + 영국 50개 도시 + 전 세계 주요 도시 210+곳**
- **변경 내역**:
  1. **전 세계 주요국 대표·여행 도시 210+곳 추가 (`src/lib/worldCapitals.ts`)**:
     - **아시아**: 대한민국(부산·제주·인천·경주·강릉·여수 등 14곳), 일본(오사카·교토·삿포로·후쿠오카·나고야·오키나와 등 15곳), 중국(광저우·선전·청두·시안·항저우 등 12곳), 대만·태국·베트남·인도네시아·말레이시아·필리핀·인도·UAE·튀르키예
     - **유럽**: 프랑스(리옹·마르세유·니스·보르도·스트라스부르 등 11곳), 이탈리아(밀라노·피렌체·베네치아·나폴리 등 11곳), 스페인(바르셀로나·세비야·발렌시아·그라나다 등 9곳), 독일(뮌헨·프랑크푸르트·함부르크 등 9곳), 스위스·오스트리아·네덜란드·벨기에·포르투갈·그리스·크로아티아·체코·폴란드·스웨덴·노르웨이·아일랜드·러시아
     - **북미·남미·아프리카·오세아니아**: 미국(LA·샌프란시스코·시카고·보스턴·시애틀·호놀룰루 등 15곳), 캐나다(토론토·밴쿠버·몬트리올·밴프 등 6곳), 멕시코·브라질·아르헨티나·페루·칠레·콜롬비아·이집트·모로코·남아공·케냐·탄자니아·호주(시드니·멜버른 등 6곳)·뉴질랜드(오클랜드·퀸스타운 등 3곳)
     - 2단 나라·도시 선택기, 개별 파스텔 섬 지도, `내 일정` 도시 연결, `🧭 도시 연결 루트`, `🧩 세계지도`에 모두 자동 연동.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-14] Gemini (Antigravity) — 세계지도 지역 줌 탭에 전 세계 6대륙 모두 추가
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** · **전 세계 197개국·수도 + 영국 50개 도시**
- **변경 내역**:
  1. **6대륙 퀵 줌 완성 (`src/components/WorldPuzzleMap.tsx`)**:
     - 기존 3대륙(`북미·유럽·아시아`)만 있던 세계지도 상단 세그먼트에 `남미·아프리카·오세아니아`를 추가해 `전체 · 아시아 · 유럽 · 북미 · 남미 · 아프리카 · 오세아니아` 전 대륙을 한 번에 확대 탐색할 수 있도록 보강.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-14] Gemini (Antigravity) — 세계지도 및 도시 연결 루트 상단 헤더 바 간결화
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** · **전 세계 197개국·수도 + 영국 50개 도시**
- **변경 내역**:
  1. **상단 바 슬림화 (`src/components/WorldPuzzleMap.tsx`, `src/components/CityChainMap.tsx`)**:
     - 긴 설명 부제와 과한 이중 테두리를 제거하고 `세계지도` + 진행 배지 / 중앙 세그먼트 지역 줌(`전체 · 북미 · 유럽 · 아시아`) / 우측 2개 핵심 전환 버튼(`연결 루트`, `상세 지도`)으로 깔끔하게 정리.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-14] Gemini (Antigravity) — 상단 나라·도시 선택 팝오버 2단 분할 UI(좌: 나라 / 우: 도시) 개편
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** · **전 세계 197개국·수도 + 영국 50개 도시**
- **변경 내역**:
  1. **2단 분할 나라·도시 선택기 (`src/components/SpotExplorer.tsx`)**:
     - 기존 단일 스크롤 목록에서 영국 50개 도시가 다른 나라들을 밀어내고 `오세아니아` 탭이 잘리던 문제를 해결.
     - 팝오버 폭을 `420px`로 정리하고 대륙 탭을 `flex-wrap`으로 깔끔하게 배치하며, **좌측 나라 목록(도시 개수 배지) / 우측 선택 나라의 도시 2열 그리드** 2단 분할 구조로 개편(검색어 입력 시에는 나라·도시 통합 검색 결과 즉시 표시).
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-14] Gemini (Antigravity) — 영국 주요 도시 광역 경계 업그레이드 및 48개 도시 전체 곡선 스무딩
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** · **전 세계 197개국·수도 + 영국 50개 도시(전원 스무딩된 실제/광역 경계 보유)**
- **변경 내역**:
  1. **좁은 자치구 → 광역 경계 업그레이드 (`src/lib/cityOutlines.ts`)**:
     - 맨체스터(`Greater Manchester`, 51.7×39.1km), 리버풀(`Merseyside`, 44.4×45.3km), 바스(`Bath and North East Somerset`, 29.5×17.7km), 윈저(`Windsor and Maidenhead`, 22.4×21.0km), 체스터(`Cheshire West and Chester`, 50.1×38.8km), 뉴캐슬(`Tyne and Wear`, 31.9×30.8km) 6개 도시를 실제 여행권역에 맞는 광역 행정 경계로 교체해 도심 라벨·인근 명소가 잘리지 않도록 개선.
  2. **영국 신규 48개 도시 전체 Chaikin 곡선 스무딩 재적용 (`src/lib/cityOutlines.ts`)**:
     - 기존 55점 초과 도시에서 스무딩이 건너뛰어져 뾰족하게 보이던 문제를 해결해, 영국 50개 도시 전부 런던·에든버러와 동일한 부드러운 파스텔 섬 윤곽으로 통일.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-14] Gemini (Antigravity) — 영국 50개 도시 확장 및 실제 OSM 행정 경계 50곳 전면 구현
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** · **전 세계 197개국·수도 + 영국 50개 도시(전원 실제 섬 경계 폴리곤 보유)**
- **변경 내역**:
  1. **영국 도시 22곳 → 50곳 확장 (`src/lib/worldCapitals.ts`, `src/lib/parser.ts`)**:
     - 기존 22곳에 포츠머스, 플리머스, 본머스, 엑서터, 레딩, 캔터베리, 윈체스터, 솔즈베리, 윈저, 길퍼드, 첼트넘, 글로스터, 노리치, 피터버러, 밀턴케인스, 코번트리, 더비, 링컨, 스트랫퍼드어폰에이번, 울버햄프턴, 체스터, 더럼, 킹스턴어폰헐, 브래드퍼드, 블랙풀, 던디, 스완지, 데리 28곳을 추가해 영국 총 50개 도시 완성.
  2. **영국 50개 도시 실제 행정 경계 폴리곤 구축 (`src/lib/cityOutlines.ts`)**:
     - OpenStreetMap Nominatim 실제 행정 경계 폴리곤을 수집·단순화(Douglas-Peucker + Chaikin 스무딩, 반시계 닫힌 링)해 영국 50개 도시 전부 실제 도시 윤곽 섬으로 렌더링되도록 통합(총 `CITY_OUTLINES` 56개 도시, 95KB).
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-14] Gemini (Antigravity) — 영국 중대형 주요 도시 20곳 추가 (총 영국 22개 도시 지원)
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** · **전 세계 197개국·수도 + 영국 중대형 도시 20곳**
- **변경 내역**:
  1. **영국 중대형 도시 20곳 등록 (`src/lib/worldCapitals.ts`, `src/components/SpotExplorer.tsx`, `src/lib/parser.ts`)**:
     - 기존 런던·에든버러 외에 맨체스터, 버밍엄, 리버풀, 브리스톨, 글래스고, 카디프, 벨파스트, 리즈, 셰필드, 뉴캐슬, 옥스퍼드, 케임브리지, 브라이튼, 바스, 요크, 노팅엄, 레스터, 사우샘프턴, 애버딘, 인버네스 20곳을 좌표·파서 별칭과 함께 등록.
     - 상단 `🇬🇧 영국` 도시 선택기, 개별 파스텔 섬 지도, `내 일정` 도시 연결, `🧭 도시 연결 루트` 및 `🧩 세계지도`에 모두 자동 연동.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-14] Gemini (Antigravity) — 도시 간 이동 배지를 거리(km) 대신 대략적인 소요 시간으로 표시
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** · **전 세계 197개국 및 수도**
- **변경 내역**:
  1. **대략적인 이동 시간 포맷 (`src/lib/geo.ts`, `src/components/CityChainMap.tsx`, `src/components/SpotExplorer.tsx`)**:
     - 도시 연결선 배지 및 상단 요약 바에서 `9,002km` 같은 km 표기 대신 `✈️ 약 13시간`, `🚆 약 3시간 30분`, `총 약 N시간`처럼 직관적인 대략 소요 시간으로 표시(2시간 이상은 30분 단위, 미만은 10분 단위 반올림).
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-14] Gemini (Antigravity) — 멀티 여행 일정 간 코스·일정 완전 분리 및 저장 안정화
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** · **전 세계 197개국 및 수도**
- **변경 내역**:
  1. **여행별 고유 Day ID 및 단일 `useEffect` 영속화 (`src/lib/userState.ts`, `src/components/SpotExplorer.tsx`)**:
     - `createEmptyTrip`이 새 여행마다 고유 `day-1-<uid>` ID와 빈 `Day 1`을 생성하도록 변경하고, React state 업데이터 내부 부수효과 대신 `activeTripIdRef` + 단일 `useEffect([trips, activeTripId, tripsHydrated])`로 `saveTripsStore`를 호출해 React StrictMode/클로저 지연으로 인한 이전 여행 덮어쓰기·중복 가능성 차단.
  2. **여행 생성·전환 시 이전 코스/선택 상태 초기화 + 코스 카드 `현재 여행 · Day에 담기` (`src/components/SpotExplorer.tsx`, `src/components/RoutePageClient.tsx`)**:
     - 새 여행 생성·전환 시 `activeCourseId`, `draftCourseSpotIds`, `showDayOnMap`, `selectedSpotId`를 즉시 초기화해 이전 여행의 코스가 겹치지 않도록 수정.
     - `코스` 탭 각 카드에 현재 활성 여행·Day로 바로 담는 `+ <여행명> · Day N에 담기` 버튼 추가, `/route` 페이지도 `storage`/`focus` 이벤트로 활성 여행과 실시간 동기화.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-14] Gemini (Antigravity) — 멀티 여행 일정(`+ 새 여행 만들기` · 전환 · 이름 변경 · 삭제) 기능 구현
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** · **전 세계 197개국 및 수도**
- **변경 내역**:
  1. **멀티 여행 일정 저장소 (`src/lib/userState.ts`)**:
     - `TripPlan` / `TripsStore`(`pinnote:trips:v1`)와 `loadTripsStore` / `saveTripsStore` / `createEmptyTrip`을 추가해 여행별로 Day 일정과 연결 도시 루트를 독립 저장. 기존 `pinnote:itinerary:v3` 및 `pinnote:trip-route:v1`은 최초 로드 시 자동 마이그레이션 및 양방향 동기화.
  2. **`내 일정` 상단 여행 선택기 & `+ 새 여행` UI (`src/components/SpotExplorer.tsx`, `src/components/RoutePageClient.tsx`)**:
     - `내 일정` 탭 최상단에 `✈️ 내 여행 1 ▾` 드롭다운(일정 전환 · 인라인 이름 변경 · 삭제)과 `+ 새 여행` 즉시 생성 폼을 추가. 여행 전환 시 지도·세계지도·`/route` 도시 연결 루트가 모두 활성 여행 기준으로 즉시 연동.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-14] Gemini (Antigravity) — 초기 지도 로딩·도시 전환 속도 대폭 개선 (점진적 목록 렌더링 & 멀티 워커)
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** · **전 세계 197개국 및 수도**
- **변경 내역**:
  1. **사이드바 스팟 목록 30개씩 점진적 렌더링 (`src/components/SpotExplorer.tsx`)**:
     - 기존 686개 런던 스팟 카드(약 5,700개 DOM 노드)를 SSR·하이드레이션 시 한꺼번에 그려 `MapView` 로딩을 2~3초 지연시키고 도시 전환마다 100ms 이상 프리징을 유발하던 병목을 제거. 초기 30개만 렌더링하고 `IntersectionObserver`로 스크롤 시 자동 30개씩 추가(`더 보기` 버튼 병행).
  2. **MapLibre 멀티 워커 병렬 타일 디코딩 & 타일 캐시 확대 (`src/components/MapView.tsx`)**:
     - `maplibregl.setWorkerCount(2~4)`로 벡터 타일 병렬 파싱을 활성화하고, `maxTileCacheSize: 150`을 설정해 방문했던 도시 재진입 시 타일을 즉시 재사용하도록 개선.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-14] Gemini (Antigravity) — 전 세계 197개국 및 수도 데이터 전면 업데이트
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** · **전 세계 197개국 및 수도 좌표/국기/대륙 지원**
- **변경 내역**:
  1. **전 세계 197개국·수도 디렉터리 구축 (`src/lib/worldCapitals.ts`, `src/lib/constants.ts`)**:
     - UN 회원국 + 바티칸·팔레스타인·대만·코소보 등 전 세계 197개 주권국가의 한글 국가명, 한글 수도명, 국기 이모지, ISO3 코드, 정확한 수도 위경도 좌표, 6대륙 분류를 등록하고 `COUNTRY_FLAGS`·`CITY_COORDS`에 통합.
  2. **세계지도 175개국 한글명 100% 매칭 (`src/lib/worldMapPaths.ts`)**:
     - 기존 영문으로 남아 있던 세계지도 국가명(`nameKo`)을 175개국 전부 한글명으로 업데이트해 어느 나라 수도를 일정·여행 루트에 추가해도 세계지도에서 해당 국가가 즉시 파스텔 색칠되도록 연동.
  3. **나라·수도 검색/대륙 필터 & 모든 수도 섬 지도 지원 (`src/components/SpotExplorer.tsx`, `src/components/MapView.tsx`)**:
     - 상단 `나라·도시` 팝오버에 검색창 + 6대륙 빠른 필터(`전체/아시아/유럽/북미/남미/아프리카/오세아니아`) 추가, `내 일정`의 `+ 다른 도시 연결 추가`에도 검색창 추가.
     - 스팟이 아직 없는 신규 세계 수도라도 `MapView`에서 자동으로 파스텔 섬 윤곽·중앙 정렬·줌아웃 제한이 깔끔하게 적용되도록 보강.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-14] Gemini (Antigravity) — 상단 나라·도시 선택 팝오버 z-index 가림 버그 수정
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (변동 없음)
- **변경 내역**:
  1. **헤더 레이어 우선순위 상향 (`src/components/SpotExplorer.tsx`)**:
     - `<header>`의 `z-30`이 세계지도·도시 연결 루트 오버레이(`z-[420]`)와 지도 플로팅 버튼(`z-[400]`)보다 낮아 나라·도시 선택 팝오버가 뒤로 숨던 문제를 `relative z-[600]`으로 수정.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-13] Gemini (Antigravity) — 도시 지도 초기 로딩 속도 최적화
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (변동 없음)
- **변경 내역**:
  1. **이중 타일 다운로드 제거 & `style.load` 즉시 표시 (`src/components/MapView.tsx`)**:
     - `new maplibregl.Map(...)` 생성 시 하드코딩된 런던 중심 `zoom: 13` 대신 현재 `focusCity`의 실제 `CITY_OUTLINES`/`CITY_BOUNDS`를 바로 전달하고 `fadeDuration: 0`을 설정해 불필요한 1차 타일 다운로드를 제거.
     - 전체 타일 완료(`load`)까지 기다리지 않고 `style.load` 시점에 바로 `mapReady`를 켜 섬 윤곽선과 마커가 즉시 나타나도록 개선.
  2. **스타일 JSON `localStorage` 캐싱 & 불필요 레이어 제거 (`src/lib/nookMapStyle.ts`)**:
     - 가공된 파스텔 OpenFreeMap 스타일을 24시간 `localStorage`(`pinnote:nook-map-style:v2`)에 캐싱해 새로고침 시 스타일 fetch 대기 시간을 제거하고, 미사용 `highway-shield-*`·`aeroway_*` 레이어를 제외해 워커 파싱 부하·콘솔 경고 감소.
  3. **타일 서버 `preconnect` 추가 (`src/app/layout.tsx`)**:
     - `https://tiles.openfreemap.org`에 `preconnect` / `dns-prefetch`를 추가해 초기 TLS 연결 지연 단축.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-13] Gemini (Antigravity) — 인터페이스 간결화 및 사용자 친화성 개선 (5대 UI 개편)
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (변동 없음)
- **변경 내역**:
  1. **상단 헤더 정리 (`src/components/SpotExplorer.tsx`)**:
     - 부제를 제거하고 나라·도시 2단 드롭다운을 하나의 `🇬🇧 영국 · 런던 (686) ▾` 팝오버 선택기로 통합해 검색창 공간을 확보.
  2. **스팟 필터 6줄 → 2줄 + 접이식 `필터` 패널 (`src/components/SpotExplorer.tsx`)**:
     - 기본 노출은 1줄(카테고리) + 2줄(`필터` 배지·`찜`·`가까운 순`·결과 수)로 압축하고, 가격대·가본 곳·세부 테마 키워드는 `필터` 토글 시 펼쳐지게 정리.
  3. **스팟 카드 간결화 (`src/components/SpotExplorer.tsx`)**:
     - 목록 카드의 해시태그 줄을 제거해 가독성을 높이고, 우하단 버튼을 `+ 코스` 대신 현재 선택된 일정에 바로 담고 빼는 `+ Day 1` / `✓ Day 1` 버튼으로 변경.
  4. **`내 일정` 상단 정리 (`src/components/SpotExplorer.tsx`)**:
     - `Day` 탭 + 1줄 요약(`N곳 · 🚶 M분 · 💷 경비`) + 우측 `⋯` 더보기 메뉴(자동 선 연결, 경로 집중 보기, 구글 지도, 도시 연결 추가, 전체 복사)로 상단 제어 영역 대폭 단순화.
  5. **사이드바 접기/펼치기 + 자동 리사이즈 (`src/components/SpotExplorer.tsx`, `src/components/MapView.tsx`)**:
     - 데스크톱 지도 좌측 경계에 `‹`/`›` 토글 버튼을 추가하고 `MapView`에 `ResizeObserver`를 붙여 전체 화면 지도 전환 시 지도가 즉시 맞춰지도록 구현.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-13] Gemini (Antigravity) — 상세 지도 WebGL 컨텍스트 유실(파란 배경만 표시) 방지 및 자동 복구
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (변동 없음)
- **변경 내역**:
  1. **MapView 상시 마운트 유지 (`src/components/SpotExplorer.tsx`)**:
     - `상세 지도` ↔ `세계지도` ↔ `도시 연결 루트` 전환 시 `MapView`를 언마운트·재마운트하던 구조 때문에 Chrome WebGL 컨텍스트 한도 초과/유실 시 캔버스가 투명해져 파란 배경(`#b7e5f8`) 위에 마커만 떠 있던 문제를 근본 해결. `MapView`를 유지하고 오버레이 전환(`absolute inset-0 z-[420]`) + 복귀 시 `map.resize()` / `triggerRepaint()` 호출로 즉시 전환 및 WebGL 컨텍스트 보존.
  2. **WebGL 컨텍스트 유실 자동 복구 & 스타일 복제 (`src/components/MapView.tsx`, `src/lib/nookMapStyle.ts`)**:
     - `webglcontextlost` / `webglcontextrestored` 이벤트 리스너 및 자동 재마운트 복구 로직 추가, `getNookMapStyle()`가 캐시된 스타일 객체의 `structuredClone` 복제본을 반환하도록 보강.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-13] Gemini (Antigravity) — 세계지도(채우기 전용) & 도시 연결 루트 보드(`/route` 전용 페이지) 분리 구현
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (변동 없음)
- **변경 내역**:
  1. **전 세계지도 채우기 전용화 (`src/components/WorldPuzzleMap.tsx`)**:
     - 세계지도에서 도시 간 연결선·이동 수단 배지를 제거해, 175개국 파스텔 색칠과 방문 도시 윤곽 채우기에만 집중된 깔끔한 세계지도로 정리.
  2. **방향 기준 근접 배치 도시 연결 루트 페이지 (`src/components/CityChainMap.tsx`, `src/components/RoutePageClient.tsx`, `src/app/route/page.tsx`)**:
     - 실제 물리적 거리(5,800km 등)는 로그 압축하되 모든 도시 쌍의 **실제 Mercator 방위각과 상대적 위치**(예: 런던 기준 에든버러 북서 108°·파리 남동 56°·뉴욕 서남 168°, 방콕→상하이→서울→도쿄 실제 각도)를 정밀하게 유지하면서 겹침 없이 컴팩트하게 배치(`MIN_CITY_GAP=205`, 도시당 단일 하단 `Day·도시` 배지, 슬림 거리 배지 `🚆 533km`, 상단 전체 이동 순서·총 거리 요약 바).
     - 큰 실제 도시 섬 윤곽(`154×104`), 내부 스팟 번호 핀·동선, Day 배지, 그리고 도시 간 곡선 점선 화살표 + **실제 거리·소요시간·이동 수단 배지**(`🚆 533km · 약 3시간 40분`, `✈️ 5,834km · 약 9시간`)를 깔끔하게 표시.
     - 독립 페이지(`/route`)와 메인 화면 3단 전환(`🗺️ 상세 지도` · `🧩 세계지도` · `🧭 도시 연결 루트`) 모두 지원.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-13] Gemini (Antigravity) — 직소 퍼즐 스타일 세계 여행 지도 (`WorldPuzzleMap`) 구현
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (변동 없음)
- **변경 내역**:
  1. **175개국 파스텔 색칠 + 동적 도시 윤곽 퍼즐 세계지도 (`src/lib/worldMapPaths.ts`, `src/components/WorldPuzzleMap.tsx`, `src/components/SpotExplorer.tsx`)**:
     - Public Domain Natural Earth 110m 175개국 데이터에 한국어 국가명·먼작귀 파스텔 8색 팔레트를 매핑(`WORLD_COUNTRIES`).
     - 일정에 도시가 1곳 이상 포함된 국가는 나라 전체가 파스텔 컬러 + 코코아 외곽선으로 자동 색칠(`N / 175개국 · M개 도시`)되고, 그 위 정확한 Mercator 좌표에 실제 도시 윤곽 조각·스팟 핀·도시 간 곡선 경로가 표시됨.
     - 하드코딩 도시 목록을 제거하고 `allAvailableCities` 기반으로 동적 렌더링해 향후 어떤 새 나라·도시를 추가해도 코드 수정 없이 세계지도에 자동 반영됨.
     - 마우스 휠 확대/축소(최대 ~13×), 드래그 이동, `+/-` 버튼 및 권역 빠른 확대(`🌍 전체 / 🇺🇸 북미 / 🇪🇺 유럽 / 🌏 아시아`) 지원.
  2. **지도 상단·일정 탭 퍼즐 세계지도 전환 (`src/components/SpotExplorer.tsx`)**:
     - 지도 상단 중앙 **`🧩 퍼즐 세계지도 보기 (N/8)`** 및 일정 탭 **`🧩 퍼즐 지도`** 버튼으로 언제든 퍼즐 보드 ↔ 단일 도시 상세 지도 간 전환 가능.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-13] Gemini (Antigravity) — 통합 일정(Day 1 런던 + Day 2 에든버러 동시 표시) 및 다도시 섬 연결 지도 구현
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (변동 없음)
- **변경 내역**:
  1. **통합 다도시 일정 저장소 (`pinnote:itinerary:v3`)** (`src/lib/userState.ts`, `src/components/SpotExplorer.tsx`):
     - 도시별로 숨겨지던 v2 일정을 통합 v3로 마이그레이션해, `Day 1 · 런던 (2)`과 `Day 2 · 에든버러 (1)`가 하나의 일정 탭에서 동시에 모두 보이도록 수정.
     - Day 칩에 해당 날짜의 도시명 표시, 다른 도시의 Day 칩 클릭 시 해당 도시로 자동 전환.
  2. **다도시 섬 동시 렌더링 & 곡선 아크 연결 지도 (`nookMapStyle.ts`, `MapView.tsx`, `SpotExplorer.tsx`)**:
     - 다도시 연결 지도 모드에서는 파스텔 대륙·바다가 자연스럽게 보이도록 전체 화면 바다 마스크를 생략하고, 연결된 각 도시의 실제 OSM 해안선 강조 + 정확한 지리 좌표에 고정된 클릭 가능한 도시 라벨(`Day 1 · 🇬🇧 런던` 등, 루트 Marker 요소 `transform` 충돌 해결 + 인접 도시 라벨 겹침 방지) + 곡선 코랄 점선 아크를 표시.
     - 900km 초과 장거리 구간(예: 파리→뉴욕)은 기본 이동 수단을 비행기(`✈️`)로 자동 지정하고, 화면상 너무 가까운 구간의 중간 거리 배지는 자동 숨김 처리.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-13] Gemini (Antigravity) — 일정 동네(마을) 자동 연결선 & 다도시 여행 루트 연결 기능 구현
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (변동 없음)
- **변경 내역**:
  1. **도시 안 동네(마을)·스팟 자동 선 연결 (`MapView.tsx`, `geo.ts`, `SpotExplorer.tsx`)**:
     - `내 일정`의 활성 Day에 스팟 2개 이상이 담기면 다른 스팟 탐색을 가리지 않으면서 지도 위에 코랄 점선(`#f43f5e` + 크림 헤일로)과 순서 번호 배지(`1`, `2`, `3`...), 구간 중간 배지(`소호→코벤트가든 · 12분` 또는 `🚶 N분`)를 자동 표시 (`자동 선 연결 ON/OFF` 토글 지원).
     - `내 일정` 요약 아래에 중복 동네를 묶은 **마을 동선 체인**(`🏘️ 마을 동선: 소호 → 코벤트가든 → 메이페어`)을 표시하고, 동네 칩 클릭 시 해당 동네 첫 스팟으로 즉시 이동.
  2. **여러 도시(섬) 연결 여행 루트 (`userState.ts`, `geo.ts`, `SpotExplorer.tsx`)**:
     - `pinnote:trip-route:v1` 로컬 저장소 추가: 일정에 스팟을 담거나 `+ 도시 연결`로 여러 도시를 하나의 여행 루트(`🇬🇧 런던 ── 🚆 534km → 🇬🇧 에든버러 → 🇫🇷 파리`)로 연결.
     - 도시 칩 클릭 시 해당 도시 섬·일정으로 즉시 이동, 연결 구간 클릭 시 이동 수단(`🚆 기차 / ✈️ 비행기 / ⛴️ 배 / 🚗 차량`) 전환 및 직선 거리·예상 소요시간 표시, **전체 루트 복사**로 다도시 통합 일정 텍스트 복사 지원.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-13] Gemini (Antigravity) — 도시 선택 시 섬 중앙 자동 정렬 및 대칭 이동 경계 적용
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (변동 없음)
- **변경 내역**:
  1. **도시 섬 실측 외곽선 기준 중앙 자동 맞춤 및 최대 줌아웃 바다 여백 최소화 (`MapView.tsx`)**:
     - 기존 고정 좌표(`CITY_COORDS`)와 비대칭 경계(`CITY_BOUNDS`) 때문에 에든버러 등 도시 전환 시 섬이 한쪽으로 치우치던 문제를 수정.
     - `CITY_OUTLINES[focusCity]` 실제 폴리곤의 정확한 바운딩 박스를 계산해 `fitBounds`로 상하좌우 균등 여백(`28px`)과 함께 화면 정중앙에 배치하고, `minZoom`을 전체 섬이 딱 맞는 `fittedZoom`으로 고정 + `maxBounds` 여백을 사방 `6%`로 타이트하게 제한해 최대 줌아웃 시 과도한 파란 바다 여백이 생기지 않도록 조정.
  2. **나라·도시 전환 시 이전 선택 스팟 초기화 (`SpotExplorer.tsx`)**:
     - 다른 나라나 도시를 선택할 때 이전 도시의 `selectedSpotId`가 남아 카메라에 간섭하지 않도록 함께 초기화.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-12] Gemini (Antigravity) — 내 일정 Day 삭제 기능 추가
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (변동 없음)
- **변경 내역**:
  1. **Day 삭제 버튼(`×`) 및 자동 번호 재정렬** (`src/components/SpotExplorer.tsx`):
     - `내 일정` 탭에서 선택된 Day 알약 우측에 `×` 삭제 버튼 표시 (Day가 2개 이상일 때만 노출, 최소 1개 Day 유지).
     - 스팟이 담긴 Day를 삭제할 때는 실수 방지를 위해 확인 팝업 표시, 삭제 후 남은 Day 번호(`Day 1`, `Day 2`, ...) 자동 재정렬 및 인접 Day 자동 선택.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-12] Gemini (Antigravity) — 지도 UI 정리(다국어·기본·위성 & 범례 제거) 및 도시별 게임 섬 테두리 마스크 적용
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (7개국 8개 도시; 런던 686)
- **변경 내역**:
  1. **불필요한 지도 오버레이 제거** (`src/components/MapView.tsx`, `src/lib/nookMapStyle.ts`):
     - 우측 상단 `다국어 / 기본 / 위성` 지도 전환 버튼과 좌측 상단 `뷰티 / 맛집 / 여행` 범례 알약을 모두 제거해 단일 파스텔 게임 지도로 통일.
  2. **8개 도시 실제 OpenStreetMap 행정 경계 기반 게임 섬 테두리 (`cityOutlines.ts`, `nookMapStyle.ts`, `MapView.tsx`)**:
     - 임의의 타원이 아닌, OpenStreetMap 공식 행정 경계(Greater London · Edinburgh · Paris · Seoul · Tokyo · Shanghai · Bangkok · New York)를 Douglas-Peucker + Chaikin 스무딩으로 부드럽게 간략화해 실제 도시 모양 그대로 게임 섬 테두리(모래 해안선 `#fde7a8` + 코코아 브라운 선 `#6b4e3d` + 아기 하늘색 바다 `#b7e5f8` + 흰 물결 점선)로 적용.
     - 8개 도시 **707/707개 스팟 100% 경계 내부 포함 검증 완료**.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-12] Gemini (Antigravity) — 전 세계 지도 분리: 나라→도시 2단계 선택, 도시별 경계 고정 및 독립 일정 저장
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (7개국 8개 도시: 영국 런던 686 · 에든버러 3, 프랑스 파리 4, 대한민국 서울 3, 일본 도쿄 3, 중국 상하이 3, 태국 방콕 3, 미국 뉴욕 2)
- **변경 내역**:
  1. **전 세계 뷰(`전체`) 제거 & 2단계 `나라 → 도시` 선택기** (`src/lib/constants.ts`, `src/components/SpotExplorer.tsx`):
     - 상단 헤더에 국기 포함 `나라(7개국) → 도시` 2단계 선택기를 배치하고, 스팟 목록·검색·추천 코스·찜 불러오기를 현재 선택 도시로 완전히 분리.
  2. **도시별 전용 지도 경계 잠금 (`CITY_BOUNDS`)** (`src/lib/constants.ts`, `src/components/MapView.tsx`):
     - 각 도시 선택 시 `map.setMaxBounds()`와 `minZoom`을 해당 도시 권역에 맞게 자동 적용해, 바다나 타국으로 벗어나지 않는 독립 도시 여행 지도로 동작.
  3. **도시별 독립 일정 저장 (`pinnote:itinerary:v2:<도시>`)** (`src/lib/userState.ts`, `src/components/SpotExplorer.tsx`):
     - 런던·파리·도쿄·서울 등 각 도시마다 `Day 1 / Day 2 / Day 3` 일정이 서로 섞이지 않고 별도 저장되며, 기존 v1 일정은 런던 일정으로 자동 마이그레이션.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-12] Gemini (Antigravity) — 파스텔 먼작귀 톤 2D 실용 지도 정돈 & 여행 플래너(일정·예산·시간대) 강화
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (변동 없음; 런던 686)
- **변경 내역**:
  1. **파스텔 톤 유지 + 깔끔한 2D 실용 지도 + 먼작귀 손그림 아이콘 6종** (`MapView.tsx`, `nookMapStyle.ts`, `londonSprites.ts`, `globals.css`, `public/sprites/kawaii/*.png`):
     - 배경 집 스티커 및 2.5D 기울기를 제거해 깔끔한 2D 실용 지도를 유지하되, 스팟 핀과 클러스터 배지는 오너가 선호한 **먼작귀풍 손그림 파스텔 아이콘 6종**(핑크 향수병 · 크루아상 · 하트 라떼컵 · 체리 푸딩 · 구름 별 · 동글 시계탑)으로 적용.
  2. **여행 플래너(`내 일정`) 핵심 기능 강화** (`src/lib/geo.ts`, `src/lib/userState.ts`, `SpotDetailModal.tsx`, `SpotExplorer.tsx`):
     - **상세 모달 1클릭 Day 담기**: 어느 스팟 상세에서든 `Day 1 / Day 2 / Day 3` 칩을 눌러 원하는 날짜에 바로 추가·제거.
     - **Day별 총 도보 시간 & 예상 경비 자동 합산** (`estimateDayBudget`, `estimateTotalWalkMinutes`): 각 Day 상단에 `총 N곳 · 🚶 총 도보 약 N분 · 💷 예상 경비 약 £XX ~ £YY` 자동 표시.
     - **시간대 태그(`🌅 오전 / 🍽️ 점심 / ☕ 오후 / 🌙 저녁`), 위·아래 순서 변경, Day 간 스팟 이동**, 카톡/노션 복사 시 시간대·예상 경비 자동 포함.
- **다음 할 일 (TODO)**:
  - 런던 주요 구역 빠른 필터 & 예약 필수 배지 보강
  - Vercel 무료 배포 & PWA (모바일 홈 화면 설치)

### [2026-12-12] Gemini (Antigravity) — 먼작귀풍 손그림 파스텔 그림책 지도 (`파스텔`) & 스티커 6종 적용
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (변동 없음; 런던 686)
- **변경 내역**:
  1. **먼작귀풍 손그림 미니 건물 6종 투명 PNG 제작** (`public/sprites/kawaii/*.png`):
     - `beauty_shop`(핑크 리본 뷰티숍) · `bakery_house`(크림 베이커리 하우스) · `cafe_house`(레몬 하트 카페) · `bistro_house`(민트 비스트로) · `garden_house`(하늘 유리온실·스파) · `clock_tower`(웃는 동글 시계탑) 6종 손그림 미니 건물을 707개 스팟 유형에 자동 매칭.
  2. **전 건물 2.5D 먼작귀 미니 건물 1:1 밀집 대체 (`icon-allow-overlap: true`, `z12.5+`)** (`src/lib/nookMapStyle.ts`, `src/lib/londonSprites.ts`, `src/components/MapView.tsx`, `src/app/globals.css`):
     - 네모난 `building-3d` 박스를 `openmaptiles`의 모든 `building` 피처마다 선명한 5종 2.5D 미니 건물(`cafe`, `bistro`, `bakery`, `beauty`, `garden`)로 솎아냄 없이(`icon-allow-overlap: true`, `minzoom: 12.5`) 전면 대체하고, 공원에도 파스텔 나무 밀집 배치.
     - 실제 클릭 가능한 PinNote 스팟 707곳은 크림 글로우 아웃라인 + 접지 그림자 + 위도 깊이 정렬로 자연스럽게 돋보이도록 강조.
- **다음 할 일 (TODO)**:
  - 파스텔 지도 최종 확인 및 미세 조정
  - 공개 배포 & PWA

### [2026-12-12] Gemini (Antigravity) — 런던 건축 12종 아이소메트릭 수채화 일러스트 지도 (`일러스트`) 구현
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (변동 없음; 런던 686)
- **변경 내역**:
  1. **런던 실제 건축 12종 아이소메트릭 잉크·수채화 스프라이트 제작** (`public/sprites/london/*.png`):
     - `pub`(빅토리아 펍), `bakery`(아티잔 베이커리), `cafe`(소호 코너 카페), `perfumery`(메이페어 조지안 향수 부티크), `department`(리버티 튜더 백화점), `conservatory`(빅토리아 유리 온실 스파), `bigben`(빅벤), `museum`(대영박물관형 클래식 박물관), `market`(버로우/코벤트가든 마켓홀), `townhouse`(노팅힐 파스텔 타운하우스), `towerbridge`(타워 브리지), `gallery`(붉은 벽돌 갤러리 & 빨간 전화박스) 12종 투명 PNG 추출.
  2. **업종·랜드마크 자동 건축 매칭 & 웜 세이지 아틀라스 지도** (`src/lib/londonSprites.ts`, `src/lib/nookMapStyle.ts`, `src/components/MapView.tsx`, `src/app/globals.css`):
     - `getLondonSpriteKey(spot)`로 707개 스팟을 실제 런던 건축 유형에 자동 매칭.
     - 지도 배경을 일러스트 화풍에 맞춘 차분한 **웜 세이지(`#e8ede2`) · 보태니컬 공원(`#c4d8b2`) · 템스강 슬레이트 아쿠아(`#9ec7d1`) · 아이보리 도로(`#faf6eb`)**로 조율.
     - 클러스터도 대표 건물 일러스트 + 양피지 숫자 배지로 통일 (`일러스트 / 다국어 / 기본 / 위성` + `2D/2.5D` 토글).
- **다음 할 일 (TODO)**:
  - 일러스트 핀 크기·클러스터 밀도 오너 피드백 반영 미세 조정
  - 공개 배포 & PWA

### [2026-12-12] Gemini (Antigravity) — 전 세계 단일 모동숲 일러스트 지도 통합 (초록 잔디 대륙 + 모래 해안선 + 둥근 지붕 집 핀)
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (변동 없음; 런던 686)
- **변경 내역**:
  1. **전 세계 단일 모동숲 일러스트 벡터맵 (`nookMapStyle.ts`)**:
     - 분리된 `NookIslandView.tsx`를 제거하고, 전 세계 실제 지도를 하나의 모동숲 일러스트 스타일로 통합.
     - 대륙·섬은 **연두 잔디(`#8fdc65` / `#a3e278`)**, 바다·강은 **민트 블루(`#6ad3d8`)**, 해안선·강변에는 **모래 테두리(`nook-coast-sand` `#f7e3a8`) + 물거품(`nook-coast-foam` `#c7f5f7`)**, 도로는 **아이보리 산책길(`#fff8e6`)**로 구성. 딱딱한 회색 건물 폴리곤(`building`/`building-3d`) 및 일반 OSM 상점 아이콘(`poi_r1/r7/r20`) 숨김.
  2. **2.5D 기울어진 원근 카메라 + 둥근 지붕 집·카페·시계탑 일러스트 스팟 핀 (`MapView.tsx`, `globals.css`)**:
     - 어색한 3D 회색 박스 없이, 초록 잔디 전 세계 지도를 **2.5D 원근(`pitch: 46°`, `bearing: -10°`, 우클릭/트랙패드 회전 및 나침반 지원)**으로 기울이고 둥근 지붕 일러스트 집·카페·시계탑 핀을 바닥에 수직(`anchor: "bottom"`)으로 세워 자연스러운 2.5D 게임 뷰 구현.
     - 우측 상단에 **`2.5D / 2D` 토글** + 4종 지도 전환(`동숲 맵 / 다국어 / 기본 / 위성`).
- **다음 할 일 (TODO)**:
  - 전 세계 모동숲 지도 색감·핀 크기 오너 피드백 반영 미세 조정
  - 공개 배포 & PWA

### [2026-12-11] Gemini (Antigravity) — 경량 모동숲 미니어처 섬 뷰 (`🏝️ 섬 뷰`) 구현 및 2D 동숲 지도 연동
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (변동 없음; 런던 686)
- **변경 내역**:
  1. **공용 경량 모동숲 섬 엔진 (`NookIslandView.tsx`)**:
     - 외부 3D 모델 없이 코드 기반 경량 2.5D 캔버스로 도시별 모동숲 미니어처 섬 자동 생성 (런던/파리/도쿄/서울/방콕/상하이/뉴욕 테마 + 시그니처 랜드마크 + 스팟 수에 따른 대도시 섬 / 소도시 섬 / 힐링 시골 섬 자동 스케일링).
     - 드래그 회전, **☀️ 낮 / 🌅 노을 / 🌙 밤(창문 노란 불빛)** 전환, 동네 집 클릭 시 대표 스팟 4곳 칩(바로 상세 열기) + **`2D 지도에서 보기 →`** 버튼으로 즉시 해당 동네 2D 동숲 지도로 이동.
  2. **어색한 `HD-2.5D` 제거 및 5종 뷰 정리** (`MapView.tsx`, `nookMapStyle.ts`, `globals.css`):
     - `cuteLandmarks.ts` 및 찌그러진 3D 창문 패턴 제거.
     - 우측 상단 토글을 **`🏝️ 섬 뷰 / 동숲 맵 / 다국어 / 기본 / 위성`**으로 정리 (코스 보기·좌표 선택·내 위치 이동 시 자동으로 2D 동숲 맵으로 전환).
- **다음 할 일 (TODO)**:
  - 섬 뷰 비주얼·인터랙션 오너 피드백 반영 미세 조정
  - 공개 배포 & PWA

### [2026-12-11] Gemini (Antigravity) — 동물의 숲(NookPhone) 벡터 지도 스타일 구현 (MapLibre GL + OpenFreeMap)
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (변동 없음; 런던 686)
- **변경 내역**:
  1. **무키 벡터맵 엔진 도입 (`maplibre-gl` + `OpenFreeMap`)** (`src/lib/nookMapStyle.ts`, `src/components/MapView.tsx`):
     - 조잡한 도트 모자이크 방식을 제거하고, 완전 무료·무키 `OpenFreeMap Liberty` 벡터 스타일을 동물의 숲 NookPhone 팔레트로 실시간 재채색(민트 블루 템스강 `#75dfd1`, 연두 잔디 공원 `#9be070`, 버터크림 땅 `#f5efd6`, 피치 크림 도로 `#fde4a8`, 파스텔 베이지 건물 `#ead8bc`, 코코아 브라운 지명 `#664c36`).
     - 지저분한 일반 OSM 상점 아이콘(`poi_r1/r7/r20`) 및 3D 빌딩 레이어를 숨겨 PinNote 스팟만 깔끔하게 부각.
  2. **모동숲 파스텔 스티커 핀 & NookPhone UI + 귀여운 HD-2.5D 모드 업그레이드** (`src/lib/nookMapStyle.ts`, `src/lib/cuteLandmarks.ts`, `src/components/MapView.tsx`, `src/app/globals.css`):
     - `동숲 맵` (2D 평면 파스텔)과 함께 **`HD-2.5D` 모드** 구현: 52° 기울어진 2.5D 카메라 + 회전 지원 + **6색 파스텔 도트 창문 3D 건물 텍스처(`fill-extrusion-pattern`: 크림·피치·로즈·민트·스카이·버터)** + **런던 대표 랜드마크 12곳 귀여운 2D 도트 스프라이트(빅벤·타워브리지·런던아이·더샤드·세인트폴·버킹엄·대영박물관·리버티·자연사박물관·코벤트가든·해롯·노팅힐)** + 골든아워 방향성 조명 + 바닥 그림자 위 수직 2D 도트 핀.
     - `public/maplibre-gl-worker.js` 정적 서빙으로 Next.js 15 Webpack 워커 로딩 이슈 해결.
     - 우측 상단 5종 전환(`동숲 맵 / HD-2.5D / 다국어 / 기본 / 위성`).
- **다음 할 일 (TODO)**:
  - 동숲 맵 색감·라벨 밀도 오너 피드백 반영 미세 조정
  - 공개 배포 & PWA

### [2026-12-11] Gemini (Antigravity) — 2D 도트(픽셀아트) 지도 모드 추가
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (변동 없음; 런던 686)
- **변경 내역**:
  1. **실시간 2D 도트 타일 렌더러 (`도트 맵`)** (`src/components/MapView.tsx`):
     - `L.GridLayer` 기반 캔버스 타일 프로세서(`createPixelTileLayer`)로 무키 검증 완료된 **Esri World Street Map** 타일을 스무스 다운샘플링(85×85)해 잔노이즈를 제거한 뒤 9색 파스텔 도트 팔레트 + 3×3 픽셀 블록으로 렌더링.
     - 우측 상단 토글(`도트 맵 / 다국어 / 기본 / 위성`)로 언제든 일반 지도와 전환 가능. (주의: CARTO 타일은 API KEY REQUIRED 워터마크가 출력되므로 사용 금지)
  2. **2D 도트 스프라이트 핀 & 픽셀 컨트롤 UI** (`src/components/MapView.tsx`, `src/app/globals.css`):
     - 뷰티(향수병)·맛집(버거)·여행(별)·방문완료(체크)용 `crispEdges` 12×12 SVG 도트 스프라이트와 픽셀 클러스터 배지 적용.
     - 도트 모드 활성화 시 줌 버튼, 범례, 내 위치 버튼, 툴팁까지 2px 다크 픽셀 테두리·하드 섀도우 스타일로 통일.
- **다음 할 일 (TODO)**:
  - 도트 맵 팔레트·픽셀 크기(64×64 vs 80×80 등) 오너 피드백 반영 미세 조정
  - 공개 배포 & PWA

### [2026-12-11] Gemini (Antigravity) — 데이터 신뢰성 점검 및 정제 (폐업·중복 정리, 우편번호 100%, 이미지 통일)
- **현재 데이터**: 총 **707개 스팟** / **12개 추천 코스** (런던 686, 기타 7개 도시 21)
- **변경 내역**:
  1. **폐업·비존재·백화점 중복 포인터 14곳 삭제** (`data/db.json`):
     - 완전 폐업/브랜드 종료: `REN Clean Skincare`(2025 Q3 브랜드 종료), `Morphe`(영국 오프라인 매장 전원 폐점), `Content Beauty & Wellbeing`(오프라인 폐점·온라인 전환), `Dum Dum Donutterie`(Boxpark Shoreditch 폐점), `Floral Street`(코벤트가든 플래그십 폐점).
     - 단독 매장 부재·중복 포인터: `Ostens`, `Vyrao`, `Lush Spa Soho`(옥스퍼드 플래그십 중복), `REFY`, `VIEVE`, `Pai Skincare`, `Liz Earle`, `Aromatherapy Associates`, `Acqua di Parma(ID/주소 불일치)` 정리.
  2. **모호 주소·이전 매장 9곳 실주소·좌표 확정** (`data/db.json`):
     - `Dolce VyTA`(46 The Market, Covent Garden WC2E 8RD), `The Eclectic Collection`(491 Garratt Ln SW18 4SW), `Pierre Marcolini`(56 Regent St W1B 4DY), `Panadera Bakery`(켄티시타운 폐점 → 소호 3 Hopkins St W1F 0HS 정식 이전), `Soft Serve Society`(Boxpark 폐점 → 코벤트가든 33 Earlham St WC2H 9LA 이전), `Jorum Studio`(2 Marylebone St W1G 8JQ), `Maya Njie`(91A Rivington St EC2A 3AY 예약제 워크숍 명시), `Chin Chin Labs`(캠든 마켓 49-50 Camden Lock Pl NW1 8AF), `Floatworks`(Vauxhall 폐점 → 엔젤 21 Essex Rd N1 2SA 이전).
  3. **런던 우편번호(UK Postcode) 100% 보강**: `postcodes.io`(영국 ONS 공식 오픈데이터) 역지오코딩으로 누락 257곳 + 대형 공원 5곳 공식 우편번호 보완 (런던 686/686 = 100%).
  4. **기타 도시 18곳 Unsplash 이미지 정리**: 서울·도쿄·상하이·파리·방콕·뉴욕 초기 시드 18곳의 범용 Unsplash URL을 빈 값(`""`)으로 통일해 전 도시 저작권·실장소 정책(Rule 4.1) 일원화.
- **다음 할 일 (TODO)**:
  - **구글맵 실시간 평점·리뷰 수 전수 점검**: Chrome으로 잔여 런던 매장 평점/폐업 추가 모니터링
  - **공개 배포 & PWA**: Vercel 배포 후 PWA 추가

### [2026-12-11] Gemini (Antigravity) — 4단계 가격대 2차 필터 (`무료 / £ / ££ / £££`) 추가
- **현재 데이터**: 총 **721개 스팟** / **12개 추천 코스** (변동 없음; 런던 700)
- **변경 내역**:
  1. **다통화 4단계 가격대 자동 분류** (`src/lib/geo.ts`): `PriceTier` (`free | low | mid | high`), `PRICE_TIER_META`, `getPriceTier(spot)` 추가 (GBP·EUR·USD·KRW·JPY·CNY·THB 파싱 지원). 기존 `THEME_CHIPS`에서 중복되는 `무료`·`가성비` 칩 제거.
  2. **2차 가격대 필터 바 & 카드 배지 & URL 동기화** (`src/components/SpotExplorer.tsx`):
     - 카테고리(`전체 / 뷰티 / 맛집 / 여행`) 아래에 5단계 가격대 필터(`전체 가격 / 무료 / £ / ££ / £££`) 배치, 2축 조합 필터링 및 `?price=free|low|mid|high` URL 쿼리 동기화 지원.
     - 각 스팟 카드에 통일된 가격대 티어 배지(`무료`, `£`, `££`, `£££`, 호버 시 상세 금액 표시) 노출.
- **다음 할 일 (TODO)**:
  - **구글맵 리뷰 점검**: Chrome으로 `spot-uk-web-*` 등 런던 스팟 평점·폐업 여부 점검 후 오너 보고
  - **공개 배포 & PWA**: Vercel 배포 후 PWA 추가 (실제 매장 사진 필요 시 Google Places Photos API 검토)

### [2026-12-11] Gemini (Antigravity) — 지도 핀 겹침 해소 & 사진 없는 카드 리디자인
- **현재 데이터**: 총 **721개 스팟** / **12개 추천 코스** (변동 없음; 런던 700)
- **변경 내역**:
  1. **지도 핀 겹침 해소** (`MapView.tsx`): 전 줌 레벨(z17까지) 적응형 클러스터링 적용, 최대 확대(z18+) 시 같은 건물/코너 핀을 원형으로 펼치는 Spiderfy 추가, 기본 핀 크기 슬림화(`26px`~`30px`).
  2. **사진 없는 목록 카드 리디자인** (`src/lib/geo.ts`, `SpotExplorer.tsx`): 96×96 빈 아이콘 네모를 제거하고, 가로 전체를 쓰는 컴팩트 텍스트 카드(좌측 3px 카테고리 악센트 바 + 우측 상단 하트 + `getSpotSubType()` 세부 유형 배지 `🥐 베이커리 / ☕ 카페·브런치 / 🍺 펍 / 🧴 향수·프래그런스 / 🧖 스파·웰니스` + 가격대 표시)로 교체.
- **다음 할 일 (TODO)**:
  - **구글맵 리뷰 점검**: Chrome으로 `spot-uk-web-*` 등 런던 스팟 평점·폐업 여부 점검 후 오너 보고
  - **공개 배포 & PWA**: Vercel 배포 후 PWA 추가 (실제 매장 사진 필요 시 Google Places Photos API 검토)

### [2026-12-11] Gemini (Antigravity) — 편의성 업그레이드 2차 완료
- **현재 데이터**: 총 **721개 스팟** / **12개 추천 코스** (변동 없음; 런던 700)
- **변경 내역**:
  1. **상세 화면 주변 스팟 (반경 500m 최대 3곳)** (`SpotDetailModal.tsx`, `SpotExplorer.tsx`): 현재 보고 있는 스팟에서 반경 500m 이내 가장 가까운 다른 스팟 3곳을 거리·도보 시간과 함께 표시, 클릭 시 바로 이동.
  2. **코스 최단 동선 자동 정렬 + 구간 도보 시간 + 구글 지도 경유지 길찾기** (`src/lib/geo.ts`, `SpotExplorer.tsx`):
     - `optimizeSpotOrder()` (최근접 이웃 + 2-opt)로 코스/일정 최단 도보 순서 자동 정렬
     - 코스·일정 목록의 각 스팟 사이에 구간 도보 시간(`↓ 도보 약 N분`) 표시
     - `buildGoogleMapsRouteUrl()`로 경유지 전체를 구글 지도 도보 길찾기로 1클릭 열기 (코스 카드 · 내 일정 · 지도 경로 배너 모두 지원)
  3. **Day 1 / Day 2 / Day 3 멀티데이 일정표 + 텍스트 복사** (`src/lib/userState.ts`, `SpotExplorer.tsx`):
     - `내 일정` 탭 신설 (`localStorage` 영구 저장, `+ Day` 추가, 찜한 곳 → Day 일괄 담기, Day 경로 지도 표시)
     - `formatItineraryText()`로 전체 일정(주소·개인 메모·구간 도보 시간·구글 지도 경로 링크 포함)을 카톡/노션용 텍스트로 1클릭 복사
  4. **URL 공유 링크 & 상태 유지** (`SpotExplorer.tsx`, `SpotDetailModal.tsx`):
     - `?spot=<id>`, `?course=<id>`, `?city=...`, `?cat=...` 자동 복원 및 `replaceState` 동기화 (`?admin` 보존)
     - 스팟 상세·코스 카드에 공유 링크 복사 버튼 추가
- **다음 할 일 (TODO)**:
  - **구글맵 리뷰 점검**: Chrome으로 `spot-uk-web-*` 등 런던 스팟 평점·폐업 여부 점검 후 오너 보고 (4.3 규칙·리뷰 원문 미저장 준수)
  - **공개 배포 & PWA**: Vercel 배포 후 PWA(홈 화면 설치) 추가, 필요 시 다른 도시(파리·도쿄·상하이 등) 확장

### [2026-12-11] Gemini (Antigravity) — 편의성 업그레이드 1차 완료
- **현재 데이터**: 총 **721개 스팟** / **12개 추천 코스** (변동 없음; 런던 700)
- **변경 내역**:
  1. **내 위치 + 가까운 순 정렬** (`src/lib/geo.ts`, `MapView.tsx`, `SpotExplorer.tsx`): 지도에 내 위치 버튼(`navigator.geolocation`)과 파란색 현재 위치 마커 추가. 내 위치가 현재 지도에서 50km 이내면 내 위치 기준, 원격지(예: 한국에서 런던 탐색)면 지도 중심 기준으로 가까운 순 정렬 + 카드/상세에 거리(`350m`, `1.2km`) 표시.
  2. **찜하기(♡) + 가본 곳(✓) 체크** (`src/lib/userState.ts`, `SpotExplorer.tsx`, `SpotDetailModal.tsx`, `MapView.tsx`): `localStorage` 영구 저장, 카드·상세 하트 토글 및 "가본 곳" 체크, `찜한 곳` / `가본 곳` 필터, 지도 핀에 하트/방문 체크 배지 표시.
  3. **스팟별 나만의 한 줄 메모**: 상세 화면에서 개인 메모 입력·저장(`localStorage`), 목록 카드에 메모 배지 표시 및 검색창에서도 내 메모 내용 검색 지원.
  4. **테마 · 예산 퀵 필터 칩** (`THEME_CHIPS` in `src/lib/geo.ts`): `무료 입장 · 가성비 £20↓ · 워크인 · 애프터눈 티 · 펍 · 향수 · 스파 · 루프톱·전망 · 브런치·카페` 원탭 필터.
  5. **모바일 3단 하단 시트**: 기존 모바일 `지도/목록` 전체 전환 버튼을 제거하고, 모바일에서 지도 풀스크린을 유지한 채 아래에서 끌어올리거나 탭해 전환하는 `peek / half / full` 3단 시트로 교체.
- **다음 할 일 (TODO)**:
  - **편의성 업그레이드 2차**: 상세 화면 주변 스팟(반경 500m 3곳), 코스 최단 동선 자동 정렬 + 구간 도보 시간 + 구글 지도 경유지 전체 길찾기, Day 1/2/3 멀티데이 일정표 + 텍스트 복사, URL 공유 링크·상태 유지(`?spot=`, `?course=`)
  - **구글맵 리뷰 점검**: Chrome으로 `spot-uk-web-*` 등 런던 스팟 평점·폐업 여부 점검 후 오너 보고 (4.3 규칙·리뷰 원문 미저장 준수)
  - **PWA**: 공개 배포(Vercel 등) 시점에 추가

### [2026-12-11] Claude Code → Gemini 인수인계: 편의성 업그레이드 작업 목록
- **현재 데이터**: 총 **721개 스팟** / **12개 추천 코스** (런던 700: 뷰티 134 · 맛집 296 · 여행 270)
- **상태**: 오너 지시로 이후 작업은 **Gemini가 이어받음**. 개발 서버는 Claude가 띄운 `npm run dev`가 3000번 포트에서 실행 중일 수 있음 (화면이 깨지면 섹션 2의 복구 방법)
- **다음 할 일 (TODO, 위에서부터 우선순위)** — 1~3을 먼저 한 번에 하고 오너 확인 권장. 모두 서버·외부 API 없이 앱 안에서 처리
  1. **내 위치 + 가까운 순**: 지도에 내 위치 버튼(`navigator.geolocation`), 목록을 거리순 정렬하고 카드에 "350m" 표시. 위치 거부 시 지금처럼 동작
  2. **찜하기(하트)**: 카드·상세에 하트, `localStorage` 저장, "찜한 곳만" 필터. 로그인 없음
  3. **모바일 하단 시트**: 모바일에서 지도 전체 화면 + 목록은 아래에서 끌어올리는 시트(지금은 지도/목록 탭 전환)
  4. **테마 칩**: 검색창 아래 "애프터눈 티 · 루프톱 · 펍 · 향수 · 스파 · 무료 입장" 등 기존 `tags` 기반 원탭 필터
  5. **주변 스팟**: 상세 화면 아래 반경 500m 안 다른 스팟 3곳
  6. **코스 자동 정렬**: 코스 장소를 가까운 순으로 재배치 + 구간 도보 시간, "구글 지도 길찾기"로 경유지 전체 열기
  7. **공유 링크·상태 유지**: `?spot=<id>`, `?course=<id>`로 바로 열기, 새로고침해도 도시·카테고리·지도 위치 유지(URL 파라미터)
  8. **PWA(홈 화면 설치)**: 공개 배포(Vercel 등) 이후
  - 기존 TODO 유지: 구글맵 리뷰 점검(아래 항목), 4.1 사진 규칙, 4.3 문구 규칙(플랫폼명·좋아요 수 금지)

### [2026-12-11] Claude Code — 문구에서 좋아요 수·SNS 표현 정리
- **현재 데이터**: 총 **721개 스팟** / **12개 추천 코스** (변동 없음; 런던 700)
- **변경 내역**: 기존 스팟 문구 220곳을 자연스럽게 다시 씀 — "SNS 22K 좋아요 돌파", "SNS 추천 ·", "SNS그래머", "틱톡 바이럴템" 등 출처·수치 표현 제거. `#틱톡뷰티`·`#틱톡인기` 태그 삭제, 코스 제목 "바이럴 맛집" → "인기 맛집". 규칙 4.3에 반영
  - 남은 "SNS"·"좋아요"·"틱톡"·"바이럴"·"릴스" 표현 0건 (title·subtitle·summary·highlights·tips·tags·코스 기준)
- **다음 할 일 (TODO)**: 구글맵 리뷰 점검(Gemini 담당, 아래 항목)

### [2026-12-11] Claude Code — 사진 없는 스팟 표시 정리
- **현재 데이터**: 총 **721개 스팟** / **12개 추천 코스** (변동 없음; 런던 700)
- **변경 내역**: 사진 없는 스팟의 큰 컬러 그라데이션+이모지+동네명 썸네일을 차분한 단색 배경+선 아이콘(`src/components/CategoryPlaceholder.tsx`)으로 교체. 목록 카드는 옅은 카테고리색, 상세 화면은 어두운 배경에 높이를 줄임(사진 있으면 h-56, 없으면 h-40)
  - 오너 결정: 매장 사진은 당분간 넣지 않음(구글 이미지 검색 사진은 저작권 문제로 금지). 실제 매장 사진이 필요해지면 Google Places Photos API(키·요금, 저장 금지·출처 표시 필요)를 검토
- **다음 할 일 (TODO)**:
  - ~~좋아요·저장 수 문구 정리~~ → 위 항목에서 완료
  - 구글맵 리뷰 점검은 아래 항목대로 Gemini 담당

### [2026-12-11] Claude Code — 런던 스팟 +250 (웹 검증 큐레이션, 런던 700 달성)
- **현재 데이터**: 총 **721개 스팟** / **12개 추천 코스**
  - 런던 **700개** (뷰티 134 · 맛집 296 · 여행 270) · 파리 4 · 에든버러·서울·도쿄·상하이·방콕 각 3 · 뉴욕 2
- **변경 내역**: 런던 신규 250곳 (`spot-uk-web-*`; 여행 120 · 맛집 113 · 뷰티 17)
  - 여행: 외곽 공원·저택(햄 하우스, 사이언, 오스털리, 다운 하우스, 레드 하우스 등), 박물관·교회·경기장·리도 등. 맛집: 역사 펍, 차이나타운·인도·중동 레스토랑, 미쉐린(코어, 레스토랑 고든 램지, 셰 브루스 등), 애프터눈 티, 칵테일 바, 장어 파이·마시 가게, 마켓. 뷰티: 호텔 스파(식스 센시스 2026.3 개장 포함), 사우나·플로팅, 헤어 살롱·바버, 향수
  - 기존 450곳과 이름·id 중복 없음. 좌표는 OSM(Nominatim); 엉뚱한 곳에 잡힌 곳(Royal Exchange→서비턴, Brixton Windmill→브렌트 등 13곳)은 정밀 재검색 또는 알려진 좌표로 고정. 주소에는 우편번호를 넣지 않음
  - 폐업·불확실로 제외: Royal China Baker St(2026.3 폐업), The Ledbury, Jerusalem Tavern, Nicky Clarke, Bleach London, Light Salon, Teresa Tarmey, Murdock, Boadicea, 4160Tuesdays, George Northwood
  - 사진: 여행 108곳은 위키백과 자유 라이선스 대표 사진(Commons 960px 썸네일, 전부 접속 확인). 로고·그림·옛 행사 사진뿐인 곳(Hamleys, Transport Museum, Estorick, Horse Guards 등)과 맛집·뷰티는 `imageUrl: ""`
  - 출처 필드는 4.2 "웹 검증 큐레이션" 규칙, 화면 문구에 플랫폼 이름 없음(4.3)
- **다음 할 일 (TODO)**:
  - 런던 700 목표 달성. 이후엔 다른 도시 확장(4.4 체크리스트) 또는 맛집·뷰티 사진을 오너가 직접 등록(`/?admin`)
  - 실제 게시물 기반 보강은 로그인된 Chrome이 있는 Gemini 쪽에서 (샤오홍슈 `300011` 주의)
  - **(Gemini 담당, 오너 지시) 구글맵 리뷰 점검**: 지금까지 스팟은 구글맵 평점·리뷰를 보지 않고 선정됨. Chrome으로 구글맵을 열어 런던 스팟(특히 `spot-uk-web-*` 350곳)의 평점·리뷰 수·최근 리뷰 분위기를 확인하고, 기준 미달(예: 평점 4.2 미만, 리뷰 50개 미만, 최근 폐업/임시휴업 표시) 목록을 먼저 오너에게 보고한 뒤 삭제·교체. 리뷰 원문은 db.json에 저장하지 말 것

### [2026-12-10] Claude Code — 런던 스팟 +100 (웹 검증 큐레이션)
- **현재 데이터**: 총 **471개 스팟** / **12개 추천 코스**
  - 런던 **450개** (뷰티 117 · 맛집 183 · 여행 150) · 파리 4 · 에든버러·서울·도쿄·상하이·방콕 각 3 · 뉴욕 2
- **변경 내역**: 런던 신규 100곳 (`spot-uk-web-*`; 여행 37 · 맛집 39 · 뷰티 24)
  - 기존 350곳과 중복 없음. 좌표는 OpenStreetMap으로 확인 (Albert Memorial만 위키백과 좌표로 고정), OSM과 우편번호가 다르고 확실하지 않은 12곳은 주소에서 우편번호 제외
  - 폐업 확인 후 제외: Lyle's(2025.5 폐업), Hakkasan Hanway Place(2025.2), Jen Cafe(2022), 영업/주소 불확실: Banya No.1, Hari's, Czech & Speake, The Organic Pharmacy, Mangal 2
  - 사진: 여행 36곳은 위키백과 자유 라이선스 대표 사진(Wikimedia Commons, 960px 썸네일, 전부 접속 확인), Imperial War Museum(로고뿐)과 맛집·뷰티는 `imageUrl: ""`
  - 출처 필드는 4.2의 "웹 검증 큐레이션" 규칙대로 (작성자·좋아요 수 없음). 화면 문구에 플랫폼 이름 없음 (4.3)
- **다음 할 일 (TODO)**:
  - 런던 700개 목표까지 250개 남음. 실제 게시물 수집은 로그인된 Chrome이 있는 Gemini 쪽에서 진행 권장 (샤오홍슈 `300011` 주의)
  - 웹 검증으로 더 추가할 경우 기존 데이터가 적은 동네(남런던·동런던·서런던 외곽)와 뷰티 위주로

### [2026-12-10] Claude Code — 빌드 폴더 분리
- **현재 데이터**: 총 **371개 스팟** / **12개 추천 코스** (변동 없음)
- **변경 내역**: `npm run build`가 실행 중인 개발 서버의 `.next/`를 덮어써 화면 CSS가 깨지던 문제 수정 → 빌드 결과를 `.next-build/`로 분리 (`next.config.ts`, `.gitignore`, Next가 자동 수정한 `tsconfig.json`). 섹션 2 참고
- **다음 할 일 (TODO)**: 런던 추가 실수집 (4.3 규칙 적용)

### [2026-12-10] Claude Code — UI 단순화 & 출처 표기 제거
- **현재 데이터**: 총 **371개 스팟** / **12개 추천 코스** (변동 없음; 런던 350 · 파리 4 · 에든버러·서울·도쿄·상하이·방콕 각 3 · 뉴욕 2)
- **변경 내역**:
  - 목록이 **지도에 보이는 영역의 스팟만** 표시 (지도 이동 = 필터). 검색어가 있으면 영역 무시하고 전체 검색 결과 표시. 동네(`district`) 필터 제거
  - 필터를 **카테고리 + 검색**만 남김. 출처 필터 제거, 도시 퀵 점프 바 → 헤더 **도시 드롭다운(기본 런던)**
  - 카테고리를 바꿔도 지도가 도시 중심으로 되돌아가던 문제 수정 (`MapView` focusCity effect)
  - 관리 기능(정보 올리기·사진 등록·삭제)은 `/?admin` 에서만 표시
  - 상세 화면: 출처 배지·샤오홍슈/인스타 버튼·"저작권 보호" 문구·큐레이터 핸들·좌표 제거, `구글 지도` 버튼만 유지
  - 화면 문구에서 플랫폼 이름 제거: 헤더/페이지 제목, 스팟 문구 166곳(플랫폼명 → "SNS"), 플랫폼명 태그 삭제, 코스 2개 제목 수정 → 규칙은 **4.3** 참고
- **다음 할 일 (TODO)**:
  - 런던 추가 실수집 (새 스팟 문구에도 4.3 규칙 적용)
  - 필요 시: 모바일에서 지도 위 끌어올리는 목록 시트, 상세 화면 추가 정리, 북마크/방문 체크, Vercel 배포

### [2026-12-10] Gemini (Antigravity)
- **현재 데이터**: 총 **371개 스팟** / **12개 추천 코스**
  - 런던 **350개** (뷰티 93 · 맛집 144 · 여행 113; 이 중 최근 25개는 로그인된 Chrome으로 실제 샤오홍슈/인스타 2026 게시물 직접 수집)
  - 에든버러 3 · 파리 4 · 서울 3 · 도쿄 3 · 상하이 3 · 방콕 3 · 뉴욕 2
- **완료한 주요 기능**:
  - Next.js 15 + Leaflet 무키 지도(Esri / OSM / 위성 전환) + 픽셀 기반 핀 클러스터링 + 동네별(`district`) 필터
  - 저작권 안전 사진 정리(검증된 실제 장소 Wikimedia CC 사진 139곳 유지, 개별 매장 189+곳은 `imageUrl: ""` 에디토리얼 카드 + 구글지도/샤오홍슈/인스타 실제 사진 링크 + `PATCH /api/spots` 직접 등록)
  - 단건 원문 파서 + JSON 일괄 업로드 모달(`IngestModal`)
- **주의/참고 사항**:
  - 샤오홍슈 웹은 연속 클릭 시 보안 제한(`300011`)이 걸릴 수 있으므로 천천히/소량 탐색 권장
  - 로컬 개발 서버: `cd /Users/minkicho/Desktop/codex/spot-curator && npm run dev` (`http://localhost:3000`)
- **다음 추천 작업 (TODO)**:
  - 런던 추가 실수집 또는 다음 도시(파리·도쿄·상하이·뉴욕 등) 확장
  - 필요 시 북마크(하트)/방문 체크 기능, Vercel 무료 웹 배포 (+ Supabase DB 연동)
