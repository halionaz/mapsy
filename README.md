# mapsy

패션 서비스. 첫 기능은 **내 옷장** — 가진 옷을 사진으로 등록하고 카테고리·색상·사이즈·계절로
한눈에 모아본다.

전체 스펙은 [`docs/PRD.md`](docs/PRD.md), 배포는 [`docs/DEPLOY.md`](docs/DEPLOY.md).

## 구성

pnpm workspace 모노레포다.

```
mapsy/
├── mapsy-frontend/   Vite + React SPA (PWA)
├── mapsy-native/     Expo (React Native) iOS·Android 앱
├── packages/core/    @mapsy/core — 두 앱이 함께 쓰는 도메인 로직 (아래 참고)
├── supabase/         스키마 마이그레이션 · RLS · DB 회귀 테스트
├── scripts/          저장소 도구
├── .githooks/        git 훅 — pnpm install이 core.hooksPath로 연결한다
└── docs/PRD.md       제품 명세
```

`mapsy-server`가 생기면 형제 디렉토리로 붙는다 — 워크스페이스 글롭이
`mapsy-*`·`packages/*`라 파일을 고칠 필요 없이 잡힌다. 앱은 `mapsy-*`, 앱이 import하는
내부 패키지는 `packages/*`다.

## `packages/core`

`@mapsy/core`는 웹과 네이티브가 함께 쓰는 것 — 옷의 어휘(프리셋·생성된 제약 목록·DB 타입),
Supabase 읽기와 react-query 훅, 필터·정렬·날짜 포맷 같은 순수 로직, 그리고 디자인 토큰
(`@mapsy/core/tokens` — 웹의 Panda 테마와 네이티브의 Unistyles 테마가 같은 값에서 지어진다)이다. 영역은 `package.json`의
`exports`에 하나씩 있고(`@mapsy/core/item`, `@mapsy/core/wear` …), 각 영역의 `index.ts`가
공개 API다. `exports`에 없는 경로는 해석되지 않으므로 깊은 import는 lint가 아니라 컴파일이
막는다.

**빌드가 없다.** TS 소스를 그대로 내보내고 앱의 번들러(Vite·Metro)가 컴파일한다. 그래서
웹의 `tsc -b`가 core 소스를 웹 설정으로 다시 검사하고, core의 tsconfig는 웹보다 느슨하면
안 된다.

**어느 앱에서도 돌아야 한다.** 그래서 core는 다음을 하지 않고, core의 typecheck(`lib`에 DOM
없음, `types: []`)와 lint가 그것을 막는다.

- **환경변수를 읽지 않는다.** Supabase 클라이언트는 앱이 만든다. 앱이 렌더 전에
  `configureSupabase(() => createClient(…))`로 만드는 법을 등록하고, core는 `getSupabase()`·
  `isSupabaseConfigured()`로 그것을 쓴다. 아무것도 등록하지 않은 것이 미리보기 모드다.
- **DOM·브라우저 API를 쓰지 않는다.** 사진을 *만드는* 것(웹은 캔버스·워커, 네이티브는
  expo-image-manipulator)은 앱에 있고, 결과는 `UploadablePhoto`(본문·크기·확장자·미리보기 주소·반납
  함수)로 core에 넘어온다. 올리기, 업로드 대기열, 옷 쓰기 전부, 착용 기록은 core에 있다. 본문 타입은
  Supabase의 인자 타입을 가져오지 않고 모양으로 적는다 — 그쪽은 DOM·Node 이름의 유니온이라 core에서
  `any`가 됐다. 웹 `Blob`과 네이티브 `ArrayBuffer`가 그 모양을 만족한다(`item/photo.ts`).
  예외는 두 앱 모두에 있는 전역 둘이다. 착용 기록 초안의 동기 `localStorage`(웹은 브라우저의 것,
  네이티브는 expo-sqlite가 까는 것 — `wear-log/wearDraft.ts`)와 id를 짓는 `crypto.getRandomValues`
  (네이티브는 expo-crypto로 채운 것 — `lib/newId.ts`). core는 쓰는 메서드만 타입으로 적는다.
- **별칭을 쓰지 않는다.** 소스를 컴파일하는 앱마다 따로 설정해야 해서, 안에서는 상대 경로만
  쓰고 다른 영역은 그 `index.ts`(`../supabase`)로만 닿는다 — core의 lint가 강제한다. 웹
  테스트가 `@mapsy/core/<영역>`을 목으로 바꾸면 index를 거친 import만 그 목을 보기 때문이다.

`react`·`@tanstack/react-query`·`@supabase/supabase-js`는 앱이 주는 peer이고, core의
typecheck·테스트를 위해 devDependency로도 둔다. 테스트는 DOM이 필요 없는 것만 여기서 돈다 —
jsdom이 필요한 훅 테스트는 그 훅을 쓰는 웹에 있다.

## 시작하기

**Node 버전은 [`.tool-versions`](.tool-versions)가 정한다.** asdf와 mise가 둘 다 읽는
형식이라 어느 쪽을 쓰든 레포에 들어오면 그 버전으로 바뀐다 — `asdf install` 또는
`mise install`로 깔면 된다. 버전 관리자를 안 쓴다면 그 숫자에 직접 맞춘다.

**pnpm이 필요하다.** npm이나 yarn으로 설치하면 `preinstall` 훅이 막는다.

```bash
corepack enable      # package.json의 packageManager 버전을 그대로 사용
pnpm install         # postinstall이 아니라 prepare 훅이 panda codegen까지 돌림

cp mapsy-frontend/.env.example mapsy-frontend/.env.local
# Supabase 값을 채운다 — supabase/README.md의 세팅 체크리스트 참고

pnpm dev
```

> **asdf라면 `corepack enable` 뒤에 `asdf reshim nodejs`를 한 번 더 돌린다.** corepack이 만든
> `pnpm`은 Node 설치 디렉토리에 생기고, 셰임을 다시 만들기 전까지 PATH에 잡히지 않는다.

`.env.local` 없이도 앱은 뜬다. 인증 게이트가 **미리보기 모드**로 취급해 로그인을 요구하지
않으므로, Supabase 프로젝트를 만들기 전에도 UI를 만들 수 있다.

## 명령

루트에서 실행한다.

| 명령 | 설명 |
|---|---|
| `pnpm dev` | 개발 서버 |
| `pnpm dev:native` | 네이티브 앱 개발 서버 (Metro) |
| `pnpm build` | 프로덕션 빌드 — 웹은 타입 체크 후 vite, 네이티브는 `expo export` |
| `pnpm typecheck` | 전체 패키지 타입 검사 |
| `pnpm lint` | oxlint — 네이티브는 의존성이 SDK 고정 버전인지도 본다(`expo install --check`) |
| `pnpm format` | oxfmt — 레포 전체 코드 포맷 (아래 참고) |
| `pnpm test` | 단위 테스트 — 세 패키지 모두 vitest |
| `pnpm test:db` | Docker에 Postgres를 띄워 마이그레이션·RLS 검사 |
| `pnpm check:workspace` | 패키지가 `pnpm -r`이 부르는 스크립트를 다 선언했는지 (아래 참고) |
| `pnpm check:react-types` | 패키지마다 설치된 `react`·`react-dom`과 그 `@types`의 major.minor가 같은지 |
| `pnpm codegen` | Panda CSS 재생성 |
| `pnpm setup:worktree` | 워크트리에 gitignore된 로컬 파일 채우기 — 아래 참고 |
| `pnpm cf:dev` | Cloudflare Workers 런타임으로 빌드 결과 확인 |
| `pnpm cf:deploy` | Cloudflare Workers 배포 |

## 포맷

`oxfmt`이 강제한다 — 세미콜론 없음, 싱글쿼트, 100자([`.oxfmtrc.json`](.oxfmtrc.json)).
`pnpm format`이 고치고 CI는 `format:check`로 막는다.

**패키지가 아니라 레포 루트에 건다.** 포맷 규칙은 패키지마다 다를 이유가 없고, `pnpm -r`은
루트 프로젝트를 돌지 않아 `scripts/only-pnpm.mjs`가 규칙 바깥에 있었다. lint·typecheck·
test·build는 반대다 — 설정이 패키지마다 달라야 해서 패키지에 남고, `pnpm -r`의 건너뛰기는
아래 `check:workspace`가 막는다.

버전을 `^` 없이 박은 건 `pnpm update`가 패치를 집어올 때 리포맷이 딸려오는 걸 막기 위해서다.
락파일이 커밋돼 있고 CI가 `--frozen-lockfile`이라, 의존성을 안 건드린 PR은 어차피 같은 oxfmt를
받는다.

**포맷하지 않는 것이 있다.** `dbConstraints.generated.ts`와 `database.types.ts`(둘 다
`packages/core`)는 도구가 다시 쓰는 파일이라, 포맷을 걸면 `pnpm test:db` 한 번에 되돌려지고
둘이 서로를 덮는 싸움이 된다.
마크다운·JSON·JSONC·HTML을 뺀 건 코드 스타일 얘기가 아니어서인데, 실제로 확인한 손해도
있다 — 표를 CJK 폭 계산 없이 정렬해 소스가 어긋나고, `package.json`의 키 순서를 바꾸고,
`wrangler.jsonc`에 후행 쉼표를 넣는다. 마지막 것은 배포 설정이다.

`.gitignore`에 있는 것(`styled-system/`, `dist/`)은 따로 안 적었다 — oxfmt가 이미 따르고,
"무엇이 생성물인가"의 출처는 `.gitignore` 하나여야 한다.

## CI

[`.github/workflows/ci.yml`](.github/workflows/ci.yml)이 PR과 main 푸시에서 위 명령을 그대로
돌린다. 잡은 둘이다 — `db`는 `pnpm test:db`(Docker만 필요해서 install을 건너뛴다), `web`은
설치 후 check:workspace·check:react-types·format·lint·typecheck·test·build, 마지막으로
`git diff --exit-code` — 검사가 추적 파일을 고쳐 쓰고 통과하면 그 초록은 커밋이 아니라 고쳐진
사본에 대한 것이라서다. `paths` 필터를 두지 않은 이유는 워크플로 주석에 있다.

**`check:react-types`가 따로 있는 이유.** 웹(react 19.2)과 네이티브(react 19.3, Expo가 고름)가
한 락파일을 쓴다. `pnpm dedupe`·`pnpm -r update` 한 번에 한쪽 `@types/react`가 다른 쪽 버전으로
끌려가면, 런타임에 없는 API가 typecheck를 통과하고 실행 중에 `undefined`가 된다. 다른 검사는
이걸 모른다. 런타임을 쓰면서 타입을 선언하지 않은 패키지도 막는다 — `packages/core`처럼 react를
peer로만 두는 패키지도 본다. 서드파티 `.d.ts`가 pnpm이 숨겨 끌어올린 `@types/react`를 집는 쪽은
패키지마다 tsconfig `paths`가 각자 것으로 묶는다.

`pnpm lint`·`typecheck`·`test`·`build`는 `pnpm -r`이라 **스크립트를 선언하지 않은 패키지를
exit 0으로 건너뛴다.** 워크스페이스 글롭(`mapsy-*`·`packages/*`) 덕에 패키지는 생기기만 하면
붙지만 검사는 같이 붙지 않는다 — 타입 오류·금지된 import·미포맷 코드를 넣은 프로브 패키지가 그 넷을 전부
통과하는 걸 확인했다. [`scripts/check-package-scripts.mjs`](scripts/check-package-scripts.mjs)가
그 상태를 막고, 워크플로에서 넷보다 먼저 돈다.

> **워크플로 파일만으로는 머지를 막지 못한다.** GitHub 저장소 설정에서 `db`·`web`을 required
> status check으로 등록해야 빨간 CI가 머지를 막는다. 안 하면 "돌리는 걸 기억하기"가 "빨간 걸
> 보면 안 머지하기를 기억하기"로 이름만 바뀐다.

## 워크트리

`git worktree add`는 **추적되는 파일만** 새 디렉토리에 푼다. gitignore된 것 —
`mapsy-frontend/.env.local`, `supabase/.env`, supabase CLI가 링크한 프로젝트를 기억하는
`supabase/.temp/` — 은 만들어진 워크트리에 남는다. 그래서 새 워크트리에서 `pnpm dev`를
띄우면 Supabase 설정이 통째로 비어 있다.

[`.githooks/post-checkout`](.githooks/post-checkout)이 이걸 자동으로 메운다.

```bash
git worktree add ../mapsy-feature -b feat/something
#   ✓ mapsy-frontend/.env.local
#   ✓ supabase/.env
#   ✓ supabase/.temp/project-ref
#   ...
```

원본은 **메인 워크트리**(`.git`이 있는 쪽)다. 이미 있는 파일은 건드리지 않으니 아무 때나 다시
돌려도 되고, 나중에 추가된 것만 채워진다. 덮어쓰려면 `pnpm setup:worktree --force`.

무엇을 복사할지는 나열하지 않고 **찾는다** — 저장소 안의 모든 `.env*` 중 git이 이미 추적하는
것(`.env.example`)을 뺀 나머지. `mapsy-server/.env`는 생기기만 하면 잡히고, 워크스페이스
글롭과 같은 이유로 파일을 고칠 일이 없다. env가 아닌 경로는
[`scripts/setup-worktree.sh`](scripts/setup-worktree.sh)의 `EXTRA_PATHS`에 적혀 있다.

의존성 설치는 훅에서 **하지 않는다.** `pnpm install`이 훅 안에서 돌면 `git worktree add`가
설명 없이 30초씩 멈춘다. node_modules가 없으면 그렇다고 알려주기만 하고, 직접 부른
`pnpm setup:worktree`는 없을 때만 설치한다.

> **훅은 `pnpm install`이 연결한다** — `git config core.hooksPath .githooks`를 `prepare`에서
> 돌린다. 클론 직후 아직 설치를 안 했다면 훅도 없다. 그리고 이 설정은 `.git/hooks/`를
> 대체하므로, 거기에 직접 넣은 훅이 있다면 `.githooks/`로 옮겨야 한다.

## 왜 pnpm만 허용하나

의존성 트리는 `pnpm-lock.yaml`이, 워크스페이스는 `pnpm-workspace.yaml`이 결정한다.
`npm install`은 둘 다 무시하고 node_modules를 평탄화하면서 별도의 `package-lock.json`을
쓴다. 결과는 다른 사람과 다르게 해석된 트리이고, 이 종류의 어긋남은 나중에 "내 컴퓨터에선
되는데"로 나타난다.

[`scripts/only-pnpm.mjs`](scripts/only-pnpm.mjs)가 `preinstall`에서 이를 막고, 같은 자리에서
`engines`에 적힌 Node·pnpm 최소 버전도 확인한다.

> **`.npmrc`의 `engine-strict`를 쓰지 않는 이유**: 그 설정은 *의존성*의 engines까지 강제해서,
> 실제보다 엄격한 범위를 선언한 패키지 하나가 설치 전체를 막는다. 우리 요구사항만 검사하는
> 편이 낫다.

**npm으로 설치를 시도하면 차단되더라도 `package-lock.json`이 남는다.** 일부러 gitignore하지
않았으니 `git status`에 보이면 지우면 된다.

## `pnpm-workspace.yaml`

**이 파일엔 주석을 두지 않는다.** catalog가 있으면 `pnpm update`가 파일을 통째로 다시 써서
주석을 전부 지우고(재현함), 주석이 사라지는 건 포맷 위반이 아니라 CI도 모른다. 그래서 설명은
여기에 두고, 파일은 pnpm이 쓰는 모양(따옴표는 `@`로 시작하는 키에만, 키 알파벳순) 그대로
둔다 — 그래야 update가 바꾸는 줄이 버전뿐이다.

- **`packages`** — 이름 목록이 아니라 글롭(`mapsy-*`·`packages/*`)이다. 패키지는 이 파일을
  고칠 것을 기억해서가 아니라 생기는 것만으로 붙는다.
- **`catalog`** — 여러 패키지가 함께 쓰는 것 중 **Expo SDK가 버전을 정하지 않는 것**의 버전을
  한 곳에 둔다. 패키지마다 적으면 언젠가 어긋난다. 지금은 oxlint, 그리고 `@mapsy/core`의 peer인
  `@tanstack/react-query`·`@supabase/supabase-js`다. 이 둘은 어긋나면 core가 자기 devDependency
  사본을, 앱이 자기 사본을 집어 `QueryClient` 타입이 서로 맞지 않고 런타임에는 컨텍스트가 둘이
  된다. 다만 catalog는 버전만 맞춘다 — pnpm은 같은 버전도 묶인 React마다 다른 디렉토리에 풀어서,
  core의 개발용 React가 앱의 것과 다르면 여전히 둘이 된다. 그래서 두 앱의 번들러가 core에서 온
  이 패키지들을 앱 쪽에서 다시 푼다(웹은 Vite `resolve.dedupe`, 네이티브는 `metro.config.js`). `typescript`·`@types/react`처럼 SDK가 고르는 것은 넣지 않는다 — 네이티브 쪽은
  `expo install`이 버전을 정하므로 catalog와 싸우게 된다.
- **`onlyBuiltDependencies`·`ignoredBuiltDependencies`** — pnpm 10은 postinstall 스크립트를
  기본으로 막고, 건너뛴 것마다 경고한다. esbuild·workerd는 둘 다 플랫폼별
  optionalDependency가 이미 깐 네이티브 바이너리로 JS 심을 바꾸는 데만 스크립트를 써서,
  어느 쪽도 꼭 필요하지 않다. 두 목록은 그 결정을 적어 두고 경고를 끄는 것뿐이다.

## 알려진 것

- **`scripts/`의 `.mjs` 셋은 포맷은 걸리지만 린트는 안 걸린다.** oxlint 설정과 의존성이
  패키지(`mapsy-frontend`·`mapsy-native`·`packages/core`)에 있고, oxlint가 `..`가 든 경로를
  거부해서(`PATH must not contain ".."`) 패키지 안에서 바깥을 가리킬 수도 없다. 포맷과 달리 린트
  규칙은 패키지마다 달라야 해서 설정을 루트로 올리는 것도 답이 아니다. 예전엔 루트에 oxlint를
  하나 더 두면 버전이 두 곳이 된다는 이유도 있었지만, 이제 버전은 `pnpm-workspace.yaml`의
  catalog 한 곳이라 그 이유는 없다. 남은 일은 루트가 `scripts/`만 도는 lint 명령과 설정을
  갖는 것이고, 아직 하지 않았다.

- **Node 하한은 22.22.2다.** 가장 높은 걸 요구하는 건 `jsdom@30`
  (`^22.22.2 || ^24.15.0 || >=26.0.0`)이고, `react-router@8.3`이 `>=22.22.0`으로 그다음이다.
  `engines.node`에 이 숫자가 있고 [`scripts/only-pnpm.mjs`](scripts/only-pnpm.mjs)가 설치할 때
  막는다. pnpm은 `WARN Unsupported engine`으로 경고만 하고 설치는 그대로 진행한다 —
  *의존성*의 engines에 대해서는 그 경고조차 없다.

  **그 숫자를 jsdom의 범위 그대로 옮겨 적지 말 것.** 가드는 `>=x.y.z` 형태만 읽고, 다른
  형식이면 이제 설치가 멈춘다(예전엔 조용히 통과했다). 그래서 jsdom이 빼는 구간(23.x,
  24.0–24.14, 25.x 전체)은 `engines.node`가 표현하지 못한다 — **Node 24를 쓸 거면 24.15
  이상.** 걸리는 건 테스트뿐이라 빌드와 배포에는 영향이 없다.

  `.tool-versions`의 `22.23.2`는 이 하한과 같은 숫자가 아니다. 하한은 "이 아래로는 안 된다"고,
  저건 "로컬에서 실제로 쓰는 버전"이다 — CI가 `node-version: 22`로 22 계열 최신을 깔기 때문에
  같은 계열의 최신을 적었다. 둘이 어긋나면 `pnpm install`이 위 가드에서 멈춘다.
