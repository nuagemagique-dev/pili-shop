/*
 * No lookbehind (`(?<!...)`, `(?<=...)`) in these patterns: Safari before 16.4 cannot parse it, and since the regex is a
 * literal the whole module fails to load there, taking the page down with it (YGFLIEGE-CORE-1, iOS 15). "Not after a
 * letter" is written `(?:^|[^\p{L}])` instead; the patterns are only ever `test`ed, so the extra character does not matter.
 *
 * The illustrated ingredient icons (public/images/ingredients, 64x64 SVGs drawn for the 2026 redesign): one per thing
 * that goes in a bowl, matched to a choice or product NAME by keyword in the four locales of the seeds, since the
 * catalogue is the dashboard's and ships no icon ids. The bowl composer tiles, the static menu and the product cards
 * without photography all draw from this one list, so an ingredient looks the same everywhere.
 *
 * Order matters, the first pattern wins: "boulettes de poisson" is a fish ball before "poisson" means anything,
 * "peau de tofu" before "tofu", "pleurote royal" before "pleurote", "chou chinois" before "chou".
 */

export const INGREDIENT_ICON_KEYS = [
  'fish-balls',
  'beef-balls',
  'fried-egg',
  'quail-eggs',
  'tofu-skin',
  'fried-tofu',
  'silken-tofu',
  'tofu',
  'sweet-potato-noodles',
  'rice-vermicelli',
  'udon',
  'instant-noodles',
  'enoki',
  'shiitake',
  'king-oyster',
  'oyster-mushroom',
  'wood-ear',
  'kombu',
  'bean-sprouts',
  'pak-choi',
  'chinese-cabbage',
  'cabbage',
  'cauliflower',
  'carrot',
  'spinach',
  'lettuce',
  'broccoli',
  'corn',
  'potato',
  'lotus-root',
  'shrimp',
  'fish-slices',
  'squid',
  'surimi',
  'pork-belly',
  'lamb',
  'sausage',
  'beef-slices',
  'chicken',
] as const

/** The dishes and drinks of the menu that have an illustration instead of a photo (public/images/illustrations). */
export const ILLUSTRATION_KEYS = [
  'dumplings',
  'baozi',
  'spring-rolls',
  'cucumber',
  'noodle-bowl',
  'iced-tea',
  'plum-juice',
  'soda-can',
  'water',
] as const

export type IngredientIconKey = (typeof INGREDIENT_ICON_KEYS)[number]
export type IllustrationKey = (typeof ILLUSTRATION_KEYS)[number]
export type FoodIconKey = IngredientIconKey | IllustrationKey

const ICON_KEYWORDS: readonly { key: FoodIconKey; pattern: RegExp }[] = [
  { key: 'fish-balls', pattern: /boulettes? de poisson|fish ?balls?|visbal|鱼丸|鱼豆腐|鱼圆/iu },
  {
    key: 'beef-balls',
    pattern:
      /boulettes? de (?:bœuf|boeuf|viande|porc|poulet|seiche)|(?:beef|meat|chicken|pork) ?balls?|\bballs\b|gehaktbal|vleesbal|balletjes|牛肉丸|肉丸|丸子|撒尿/iu,
  },
  {
    key: 'fried-egg',
    pattern: /œuf au plat|oeuf au plat|œuf frit|fried egg|spiegelei|煎蛋|荷包蛋/iu,
  },
  // "bœuf" and "boeuf" contain the egg: an egg starts a word.
  {
    key: 'quail-eggs',
    pattern: /caille|quail|kwartel|鹌鹑|(?:^|[^\p{L}])(?:œuf|oeuf)|eggs?\b|\bei\b|eieren|蛋/iu,
  },
  { key: 'tofu-skin', pattern: /peau de tofu|tofu ?skin|yuba|tofuvel|腐竹|豆皮|千张|油皮/iu },
  {
    key: 'fried-tofu',
    pattern: /tofu frit|fried tofu|gefrituurde tofu|gebakken tofu|油豆腐|炸豆腐|豆泡/iu,
  },
  // The menu's "tofu frais" is the soft one (嫩豆腐 in its Chinese name).
  {
    key: 'silken-tofu',
    pattern:
      /tofu soyeux|tofu frais|fresh tofu|verse tofu|silken|zijden ?tofu|嫩豆腐|内酯|日本豆腐/iu,
  },
  { key: 'tofu', pattern: /tofu|bean ?curd|豆腐|豆干/iu },
  // Rice before sweet potato: "vermicelles de riz" is rice, a bare "vermicelle" is the sweet potato one.
  {
    key: 'rice-vermicelli',
    pattern:
      /nouilles? de riz|vermicelles? de riz|rice ?(?:noodle|vermicelli)|rijstnoedel|rijstvermicelli|(?:^|[^玉])米粉|米线|河粉/iu,
  },
  {
    key: 'sweet-potato-noodles',
    pattern:
      /patate douce|sweet potato|zoete[- ]aardappel|红薯|vermicell|glass ?noodle|glasnoedel|粉条|粉丝|宽粉|川粉/iu,
  },
  { key: 'udon', pattern: /udon|乌冬/iu },
  { key: 'instant-noodles', pattern: /instantan|instant|方便面|泡面|拉面/iu },
  { key: 'enoki', pattern: /enoki|金针/iu },
  { key: 'shiitake', pattern: /shiitak|香菇|冬菇|花菇/iu },
  { key: 'king-oyster', pattern: /pleurote royal|king ?oyster|eryngii|kruidenzwam|杏鲍菇/iu },
  {
    key: 'oyster-mushroom',
    pattern: /pleurote|oyster ?mushroom|oesterzwam|平菇|蘑菇|口蘑|蟹味菇|海鲜菇/iu,
  },
  {
    key: 'wood-ear',
    pattern:
      /champignon noir|oreille de judas|wood ?ear|black fungus|judasoor|zwarte paddenstoel|木耳|银耳/iu,
  },
  { key: 'kombu', pattern: /kombu|algue|seaweed|kelp|zeewier|海带|昆布|裙带/iu },
  // The menu's bare "Soja (50 g)" is the sprouts (豆芽 in its Chinese name), not the sauce.
  {
    key: 'bean-sprouts',
    pattern: /pousses? de soja|germes? de soja|^soja\b(?!.*sauce)|bean ?sprouts?|taug|豆芽/iu,
  },
  {
    key: 'pak-choi',
    pattern: /pak ?cho|bok ?cho|paksoi|chou de shanghai|shanghai|油菜|小白菜|青菜|上海青/iu,
  },
  { key: 'cauliflower', pattern: /chou-fleur|chou fleur|cauliflower|bloemkool|花菜|菜花|花椰菜/iu },
  {
    key: 'chinese-cabbage',
    pattern: /chou chinois|napa|chinese ?cabbage|chinese kool|大白菜|娃娃菜|白菜/iu,
  },
  { key: 'cabbage', pattern: /\bchou\b|cabbage|\bkool\b|卷心菜|包菜|圆白菜|甘蓝/iu },
  { key: 'carrot', pattern: /carotte|carrot|(?:^|[^\p{L}])wortel|胡萝卜|红萝卜/iu },
  { key: 'spinach', pattern: /épinard|epinard|spinach|spinazie|菠菜/iu },
  { key: 'lettuce', pattern: /laitue|lettuce|\bsla\b|生菜|油麦菜|莴/iu },
  { key: 'broccoli', pattern: /brocoli|broccoli|西兰花|西蓝花/iu },
  { key: 'corn', pattern: /maïs|\bmais\b|\bcorn\b|玉米/iu },
  { key: 'potato', pattern: /pomme de terre|pommes de terre|potato|aardappel|土豆|马铃薯|薯片/iu },
  { key: 'lotus-root', pattern: /lotus|藕/iu },
  { key: 'shrimp', pattern: /crevette|shrimp|prawn|garnaal|garnalen|虾/iu },
  {
    key: 'fish-slices',
    pattern:
      /(?:tranches?|filets?) de poisson|fish (?:slices?|fillets?)|visplak|visfilet|鱼片|鱼柳/iu,
  },
  {
    key: 'squid',
    pattern: /calamar|calmar|seiche|squid|cuttlefish|inktvis|鱿鱼|鱿|墨鱼/iu,
  },
  { key: 'surimi', pattern: /surimi|crabe|crab|krab|蟹/iu },
  { key: 'pork-belly', pattern: /porc|pork|varken|buikspek|五花|猪|午餐肉|卤肉|luncheon|spam/iu },
  { key: 'lamb', pattern: /agneau|mouton|lamb|\blam\b|lamsvlees|羊/iu },
  { key: 'sausage', pattern: /saucisse|sausage|worst|香肠|腊肠|火腿|肠/iu },
  { key: 'beef-slices', pattern: /bœuf|boeuf|beef|rund|牛/iu },
  // Dishes and drinks (illustrations)
  { key: 'dumplings', pattern: /ravioli|dumpling|gyoza|jiaozi|wonton|饺|馄饨|抄手/iu },
  { key: 'baozi', pattern: /baozi|\bbao\b|brioche|包子/iu },
  { key: 'spring-rolls', pattern: /rouleau|spring ?roll|loempia|春卷/iu },
  { key: 'cucumber', pattern: /concombre|cucumber|komkommer|黄瓜/iu },
  { key: 'noodle-bowl', pattern: /nouille|noodle|noedel|\b面\b|面条|拌面|汤面/iu },
  {
    key: 'iced-tea',
    pattern: /thé glacé|the glace|iced ?tea|ijsthee|冰茶|柠檬茶|litchi|lychee|荔枝/iu,
  },
  { key: 'plum-juice', pattern: /prune|plum|pruim|酸梅|梅/iu },
  { key: 'soda-can', pattern: /coca|cola|soda|sprite|fanta|limonade|可乐|汽水|雪碧|芬达/iu },
  { key: 'water', pattern: /\beau\b|water|矿泉水|\b水\b/iu },
  // Last: "Raviolis au poulet" are dumplings and "Boulettes de poulet" balls before they are chicken.
  { key: 'chicken', pattern: /poulet|chicken|\bkip|鸡/iu },
]

const ILLUSTRATIONS = new Set<string>(ILLUSTRATION_KEYS)

/** Site-relative path of an icon: the ingredient set, or the dish and drink illustrations. */
export const foodIconSrc = (key: FoodIconKey): string =>
  `/images/${ILLUSTRATIONS.has(key) ? 'illustrations' : 'ingredients'}/${key}.svg`

/** The icon key a choice or product name maps to, if its name says what it is. */
export const foodIconKey = (name: string): FoodIconKey | undefined =>
  ICON_KEYWORDS.find(({ pattern }) => pattern.test(name))?.key

/** The drink illustrations: the composer shows its drinks as plain tiles (owner's choice, 2026-11-05: no drink images). */
export const DRINK_ICON_KEYS: ReadonlySet<FoodIconKey> = new Set<FoodIconKey>([
  'iced-tea',
  'plum-juice',
  'soda-can',
  'water',
])

/** The icon of a choice or product name, if its name says what it is. */
export const foodIconFor = (name: string): { key: FoodIconKey; src: string } | undefined => {
  const key = foodIconKey(name)
  return key === undefined ? undefined : { key, src: foodIconSrc(key) }
}

/*
 * The products that are still awaiting photography (data/productPhotos.ts) by slug (tsb-service/seeds/ygfliege_menu.sql):
 * their card and dialog show the illustration instead of the logo placeholder. A dashboard upload still wins (the
 * illustration is only the fallback of a missing S3 image), and any product not listed here falls back to its name.
 */
const ILLUSTRATION_BY_SLUG: Record<string, IllustrationKey> = {
  'raviolis-chinois': 'dumplings',
  'rouleaux-de-printemps': 'spring-rolls',
  'salade-concombre': 'cucumber',
  'baozi-porc': 'baozi',
  'nouilles-boeuf-braise': 'noodle-bowl',
  'nouilles-fruits-de-mer': 'noodle-bowl',
  'coca-cola': 'soda-can',
  'coca-cola-zero': 'soda-can',
  'the-glace-litchi': 'iced-tea',
  'jus-de-prune': 'plum-juice',
  'eau-minerale': 'water',
}

/** The illustration to show for a product without a photo: by slug, else by what its name says. */
export const productIllustration = (
  slug: string | null | undefined,
  name: string,
): { key: FoodIconKey; src: string } | undefined => {
  const bySlug =
    slug !== undefined && slug !== null && Object.hasOwn(ILLUSTRATION_BY_SLUG, slug)
      ? ILLUSTRATION_BY_SLUG[slug]
      : undefined
  if (bySlug !== undefined) return { key: bySlug, src: foodIconSrc(bySlug) }
  // A product is a dish: its illustration before one of its ingredients ("Gyoza de bœuf" is dumplings, not beef).
  const dish = ICON_KEYWORDS.find(
    ({ key, pattern }) => ILLUSTRATIONS.has(key) && pattern.test(name),
  )?.key
  if (dish !== undefined) return { key: dish, src: foodIconSrc(dish) }
  return foodIconFor(name)
}
