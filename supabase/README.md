# supabase

mapsy의 데이터베이스 스키마와 스토리지 정책. **이 디렉토리가 스키마의 단일 진실 공급원**이고,
[`../docs/PRD.md`](../docs/PRD.md) §4는 설계 의도를 설명한다.

```
migrations/
├── 20260801000001_init_wardrobe.sql       items · item_images · 인덱스 · RLS
├── 20260801000002_wardrobe_storage.sql    wardrobe 버킷 · 스토리지 정책
├── 20260801000003_item_image_ordering.sql 사진 순서 변경 · 삭제 RPC (아래에서 대체됨)
├── 20260801000004_tighten_constraints.sql 순서 변경 가드 수정 · 배열/텍스트 제약
├── 20260801000005_private_helpers.sql     CHECK 헬퍼 비노출 · 함수 권한
├── 20260801000006_revoke_anon_execute.sql RPC에서 anon EXECUTE 회수
├── 20260801000007_price_ceiling.sql       가격 상한 · 트리거 함수 권한
├── 20260801000008_private_helper_grants.sql private 헬퍼 EXECUTE 정리
├── 20260815000001_item_wears.sql          착용 기록 · 미래 날짜 트리거 · set_item_wears RPC
├── 20260816000001_set_item_images.sql     사진 목록 재작성 RPC · 003의 두 함수 제거
├── 20260816000002_set_item_images_null_guard.sql  NULL 목록이 전부 지우던 것 수정
├── 20261212000001_item_source_url.sql     링크로 등록한 옷의 상품 주소(source_url)
└── 20261212000002_import_product_quota.sql import-product 하루 호출 상한 · take_import_product_call RPC
tests/
├── run.sh                                 컨테이너에 마이그레이션 적용 + 회귀 검사
└── 03_wardrobe.sql                        단언 본체
```

## 착용 기록에서 알아둘 것

- **`worn_on`은 클라이언트가 보내는 로컬 달력 날짜**다. 컬럼에 기본값을 두지 않은 것이 그 규칙을
  강제하는 방법 — 서버 `now()`는 UTC라 한국 오전 아홉 시까지가 전날로 기록된다.
- **미래 날짜는 트리거 `item_wears_reject_future`가 막고, 허용 오차는 정확히 하루다.** 그 하루는
  느슨함이 아니라 시차다. CHECK로 못 쓰는 이유는 `current_date`가 IMMUTABLE이 아니어서다.
- **하루치를 쓸 때는 `set_item_wears(worn_on, item_ids)`를 쓴다.** 클라이언트에서 DELETE 후
  INSERT를 하면 각각 별개 트랜잭션이라, 삭제만 성공하면 그날 기록이 통째로 날아간다.
- 새 테이블·제약을 추가했으면 `pnpm test:db`를 돌려 `dbConstraints.generated.ts`를 갱신하고,
  `packages/core/src/lib/errorMessage.ts`의 메시지 맵을 맞춰야 한다. 둘은 단위 테스트가 양방향으로 검사하고,
  CI가 PR마다 같은 검사를 돌린다.

---

## 프로젝트 세팅 체크리스트

마이그레이션으로 안 되는 일이 절반이다. 순서대로 밟으면 된다.

### 1. 프로젝트 생성

[supabase.com/dashboard](https://supabase.com/dashboard) → New project.

- **Region**: 한국에서 쓸 거면 `Northeast Asia (Seoul)` 또는 `(Tokyo)`. 사진 업로드
  왕복이 많아서 리전이 체감된다.
- **Database password**: 어딘가 저장해둘 것. 나중에 조회할 수 없다.
- 무료 플랜 기준 DB 500MB / 스토리지 1GB. PRD 추산으로 500벌이 약 175MB라 여유가 있다.

### 2. 환경변수

Project Settings → **API Keys**에서 두 값을 복사한다.

```bash
cp mapsy-frontend/.env.example mapsy-frontend/.env.local
# VITE_SUPABASE_URL              ← Project URL
# VITE_SUPABASE_PUBLISHABLE_KEY  ← Publishable key (sb_publishable_...)
```

**키 종류를 헷갈리지 말 것.**

| 키 | 접두사 | 용도 |
|---|---|---|
| Publishable | `sb_publishable_` | 브라우저에 넣는 것. 이걸 쓴다 |
| Secret | `sb_secret_` | 서버 전용. **RLS를 통째로 우회한다** |
| ~~anon~~ (레거시 JWT) | `eyJ...` | 아직 동작하지만 2026년 말 deprecated |
| ~~service_role~~ (레거시 JWT) | `eyJ...` | 위와 같음, 그리고 위험 |

Publishable key는 브라우저에 그대로 나가도 되는 값이다 — 로그아웃 상태면 Postgres의
`anon` 역할, 로그인하면 `authenticated` 역할을 부여하고, 실제 보호는 그 위의 RLS가 한다.
레거시 `anon` 키와 동작이 동일해서 정책이나 마이그레이션은 손댈 게 없다.

**`sb_secret_`로 시작하는 키는 절대 `.env.local`에 넣지 않는다.** `VITE_` 접두사가 붙은
값은 전부 클라이언트 번들에 컴파일되어 들어간다.

기존 프로젝트에 레거시 키가 이미 있다면 publishable/secret 키를 만들어도 **둘 다 동시에
동작**하므로 점진적으로 옮기면 된다.

### 3. 마이그레이션 적용

CLI가 필요하다 (`brew install supabase/tap/supabase` 또는 `npx supabase`).

```bash
supabase login
supabase link --project-ref <your-project-ref>   # URL의 서브도메인이 project-ref
supabase db push
```

모든 마이그레이션이 **재실행 가능**하다. 정책과 제약은 `drop ... if exists`, 테이블·인덱스는
`if not exists`, 버킷은 `on conflict do update`로 처리해서 중간에 실패해도 다시 돌리면 된다.
`pnpm test:db`가 마지막에 전체를 한 번 더 적용해 이 성질을 검사한다.

적용 후 Storage 탭에 `wardrobe` 버킷이 **Private**으로 보이면 성공이다.

### 4. Google 로그인

두 군데를 오가야 한다.

**Google Cloud Console** ([console.cloud.google.com](https://console.cloud.google.com))
1. 프로젝트 생성 → APIs & Services → OAuth consent screen 설정 (External, 본인 이메일만
   테스트 사용자로 추가하면 심사 없이 쓸 수 있다)
2. Credentials → Create OAuth client ID → Web application
3. **Authorized redirect URIs**에 아래를 추가:
   ```
   https://<project-ref>.supabase.co/auth/v1/callback
   ```
4. Client ID와 Client Secret 복사

**Supabase 대시보드**
5. Authentication → Providers → Google → 활성화 후 위 두 값 입력
6. Authentication → URL Configuration
   - **Site URL**: 배포 주소 (아직 없으면 `http://localhost:5173`)
   - **Redirect URLs**: `http://localhost:5173` 추가. 배포 후 실제 도메인도 추가할 것.

이게 빠지면 로그인 버튼을 눌러도 구글에서 `redirect_uri_mismatch`로 되돌아온다.

### 4-1. Apple 로그인 (iOS 앱)

iOS 앱만 쓴다 — Google 같은 제3자 로그인만 있는 앱은 이메일을 숨길 수 있는 로그인을 함께 내야 한다
(App Review 4.8). 앱이 시스템 시트에서 받은 ID 토큰을 `signInWithIdToken`으로 넘기는 네이티브
방식이라, 웹 OAuth용 Services ID·비밀 키는 필요 없다.

1. **Apple Developer** — 유료 계정이 있어야 한다. 번들 ID `com.halion.mapsy`의 App ID에 Sign in with
   Apple 기능이 켜져 있어야 하는데, EAS 빌드가 `app.json`의 엔타이틀먼트를 보고 맞춰 준다.
2. **Supabase 대시보드** → Authentication → Sign In / Providers → Apple → 활성화, **Client IDs**에
   `com.halion.mapsy`. 토큰의 `aud`가 번들 ID라 이것이 없으면 교환이 거절된다.

같은 이메일의 Google 계정이 이미 있으면 Supabase가 한 계정으로 잇는다. "이메일 가리기"를 고르면
Apple의 중계 주소라 새 계정이 된다.

로그인에는 비밀 키가 필요 없지만, 계정을 지울 때는 이 앱과 Apple ID의 연결을 끊어야 한다(App Review
5.1.1(v)). iOS 앱이 삭제 직전에 Apple 시트로 인증 코드를 받아 `delete-account`에 보내고, 함수가 그 코드를
토큰으로 바꿔 철회한다(`functions/delete-account/appleRevoke.ts`). 그러려면 Sign in with Apple 키가
함수 시크릿으로 있어야 한다.

1. **Apple Developer** → Keys → + → Sign in with Apple → Configure에서 Primary App ID `com.halion.mapsy`.
   받은 `.p8`은 다시 받을 수 없다.
2. 시크릿을 넣는다. 키 파일은 줄바꿈째로 넣는다.

```bash
supabase secrets set --project-ref <your-project-ref> \
  APPLE_TEAM_ID=3A7CC3FPCQ APPLE_CLIENT_ID=com.halion.mapsy APPLE_KEY_ID=<키 ID> \
  APPLE_PRIVATE_KEY="$(cat AuthKey_<키 ID>.p8)"
```

끊기는 시도일 뿐 삭제를 막지 않는다. 시크릿이 없거나, 기기의 Apple ID가 계정의 것과 다르거나, Apple이
거절하거나 5초 안에 답하지 않으면 연결을 남긴 채 지우고 함수 로그에 `Apple 연결을 끊지 못한 채 지움`을 남긴다. 그래서 첫 배포 뒤
Apple로 가입한 계정을 iOS에서 한 번 지워 보고, 그 줄이 없는지와 iOS 설정 → Apple ID → Apple로 로그인
목록에서 mapsy가 사라졌는지 본다. 웹·Android는 Apple 시트가 없어 코드 없이 보내고, 연결을 끊지 않고
지운다.

### 5. Edge Function 배포

계정 삭제(`functions/delete-account`)가 Edge Function이다. 사진을 지우는 Storage API와 계정을 지우는
Admin API가 둘 다 비밀 키를 요구해서 앱에서는 할 수 없다.

```bash
supabase functions deploy delete-account --project-ref <your-project-ref> --no-verify-jwt
```

**`--no-verify-jwt`를 빼면 안 된다.** 게이트웨이의 JWT 검사는 예전 대칭 키를 전제하는데, 이 프로젝트의
세션은 비대칭 서명 키로 서명된다. 함수가 요청의 세션을 Auth 서버에 직접 물어 확인한다. 비밀 키는
함수 런타임이 `SUPABASE_SECRET_KEYS`로 넣어 주므로 따로 등록할 것이 없다.

검사는 `pnpm test:functions`(Deno — 타입 검사와 테스트)다.

링크로 옷 등록(`functions/import-product`)도 Edge Function이다. 앱이 웹뷰에서 모은 상품 페이지를 LLM에
보여 판단을 받는다. 한 사람이 하루(서울 기준) 30번까지 부른다 — 셈은 `take_import_product_call`
(service_role만 실행)이 하고, 넘으면 429를 돌려 앱이 규칙으로만 채운다. 그래서 **마이그레이션
(`db push`)이 함수보다 먼저다** — RPC가 없으면 함수는 모든 호출에 502를 낸다. 같은 이유로 `source_url`을
쓰는 앱도 `db push` 뒤에 내보낸다.

```bash
supabase db push
supabase secrets set --project-ref <your-project-ref> GEMINI_API_KEY=… # 경로의 회사 것만
supabase functions deploy import-product --project-ref <your-project-ref> --no-verify-jwt
```

기본 경로는 `google/gemini-3.1-flash-lite/minimal`이다. Gemini 무료 등급은 분당·하루 호출 수가 작고
입력을 학습에 쓸 수 있으니, 운영 키는 결제를 연결한 프로젝트의 것이어야 한다.

사진은 함수가 직접 받고, 받기 전에 이름을 `Deno.resolveDns`로 풀어 공개 주소인지 본다. 배포한 런타임에서
이것이 되지 않으면 사진을 하나도 받지 못하고 판단이 글만으로 나간다. 회사 SDK는 경로의 회사 것만
동적으로 불러온다. 그래서 첫 배포 뒤 함수 로그의 한 줄(`task: "import-product"`)에서 다음을 본다.

- 그 줄이 찍히는지 — 대신 `import-product` 오류가 찍히면 내용을 본다. 모듈을 불러오지 못했다는
  오류면 SDK, 상태 코드(401·429·503)면 키·한도, timeout·abort면 마감이다
- `images`가 0이 아닌지, `costUsd`가 0보다 큰지
- 배포 출력의 번들 크기

모델·프롬프트는 배포 없이 시크릿으로 바꾼다: `IMPORT_PRODUCT_ROUTE`(`회사/모델/effort`),
`IMPORT_PRODUCT_PROMPT`(`v1`, `v2` — 기본 `v2`는 계절과 자체제작 브랜드를 더 묻는다). 무엇으로 바꿀지는 평가로 정한다:

```bash
pnpm eval:import -- --route rules --route google/gemini-3.1-flash-lite/minimal --rpm 12
```

평가 세트는 `functions/import-product/eval/cases/`(실제 페이지 + 사람이 붙인 정답)이고, 결과는
`eval/results/`에 쌓인다(커밋하지 않음). 키는 셸 환경 변수나 `eval/.env`(커밋되지 않음)로 넘긴다.

### 6. 타입 생성

```bash
pnpm types:gen
```

`packages/core/src/supabase/database.types.ts`에 실제 스키마의 행·삽입 타입이 생성된다. 이
파일은 생성물이니 직접 고치지 않는다. `packages/core/src/item/types.ts`는 그대로 남는다 — 그쪽은
앱이 쓰는 도메인 타입(camelCase, 좁혀진 유니온)이고, 둘 사이의 변환은
`packages/core/src/item/mapRow.ts`가 맡는다. 웹과 네이티브가 이 둘을 `@mapsy/core`로 함께 쓴다.

스키마를 바꿀 때마다 다시 돌려야 컬럼 이름과 nullability가 컴파일 타임에 검증된다.

### 7. 확인

`pnpm dev`로 띄워서 로그인 → 옷 등록 → 그리드에 보이는지 → 상세 → 편집 → 삭제까지
한 번 밟아본다. **이 경로는 자동 테스트가 없다** (아래 참고).

---

## 검증

```bash
pnpm test:db
```

Docker에 Postgres를 띄우고 `auth`/`storage` 스텁을 세운 뒤 **실제 마이그레이션을 적용해**
제약·RLS·스토리지 정책·순서 변경 RPC·함수 권한을 검사한다. 52개 단언이 있고 하나라도 어긋나면
0이 아닌 코드로 끝난다. 마지막에 마이그레이션을 한 번 더 적용해 멱등성도 확인한다.

`supabase start`가 있으면 그쪽이 더 충실하지만, 이 스크립트는 Docker만 있으면 돌아가서
마이그레이션을 건드릴 때마다 부담 없이 실행할 수 있다.

실행하면 `packages/core/src/config/dbConstraints.generated.ts`도 갱신된다.
`@mapsy/core`의 `errorMessage`가 모든 제약 이름을 한국어 문구로 매핑하는데, 그 완전성을 주석이
아니라 유닛 테스트가 검사하게 하려는 것이다 — 제약을 추가하고 매핑을 잊으면 `pnpm test`가
잡는다. 파일이 바뀌면 run.sh가 알려준다.

**커버하지 않는 것**

- 실제 Auth 흐름, 실제 Storage 업로드, 프론트엔드 네트워크 경로 — 위 6단계에서 손으로 확인.
- **배포된 프로젝트 자체.** 스위트는 `supabase/migrations/`로 세운 일회용 컨테이너를 검사할
  뿐이다. 대시보드 SQL 에디터로 만든 객체나 `public`에 설치한 확장은 Supabase의 기본 권한
  때문에 `anon=X`를 달고 태어나는데 스위트는 그것을 보지 못한다. 실제로 `anon` 권한 드리프트를
  처음 잡아낸 것도 스위트가 아니라 `supabase db dump`였다.

  주기적으로 확인할 것:

  ```bash
  supabase db dump --schema public -f - | grep 'TO "anon"'
  ```

  마이그레이션은 스위트가 지키고, 배포된 DB는 이 덤프가 지킨다.

---

## 설계상 알아둘 것

### 사진 쓰기는 `set_item_images` 하나로만

`sort_order`는 `between 0 and 4` CHECK로 아이템당 최대 5장을 강제하고,
`(item_id, sort_order)` UNIQUE는 `deferrable initially deferred`다.

**클라이언트에서 `update`를 두 번 부르는 방식은 동작하지 않는다.** PostgREST는 요청 하나당
트랜잭션 하나라 첫 `update`가 단독으로 커밋되면서 UNIQUE를 위반한다. 지연 제약은 *자기*
트랜잭션이 커밋될 때 검사되기 때문이다. 그리고 `99` 같은 임시값을 경유하는 흔한 회피법은
CHECK가 지연될 수 없어서 막힌다.

편집 한 번에는 삭제·추가·순서 변경이 섞여 들어오고, 이것을 여러 요청으로 나누면 **순서까지
강제된다** — CHECK가 즉시라 5장짜리 아이템에는 지우기 전에 넣을 자리가 없다. 그리고 그렇게
나눈 순간, 요청 사이에서 끊기면 사용자가 지운 사진만 사라지고 새 사진은 올라가지 않는다.

그래서 함수 하나가 **최종 목록을 통째로** 받는다. `security invoker`라 RLS가 그대로 적용된다.

```sql
select * from set_item_images(<item_id>, '[
  {"id": "<기존 사진 id>"},
  {"id": "<새 사진 id>", "path": "...", "thumb_path": "...", "width": 1280, "height": 960}
]'::jsonb);
```

배열은 **최종 순서**다. `path` 키가 있으면 새로 삽입하고, 없으면 기존 사진을 그 자리로
옮긴다. **목록에 없는 사진은 삭제된다** — 델타가 아니라 결과를 보내는 `set_item_wears`와
같은 모양이다. 위치가 곧 `sort_order`라 대표(0번) 승격도 저절로 따라오고, 반영된 목록을
`sort_order` 순으로 돌려주므로 호출자는 자기 예상값이 아니라 서버가 쓴 행을 캐시에 넣는다.

거부하는 것: 배열이 아닌 인자, 사진이 0장이 되는 목록(그리드에 빈 카드가 남는다), 중복 id,
`id` 없는 원소, 다른 아이템의 사진, 없는 아이템. 여섯 장은 함수가 세지 않고 `sort_order`
CHECK가 막는다 — 개수 상한을 두 곳에 적지 않기 위해서다.

> **NULL은 배열 검사에서 명시적으로 막는다.** 처음 판은 `jsonb_typeof(p_images) <> 'array'`
> 하나였고, `jsonb_typeof(NULL)`이 NULL이라 그냥 열렸다. 뒤따르는 개수·중복 검사도 NULL
> 앞에서 나란히 참을 잃어서(`if <NULL>`은 거짓), 결국 사진을 전부 지우고 성공으로 보고했다.
> PostgREST는 `{"p_images": null}`을 SQL NULL로 넘기므로 REST 경로로도 닿았다.

`user_id`는 인자로 받지 않고 아이템 행에서 읽는다. 복합 외래키가 `(item_id, user_id)` 쌍을
요구하므로 둘은 따로 놀 수 없고, RLS가 남의 아이템을 숨기므로 못 찾은 것이 곧 권한 없음이다.

스토리지는 트랜잭션 밖이라 함수가 건드리지 않는다. 업로드는 호출 전에, 삭제된 객체 정리는
커밋된 뒤에 — 순서가 반대면 행은 있는데 파일이 없는 상태가 남는다.

> **003·005의 `reorder_item_images`와 `delete_item_image`는 지웠다**(20260816000001).
> 둘 다 이 함수의 특수한 경우다. 중복이라서가 아니라 갈라지기 때문이다 — 셋이 같은 규칙을
> 각자 구현하고 있어서 상한을 여섯 장으로 올리는 날 세 곳을 같이 고쳐야 한다. 본문은 003과
> 005에 그대로 남아 있으니 되돌리는 것은 복사 한 번이다.

### 팔레트에 색을 추가하는 것은 스키마 변경이다

`items_colors_valid` CHECK가 16색을 열거한다. 의도된 마찰이다 — 색상 필터가 성립하려면 값이
정규화돼 있어야 하고(PRD §5.3), 이 제약이 그 사실을 명시적으로 만든다. `@mapsy/core`의
`COLOR_IDS`와 짝을 맞춰야 한다.

반면 **카테고리는 그룹 접두사만 검증한다.** 소분류 추가는 흔한 제품 변경이라 마이그레이션을
요구하지 않되, 존재하지 않는 그룹의 `category_id`는 모든 필터에서 조용히 빠지는 쓰레기 값이라
막는다.

### CHECK 헬퍼는 private 스키마에 있다

`has_unique_elements` 같은 헬퍼를 `public`에 두면 PostgREST가 그대로 RPC 엔드포인트로
노출한다. 그래서 `private` 스키마에 둔다 — PostgREST가 introspect하지 않으므로 REST로는
도달할 수 없다.

권한은 `public`의 RPC와 같은 규칙을 쓴다: PUBLIC에서 회수하고 `authenticated`·`service_role`
에게 명시적으로 EXECUTE를 준다. 두 가지를 헷갈리지 말 것 —

- **CHECK 평가에 필요한 것은 함수 EXECUTE뿐이다.** 제약식은 정의 시점에 함수 OID로 해석돼
  저장되므로 평가 때 네임스페이스를 다시 보지 않는다. `authenticated`에게서 스키마 USAGE를
  회수해도 CHECK는 정상 동작한다(확인함).
- 반대로 **EXECUTE를 회수하면 INSERT가 permission denied로 깨진다.** 단, 회수만 하고 삽입
  역할에 다시 부여하지 않았을 때다. 명시적으로 부여하면 문제없다.

스키마 경계가 노출을 막고, EXECUTE가 권한을 정한다.

RPC(`set_item_images`, `set_item_wears`)는 노출돼야 하는 것이 맞지만 `authenticated`
전용이어야 한다. 여기에 함정이 두 겹 있다.

1. Postgres가 기본으로 **PUBLIC**에 EXECUTE를 준다.
2. Supabase가 프로젝트마다
   `alter default privileges in schema public grant all on functions to postgres, anon,
   authenticated, service_role`을 돌려놔서, `public`에 만든 함수는 **명시적 `anon=X`** 를
   달고 태어난다.

`revoke ... from public`은 1번만 지운다. 2번은 `from anon`을 함께 적어야 회수된다 —
실제 프로젝트의 `supabase db dump`로 확인했다. 테스트 하네스(`00_bootstrap.sql`)도 같은
`alter default privileges`를 실행하므로, 이 차이가 로컬에서 드러난다.

**`create or replace`는 ACL을 보존하지만 `drop` 후 `create`는 보존하지 않는다.** 시그니처를
바꾸는 변경은 함수를 다시 만들게 되고, 그러면 `anon=X`를 다시 물고 태어난다. 스위트가
"public의 어떤 함수도 anon이 실행할 수 없음"을 이름 목록이 아니라 조건으로 검사하므로
그때 잡힌다 — 함수를 추가하거나 시그니처를 바꿀 때 이 단언이 빨간불이면 `revoke`를
빠뜨린 것이다.

### 클라이언트가 미러링하는 제약은 이름이 있어야 한다

`ItemForm`의 `LIMITS`가 DB 제약을 미러링해서, 사진을 다 올린 뒤에야 실패하는 일을 막는다.
**미러링 대상은 반드시 이름 있는 CHECK여야 한다** — 한 번은 `price`만 암묵적인 `int4`
상한을 미러링했고, 대응하는 CHECK가 없으니 단언할 것도 없어서 값이 실제 상한의 4.7배로
어긋난 채 남아 있었다. `items_price_max`를 만든 이유가 그것이다.

### item_images는 복합 외래키를 쓴다

`(item_id, user_id) → items(id, user_id)`이므로 남의 아이템에 사진을 붙이는 것이
구조적으로 불가능하다. RLS 정책이 나중에 잘못 완화되더라도 유지된다.

### 버킷에 크기·타입 제한이 걸려 있다

5MB / `image/webp`, `image/jpeg`. 클라이언트가 항상 장변 1280으로 재인코딩해서 올리므로
이 범위를 벗어나는 건 버그거나 악용이다. 무료 1GB 한도를 지키는 장치이기도 하다 — RLS는
자기 폴더에 올리는 것을 막지 않으니, 한도가 없으면 세션 하나로 버킷을 채울 수 있다.

---

## 아직 안 된 것

- **업로드 실패로 남은 고아 사진 정리.** 계정 삭제는 그 사람 폴더를 통째로 지우지만, 계정이 살아
  있는 동안 행 삽입이 실패한 업로드가 남긴 사진은 그대로다(MAPSY-17).
- **서버 사이드 필터링.** PRD §8.4 기준 1,000벌부터. GIN 인덱스는 이미 있어서 쿼리만
  바꾸면 된다.
- **스토리지 용량 알림 기준.**
