# mapsy-frontend

mapsy 내 옷장의 프론트엔드. Vite + React + TypeScript SPA이며 PWA로 설치된다.

전체 스펙은 [`../docs/PRD.md`](../docs/PRD.md), 배포 절차는
[`../docs/DEPLOY.md`](../docs/DEPLOY.md)를 참고.

## 시작하기

```bash
# 저장소 루트에서
pnpm install          # prepare 훅이 panda codegen까지 돌림

cp mapsy-frontend/.env.example mapsy-frontend/.env.local
# Supabase 대시보드(Project Settings → API Keys)에서 값을 채운다

pnpm dev
```

`.env.local` 없이도 앱은 뜬다. 인증 게이트가 이 경우를 **미리보기 모드**로 취급해
로그인을 요구하지 않고, 상단에 배너로 알려준다. Supabase 프로젝트를 만들기 전에도
UI를 그대로 만들 수 있다.

환경변수가 있으면 게이트가 정상 동작한다 — 미인증 방문자는 `/login`으로 보내지고,
로그인 후엔 원래 열려던 경로로 돌아온다.

## 스크립트

저장소 루트에서 실행하면 이 패키지로 전달된다.

| 명령 | 설명 |
|---|---|
| `pnpm dev` | 개발 서버 |
| `pnpm build` | 타입 체크 후 프로덕션 빌드 |
| `pnpm preview` | 빌드 결과 미리보기 |
| `pnpm typecheck` | `tsc -b` |
| `pnpm codegen` | Panda CSS 재생성 |
| `pnpm lint` | oxlint |
| `pnpm test` | vitest (순수 로직) |
| `pnpm types:gen` | Supabase 스키마에서 DB 타입 재생성 |
| `pnpm cf:dev` | Cloudflare Workers 런타임(`wrangler dev`)으로 확인 |
| `pnpm cf:deploy` | Cloudflare Workers 배포 |

## 구조

[Feature-Sliced Design](https://feature-sliced.design)을 따른다.

```
src/
├── app/            앱 전역 — 라우트 테이블, 프로바이더, 레이아웃 셸 겸 인증 게이트
│   ├── providers/    QueryClient · BrowserRouter
│   └── layouts/      AppLayout
├── pages/          라우트 하나 = 슬라이스 하나
│   ├── wardrobe/ item-detail/ item-new/ item-edit/ login/ settings/
├── entities/       도메인 객체 — 그 객체를 읽고 쓰는 일 중 웹에 남은 것
│   └── item/
│       ├── api/      쓰기의 Supabase 호출 · 사진 업로드 · RPC 인자(imagePayload)
│       ├── model/    등록·편집 뮤테이션 훅 · 업로드 대기열 · 폼의 사진 항목
│       └── ui/       ItemCard
├── features/       엔티티 하나로 안 떨어지는 사용자 동작
│   ├── auth/           구글 로그인 · 로그아웃
│   ├── item-delete/    core의 삭제 훅을 jsdom으로 도는 테스트뿐 (훅은 `@mapsy/core/item-delete`)
│   ├── item-form/      등록·편집 폼 · 사진 선택과 끌어서 순서 변경
│   ├── item-photos/    뷰어 · 팬/줌 기하
│   ├── wardrobe-filter/  필터 바텀시트
│   └── wear-log/       착용 기록 버튼과 고르는 동안의 아래 행 (판단은 `@mapsy/core/wear-log`)
└── shared/
    ├── api/        supabase 클라이언트 등록 · 서비스워커 사진 캐시
    ├── lib/        이미지 처리 · 날짜 · 포맷 · 유틸
    └── ui/         공용 컴포넌트
```

플랫폼과 무관한 것은 [`@mapsy/core`](../packages/core)에 있다 — 프리셋, DB 타입, 옷장·착용
기록 읽기, 착용 뮤테이션과 고르기(`wear-log`), 즐겨찾기·처분·삭제, 세션, 필터·정렬, 사진 서명(`useItemPhotos`), 날짜·포맷과
`useToday`, 디자인 토큰. `panda.config.ts`의 색·모서리·타입 스케일은 `@mapsy/core/tokens`에서
지어진다 — Panda의 설정 로더가 esbuild로 설정 파일을 번들하므로 워크스페이스의 TS 패키지를
그대로 import할 수 있다. 그 파일은 아무것도 import하지 않는다(`tsconfig.node.json`의 nodenext
해석이 확장자 없는 상대 import를 거부한다). `useToday`가 받는 "다시 앞으로 왔다" 신호의 웹 판은
`shared/lib/windowResume.ts`다. 규칙은
[`../README.md`](../README.md)의 `packages/core` 절.

**core는 `shared` 아래 층으로 본다.** 어느 층이든 `@mapsy/core/<영역>`을 직접 import하고, 웹
슬라이스는 core를 다시 내보내지 않는다. `useWardrobe`는 `@mapsy/core/item`에서,
`useCreateItem`은 `@/entities/item`에서 온다. 같은 것이 두 이름으로 보이면 테스트의 `vi.mock`이
한쪽만 바꾸고, 다른 쪽으로 import한 화면은 진짜를 그대로 부른다. 대가는 슬라이스 규칙이 core에는
닿지 않는다는 것이다 — features가 `@mapsy/core/auth`를 부르는 것을 동일 층 규칙이 막지 않는다.
core 안에서 lint가 보는 것은 영역끼리 `index.ts`로만 닿는다는 것까지고, 방향은 보지 않는다.
그래서 `.oxlintrc.json`은 바꾸지 않았다 — 웹 슬라이스 규칙은 그대로 웹 코드에만 걸린다.

**`main.tsx`가 렌더 전에 `setupSupabase()`를 부른다.** 환경변수가 있으면 클라이언트를 만드는 법을
core에 등록하고, 없으면 아무것도 등록하지 않아 미리보기 모드가 된다. 그래서 `App`만 마운트하는
테스트는 목 없이도 백엔드를 부르지 않는다.

**엔티티가 자기 CRUD를 갖는다.** `useSetFavorite`도 `useDeleteItem`도
`entities/item`에 있다 — 사용자 동작이지만 옷 하나를 읽고 쓰는 것 이상이 아니고,
훅 하나짜리 슬라이스를 네 개 만드는 편이 더 나쁘다. `features/`로 올라가는 건
**여러 엔티티를 엮거나 엔티티에 속하지 않는** 동작이다: 로그인, 폼, 필터, 사진 뷰어.

**세그먼트가 곧 관심사다.** 슬라이스 안에서 `api/`는 바깥과 말하는 코드, `model/`은 상태와
도메인 규칙, `lib/`는 순수 로직, `ui/`는 그리는 코드다. 어디에 넣을지 애매하면 "이게 없으면
무엇이 안 되나"로 정한다.

**슬라이스 밖에서는 `index.ts`만 본다.** `@/entities/item`은 되고
`@/entities/item/model/queries`는 안 된다 — 그래야 내부 배치를 호출부를 건드리지 않고 바꿀 수
있고, 공개할 생각이 없던 것(`setItemPhotos`, `toImagePayload`)이 새어나가지 않는다. core도
같다 — `exports`에 적힌 영역의 `index.ts`만 해석된다. `shared/`는
슬라이스가 없으므로 파일을 직접 가리킨다 (`@/shared/lib/clamp`).

**슬라이스는 `슬라이스/세그먼트/파일` 3단계로 평평하게 유지한다.** 파일이 커지면 폴더를 하나 더
파지 말고 같은 세그먼트 안에서 나눈다 — `ui/PhotoViewer/Zoom.tsx`가 아니라
`ui/PhotoViewerZoom.tsx`다. lint가 이걸 강제하고 있다: `../../`가 금지라 세그먼트 아래로 한
단계만 들어가도 형제 세그먼트에 닿을 방법이 없어진다(별칭 경로는 동일 층 규칙이 막고, 상대
경로는 이 규칙이 막는다). `no-restricted-imports`로는 "같은 슬라이스 안이면 허용"을 표현할 수
없어서 생기는 제약이고, FSD가 권하는 모양이기도 하다.

**의존 방향은 아래로만.** `app → pages → features → entities → shared`. 같은 층의 슬라이스끼리도
서로 import하지 않는다 — 화면에서 조합한다.

**이 세 규칙은 문서가 아니라 lint가 강제한다.** `.oxlintrc.json`의 `no-restricted-imports`가
딥 임포트·상향 의존·동일 층 임포트를 전부 잡는다. 오버라이드 글롭이 `src/shared/**`가 아니라
`**/shared/**`인 것이 중요하다 — 전자는 **아무 파일도 매칭하지 못해 규칙이 조용히 죽고**,
lint는 통과한다.

**lint가 보는 것은 import 방향뿐이다.** 그래서 lint 메시지에는 lint가 실제로 잡는 것만 적는다 —
강제되지 않는 약속을 강제 장치 안에 적어두면, 그 약속이 깨졌을 때 아무 신호도 안 난다.

### 최하층에 도메인이 있는 것

카테고리·색상·사이즈·계절 프리셋은 `@mapsy/core/config`에, 제약 이름 → 한국어 문구는
`@mapsy/core/lib`의 `errorMessage`에 있다. 웹의 `shared/ui/ColorSwatch`도 거기서 `ColorId`를
가져온다. 즉 **"옷이 무엇인가"의 어휘가 최하층에 있다.** 원래 FSD대로면 엔티티에 있어야 한다.

의도된 절충이다. 이 프리셋들은 entities·features·pages 세 층이 고르게 쓰는 어휘이고, 엔티티로
내리면 `ColorSwatch` 같은 공용 컴포넌트가 엔티티에 갇힌다. 그래서 선은 어휘가 아니라 **동작**에
긋는다 — 최하층은 도메인 값을 알아도 되지만 도메인 일을 하지는 않는다. 색을 칠하는 Panda 토큰
(`swatchVar`)만은 웹의 것이라 `ColorSwatch`에 남았다. 쿼리 키가 config가 아니라 각 영역에 있는
것은 이 선 때문이 아니라, **키가 캐시 주소라 페처와 같은 자리에 있어야 하기 때문**이다.

## 데이터

**서버에서 오는 것은 전부 react-query를 통한다.** 컴포넌트에 `useEffect` + `useState`로 짠
페치가 있으면 그건 아직 옮기지 않은 것이다 — 경합 취소, 재시도, 캐시를 손으로 다시 만들게 된다.

**쿼리 키는 페처를 소유한 영역이 갖는다** — 옷장은
[`core/src/item/queryKeys.ts`](../packages/core/src/item/queryKeys.ts), 서명 URL은
`signPaths` 바로 옆인 [`core/src/storage/storage.ts`](../packages/core/src/storage/storage.ts).
옷장 뮤테이션은 웹에 있지만 키는 core의 `wardrobeKeys` 하나를 import한다. 호출부에 직접 적지
않는 이유는, 옷장 항목 하나를 뮤테이션 다섯 개가 패치·취소·무효화하는데 그중 하나만 키가
어긋나도 `setQueryData`가 아무도 읽지 않는 항목에 조용히 쓰고 **에러를 내지 않기** 때문이다.
`wardrobeKeys`에서 `all`은 접두사(취소·무효화용), `list()`는 정확한 키
(`setQueryData`/`getQueryData`용)다 — 둘을 바꿔 쓰면 조용히 어긋난다.

전역 레지스트리를 두지 않는 이유는 **키가 캐시 주소라서**다. 주소는 그 자리를 채우는 코드 옆에
있어야 하고, 레지스트리는 둘을 import 하나만큼 떼어놓으면서 얻는 게 없다 — 막으려던 드리프트는
키 파일과 그 옆 뮤테이션들 사이의 것이고, 그 둘은 어느 쪽이든 이웃이다.

**캐시 기본값을 그냥 물려받지 않는다.** 서명 URL 쿼리는 `staleTime`을 URL 수명에 맞춰 따로
잡는다 — 목록용 30분을 그대로 쓰면 30분마다 재서명되고, `<img src>`가 전부 바뀌어 원본
사진을 다시 받는다. 브라우저는 토큰까지 포함한 URL 전체로 캐시하므로 같은 객체라도 새 URL은
새 요청이다. **그리드 썸네일에는 이 비용이 아직 남아 있다** — 아래 참고.

`staleTime`에서 TTL의 몇 분을 빼느냐가 그대로 **화면에 넘어가는 URL의 잔여 수명 바닥값**이다.
타이머로 재서명하는 게 없어서(마운트·포커스·재연결만 트리거고 셋 다 stale 판정을 거친다) stale
직전에 꺼내 쓴 항목은 정확히 그 여유분만 남은 URL을 들고 있다. 지금은 한 시간이고, 그 한 시간
동안 앱을 백그라운드로 안 보낸 채 계속 보고 있으면 사진이 깨진다. `gcTime`으로는 이 바닥을 못
올린다 — 두 값은 각각 *서명 시각*과 *마지막 관측자가 떠난 시각*부터 재는 다른 시계다.

옷장은 한 번 받아 클라이언트에서 거른다(PRD §8.4). 캐시 항목이 하나뿐이라 뮤테이션은
**무효화 대신 그 항목을 직접 패치한다** — 즐겨찾기 별 하나 누를 때마다 전량 refetch가 돌면
커버 URL이 전부 다시 서명되고 그리드의 모든 썸네일이 다시 로드된다. 이유는
[`packages/core/src/item/mutations.ts`](../packages/core/src/item/mutations.ts)의
`useWardrobeCachePatch` 주석에 있다.

## 테스트 범위

**결정이 들어있는 로직은 순수 함수로 분리해 테스트한다** — 초성 검색, 필터·정렬, DB 행 매핑,
이미지 리사이즈/크롭 기하. 이 부분은 Supabase 없이 돌아가고 실제로 검증돼 있다. 그중 core로 간
것의 테스트는 core에서 돈다(`pnpm test`가 둘 다 부른다).

**생성물이 두 개 있고 둘 다 스키마에서 나온다.** `dbConstraints.generated.ts`는 제약의 이름과
정의를 함께 담는다 — 이름은 `errorMessage`가 전부 한국어 문구로 매핑하는지를, 정의는
`features/item-form/model/limits.test.ts`가 폼의 미러 값과 맞는지를 지킨다. 이름만으로는
부족했다: `items_price_max`는 이름을 그대로 둔 채 숫자만 열 배 틀렸고, 찾아낸 건 사진 다섯
장을 이미 올린 사용자였다. 마이그레이션에 새 상한이 생기면 그 테스트가 **미러를 만들든지
이유를 적든지** 하라고 막는다.

**순수 함수로 안 떨어지는 것은 jsdom으로 테스트한다.** 캐시·리렌더·클릭이 곧 동작인 쪽 —
`useItemPhotos`(`photoSlots`가 자기 주석에서 "이 규칙을 양방향으로 두 번 틀렸다"고 적고 있고,
틀렸던 그 URL을 만드는 쪽이 이 훅이다), `PhotoPicker`, `WardrobePage` 같은 것들. 파일 맨 위
`@vitest-environment jsdom` 주석으로 그 파일만 jsdom을 쓰고, 나머지는 node 그대로다.
core의 훅(`useItemPhotos`, `useSession`)이라도 jsdom이 필요한 테스트는 여기 있다 — core에는 DOM이
없다. 그 테스트는 `@mapsy/core/supabase` 같은 공개 경로를 목으로 바꾼다.

**Supabase를 실제로 부르는 부분(`entities/item/api`, core의 `fetchWardrobe`·`wearApi`)은 자동
테스트가 없다.** 뮤테이션이 캐시를
어떻게 고치는지는 API를 mock해서 잡고(`queries.test.tsx`, `queries.photos.test.tsx`), RPC의
계약은 `pnpm test:db`가 실물 Postgres로 잡지만, 그 둘을 잇는 요청 자체는 손으로 밟아봐야
한다 — 등록 → 조회 → 편집(사진 포함) → 삭제. 다만 행/삽입 타입은
`packages/core/src/supabase/database.types.ts`(실제 스키마에서 생성)에서 오므로 컬럼 이름과
nullability는 컴파일 타임에 검증된다.

스키마를 바꾸면 `pnpm types:gen`으로 타입을 다시 생성한다. `database.types.ts`는 생성물이니
직접 고치지 않는다.

## 스타일링

Panda CSS를 쓴다. **`styled-system/`은 생성물이라 커밋하지 않고 직접 수정하지 않는다.**
`panda.config.ts`를 바꾸면 `pnpm codegen`을 다시 돌려야 토큰과 레시피가 반영된다.

규약과 문서 라우팅은 [`../.claude/skills/panda-css/`](../.claude/skills/panda-css/SKILL.md)에
정리되어 있다. Panda는 빌드타임 추출기라 잘못된 형태로 쓰면 **에러 없이 CSS만 조용히
누락되므로**, 레시피·패턴·조건·토큰을 건드릴 땐 기억에 의존하지 말고 스킬의 라우팅 테이블을
따라 최신 문서를 확인할 것.

코드 포맷은 이 패키지가 아니라 레포 전체에 걸린다 — 설정도 명령도 루트에 있다
([`../README.md`](../README.md)의 포맷 절). 포맷 대상이 아닌 생성물 둘은 이제 `packages/core`에
있고, 이유는 같은 절에 적혀 있다.

## 아직 없는 것

- **필터 바텀시트.** 검색·카테고리 칩·정렬은 붙었지만 색상·사이즈·계절·브랜드·태그를 고르는
  시트가 없다. `applyFilters`는 이미 모든 축을 처리하므로 UI만 얹으면 된다.
- **그리드 커버 썸네일이 30분마다 다시 내려온다.** `fetchWardrobe`가 실행될 때마다 커버를 전부
  새로 서명하는데, `useWardrobe`는 전역 기본값(staleTime 30분 + `refetchOnWindowFocus`)을
  쓴다. 상세 화면 원본에서 고친 것과 같은 낭비지만, 같은 방법으로는 못 고친다 — 이 쿼리의
  `staleTime`은 URL 수명뿐 아니라 **행 신선도**(다른 기기에서 추가된 옷)도 겸하고 있어서
  3.5시간으로 올릴 수 없다. 제대로 하려면 커버 서명을 별도 쿼리로 떼고 행 데이터는 30분에
  둬야 한다. 원본보다는 싸고(썸네일 400px) `SquarePhoto`가 `loading="lazy"`라 화면 밖은
  유예되므로 급하지 않다.
- 로그아웃 (설정 화면이 스텁)
- **PWA 아이콘이 SVG 하나뿐.** `manifest.icons`가 SVG라 Android 설치 배너 조건을 못 채울 수
  있고, iOS는 SVG `apple-touch-icon`을 무시하므로 아예 링크를 걸지 않았다. 192·512 PNG와
  maskable, 180 PNG(apple-touch-icon)가 필요하다.
- 라우트 코드 스플리팅과 에러 바운더리 없음
