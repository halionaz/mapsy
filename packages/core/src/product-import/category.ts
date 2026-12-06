import type { SubcategoryId } from '../config'

/**
 * 상품명과 쇼핑몰 분류에서 우리 소분류를 짐작한다.
 *
 * **한국어 상품명은 옷의 종류가 맨 뒤에 온다** — "니트 스커트"는 스커트, "후드 재킷"은 재킷,
 * "데님 셔츠"는 셔츠다. 그래서 글 안에서 가장 뒤에 끝나는 키워드가 이긴다. 앞쪽 단어는 대개
 * 소재나 디테일이다. "패딩 점퍼"처럼 수식어가 곧 종류인 것은 그 규칙이 뒷말까지 삼켜 같은
 * 자리에서 끝나게 하고, 같은 자리에서 끝나면 표에서 앞선 규칙이 이긴다.
 *
 * 글은 앞에서부터 보고, 키워드가 하나라도 걸린 첫 글이 결정한다. 상품명을 먼저, 쇼핑몰 분류는
 * 구체적인 단계부터 넘긴다. 상위 단계("티셔츠 & 스웨트셔츠 & 후리스")는 여러 종류를 나열하는
 * 묶음이라, 구체적인 단계가 모른다고 했는데 상위 단계로 넘어가면 오히려 틀린다.
 *
 * 확신할 때만 채운다. 틀린 카테고리는 사용자가 못 보고 넘어가 필터를 오염시키지만, 빈
 * 카테고리는 폼이 필수로 묻는다.
 *
 * 쇼핑몰별 분류 코드 표가 아니라 키워드인 것은 네 곳의 분류 체계를 따로 유지하지 않기 위해서다.
 * 틀리는 상품이 쌓이면 쇼핑몰별 코드 매핑(무신사 경로의 `category/001006` 등)으로 간다.
 */

/** `null`은 "이 글로는 모른다"로 결정한다. */
type Rule = readonly [pattern: RegExp, id: SubcategoryId | null]

const RULES: readonly Rule[] = [
  // "티셔츠 (긴팔 & 반팔)" — 둘 다 말하면 어느 쪽인지 모른다. 반팔·긴팔 규칙과 같은 자리에서
  // 끝나므로 앞에 둔다.
  [/(긴소매|긴팔).*(반소매|반팔)|(반소매|반팔).*(긴소매|긴팔)/g, null],

  [/민소매|슬리브리스|나시|탱크\s?탑/g, 'top.sleeveless'],
  [/후드|후디|맨투맨|스웨트\s?셔츠/g, 'top.sweatshirt'],
  [/니트|스웨터/g, 'top.knit'],
  // "티셔츠"와 "스웨트셔츠"는 셔츠가 아니다.
  [/(?:^|[^티트])셔츠|블라우스|남방/g, 'top.shirt'],
  [/긴소매|긴팔|롱\s?슬리브/g, 'top.tshirt_long'],
  // "5부"만으로는 바지(5부 팬츠)일 수 있다. 소매를 말할 때만.
  [/반소매|반팔|숏\s?슬리브|5부\s?(?:소매|티)|T\(5부\)/g, 'top.tshirt_short'],

  [/스커트|치마/g, 'bottom.skirt'],
  [/쇼츠|숏\s?팬츠|반바지|하프\s?팬츠|버뮤다/g, 'bottom.shorts'],
  [/트레이닝|조거|츄리닝|스웨트\s?팬츠/g, 'bottom.training'],
  [/청바지|데님/g, 'bottom.denim'],
  [/슬랙스/g, 'bottom.slacks'],
  [/면바지|치노|코튼\s?팬츠/g, 'bottom.cotton'],

  [/베스트|조끼/g, 'outer.vest'],
  [/(?:플|후)리스(?:\s?(?:재킷|자켓|집업|점퍼))?|뽀글이/g, 'outer.fleece'],
  [/블레이저(?:\s?(?:재킷|자켓))?/g, 'outer.blazer'],
  [/[가카]디건/g, 'outer.cardigan'],
  [/(?:패딩|푸퍼|덕다운|구스다운)(?:\s?(?:점퍼|재킷|자켓|코트))?/g, 'outer.padding'],
  [/코트/g, 'outer.coat'],
  [/재킷|자켓|점퍼|블루종|집업|아노락|바람막이|파카/g, 'outer.jacket'],

  [/점프\s?[수슈]트|오버올/g, 'onepiece.jumpsuit'],
  [/셋업|투피스/g, 'onepiece.setup'],
  [/원피스|드레스/g, 'onepiece.dress'],

  // "부츠컷"은 바지의 핏이다.
  [/부츠(?!컷)|워커/g, 'shoes.boots'],
  [/샌들|슬리퍼|쪼리|플립플랍/g, 'shoes.sandals'],
  [/구두|로퍼|옥스퍼드|더비\s?슈즈|하이힐|펌프스|메리제인/g, 'shoes.dress'],
  [/스니커즈|운동화|러닝화/g, 'shoes.sneakers'],

  [/백팩/g, 'bag.backpack'],
  [/크로스백|메신저백/g, 'bag.cross'],
  [/숄더백|호보백/g, 'bag.shoulder'],
  [/토트백|에코백/g, 'bag.tote'],
  [/클러치/g, 'bag.clutch'],

  [/모자|볼캡|스냅백|비니|버킷햇/g, 'accessory.hat'],
  [/머플러|목도리|스카프/g, 'accessory.scarf'],
  [/장갑/g, 'accessory.gloves'],
  [/벨트/g, 'accessory.belt'],
  [/주얼리|목걸이|네크리스|반지(?!갑)|귀걸이|이어링|팔찌/g, 'accessory.jewelry'],
  [/시계/g, 'accessory.watch'],
  [/안경|선글라스|아이웨어/g, 'accessory.eyewear'],
  [/양말|삭스/g, 'accessory.socks'],
]

/**
 * "(벨트 포함)", "[스트랩 포함]" — 딸려 오는 것이지 상품의 종류가 아니다. "포함"으로 끝나는 것만:
 * "(스커트 포함 셋업)"의 셋업은 종류다.
 */
const INCLUDED_PART = /[([][^()[\]]*포함\s*[)\]]/g

/** 앞의 글일수록 믿는다 — 상품명, 그다음 쇼핑몰 분류의 구체적인 단계부터. */
export function inferCategory(texts: readonly string[]): SubcategoryId | null {
  for (const raw of texts) {
    const text = raw.replace(INCLUDED_PART, '')
    let best: { end: number; id: SubcategoryId | null } | undefined
    for (const [pattern, id] of RULES) {
      for (const match of text.matchAll(pattern)) {
        const end = match.index + match[0].length
        if (!best || end > best.end) best = { end, id }
      }
    }
    if (best) return best.id
  }
  return null
}
