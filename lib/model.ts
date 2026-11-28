// token-radar-01, the model: one snapshot of the protocol universe in, one ranked board out.
//
// The radar is read the way a launch desk reads it. A row's implied value is the launch value an open
// market would pay for that protocol, and it is assembled from measured parts of the protocol's own
// record, never from a hand-written list of names:
//
//   float      tvl_usd x FLOAT_WEIGHT, floored at IMPLIED_FLOOR_USD. A launch drains against its TVL,
//              so TVL is the floor under value, but it is weighted down: depth alone, with no
//              momentum, no record and no tailwind, still launches cheap.
//   momentum   change_7d clamped between -GROWTH_FLOOR and GROWTH_CAP, and a fall scored at
//              FALL_DAMPING of its size: money leaves quickly and returns slowly, so a fall costs less
//              than the same rise earns.
//   record     time with no token, FLOOR..1 over MATURITY_DAYS, so a long run without a token is the
//              streak a launch is built on; an unlisted age is read as UNKNOWN_AGE_DAYS.
//   tailwind   the category's entry in CATEGORY_TAILWIND: sectors a launch market is paying for earn a
//              premium, sectors with no live comparables carry a haircut, an unknown sector is neutral.
//   rising     RISING_BOOST when the week and the day are both positive: the two clocks agreeing is
//              the strongest launch signal the snapshot can show.
//
// The constants live in MODEL, the formula is stated in the page, and each row carries its own
// factors, so a reviewer can re-derive any number instead of trusting one.

/** The snapshot's protocol entry. The sealed fields are required, the index extras are optional. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  change_1d?: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  audits?: number | null;
  oracle?: boolean | null;
  twitter?: boolean | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the page states them and a sandbox may swap them. */
export interface ModelConstants {
  float_weight: number;
  growth_floor: number;
  growth_cap: number;
  fall_damping: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  implied_floor_usd: number;
  rising_boost: number;
  rising_window_hours: number;
}

export const MODEL: ModelConstants = {
  float_weight: 0.22,
  growth_floor: -55,
  growth_cap: 90,
  fall_damping: 0.7,
  maturity_floor: 0.55,
  maturity_range: 0.45,
  maturity_days: 730,
  unknown_age_days: 180,
  implied_floor_usd: 25_000,
  rising_boost: 0.12,
  rising_window_hours: 24,
};

/** The model's version label: the page names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2-float-momentum';

/** How many pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 160;

/** How many live-token protocols the live view carries, by market cap. */
export const LIVE_ROWS = 24;

/**
 * The launch tailwind of a sector, outright: above 1 the launch market is paying for it, below 1 it is
 * not. Exchanges and index protocols sit lowest, a tokenless exchange or index has the fewest live
 * comparables. An unknown sector is neutral.
 */
export const CATEGORY_TAILWIND: Record<string, number> = {
  'risk curators': 1.32,
  'risk curator': 1.32,
  'perpetuals': 1.3,
  'perpetual dex': 1.3,
  'prediction market': 1.25,
  'rwa': 1.15,
  'liquid staking': 1.12,
  'restaking': 1.1,
  'yield': 1.08,
  'lending': 1.05,
  'basis trading': 1.02,
  'bridge': 1.02,
  'dexs': 1,
  'dex': 1,
  'derivatives': 1,
  'insurance': 0.95,
  'yield aggregator': 0.95,
  'cex': 0.88,
  'index': 0.85,
};

/** The tailwind of a sector, neutral (1) when it is absent or unknown. */
export function tailwindFor(category: string | null): number {
  if (category === null) return 1;
  return CATEGORY_TAILWIND[category.trim().toLowerCase()] ?? 1;
}

/** A farm step: the action, what it costs, how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  change_1d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    float_weight: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    category_tailwind: number;
    rising_boost: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The page's compact view of one row, with the plan already written out. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  change_1d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  category_tailwind: number;
  rising_boost: number;
  farm_steps: string[];
}

/** A protocol that already trades: its market cap is a fact, so it is kept out of the ranking. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the page renders: the board, the live set and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  categories: { name: string; tailwind: number; count: number }[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Whole days from `asOf` back to `listedAt`, clamped at zero; null when either date is missing or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const to = Date.parse(`${asOf}T00:00:00Z`);
  const from = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(to) || !Number.isFinite(from)) return null;
  return Math.max(0, Math.floor((to - from) / DAY_MS));
}

/** The factors and the implied value of one protocol under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): { implied: number; growthPct: number; growthMult: number; maturityMult: number; tailwind: number; rising: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const clipped = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthPct = clipped < 0 ? clipped * model.fall_damping : clipped;
  const growthMult = 1 + growthPct / 100;
  const ageForModel = age ?? model.unknown_age_days;
  const years = Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days;
  const maturityMult = model.maturity_floor + years * model.maturity_range;
  const tailwind = tailwindFor(protocol.category);
  const day = protocol.change_1d;
  const bothUp = rawGrowth > 0 && typeof day === 'number' && Number.isFinite(day) && day > 0;
  const rising = bothUp ? 1 + model.rising_boost : 1;
  const base = Math.max(protocol.tvl_usd * model.float_weight, model.implied_floor_usd);
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult * tailwind * rising));
  return { implied, growthPct, growthMult, maturityMult, tailwind, rising, age };
}

/** DefiLlama's version mark: a name that ends in a release number is a pool of another protocol. */
const VERSIONED = /\s(v\d+(\.\d+)?|\d+\.\d+)$/i;

/** Whether the protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether the board may rank the protocol: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The protocols by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** Four decimals, for the factors the board keeps. */
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A stable order on slugs, so equal values never fall back on array position. */
function slugOrder(a: { slug: string }, b: { slug: string }): number {
  if (a.slug < b.slug) return -1;
  return a.slug > b.slug ? 1 : 0;
}

/** A step as one string: its action, then its cost and time, inside the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let text = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (text.length > 600) text = `${text.slice(0, 596)}...`;
  if (text.length < 20) text = `${text} Hold the position and check the protocol's own page.`;
  return text;
}

/** The chain a plan acts on, or a neutral phrase when the record names none. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The capital one position needs, scaled by the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** The qualifying window: a young protocol has to be held longer to count in more snapshots. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The one qualifying action of a sector, in words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const category = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (category.includes('lend') || category.includes('cdp') || category.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (category.includes('dex') || category.includes('yield') || category.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (category.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (category.includes('staking') || category.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (category.includes('perpetual') || category.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (category.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (category.includes('curator') || category.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (category.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (category.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (category.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan, six steps of action, cost and time, derived only from its own record
 * (sector, chains, TVL, age), so the plan scales with the row and no name is special-cased.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = capital >= 150 ? 8 : 4;
  return [
    { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
    { text: actionFor(p, capital, chain), cost: `$${capital} of capital and about $${gas} of gas`, time: '15 minutes to set up' },
    { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
    { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' },
  ];
}

/** The live-token protocols, by market cap, for the live view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || slugOrder(a, b))
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row, cut down to what the page draws. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    change_1d: row.change_1d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    category_tailwind: row.model.category_tailwind,
    rising_boost: row.model.rising_boost,
    farm_steps: row.farm_steps,
  };
}

/**
 * The ranked board, strongest first. Every watchlist slug is kept even when the record is gone, then
 * the early radar adds the highest-TVL pre-token protocols below the floor, capped at EARLY_ROWS.
 */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const protocol = index.get(slug);
    if (protocol !== undefined) chosen.set(slug, protocol);
  }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || slugOrder(a, b))
    .slice(0, EARLY_ROWS);
  for (const protocol of early) chosen.set(protocol.slug, protocol);

  const scored = [...chosen.values()].map((protocol) => ({ protocol, ...impliedValue(protocol, snapshot.as_of, model) }));
  scored.sort((a, b) => b.implied - a.implied || slugOrder(a.protocol, b.protocol));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.protocol.slug,
    name: s.protocol.name,
    category: s.protocol.category,
    chains: s.protocol.chains,
    tvl_usd: s.protocol.tvl_usd,
    change_7d: s.protocol.change_7d,
    change_1d: typeof s.protocol.change_1d === 'number' ? s.protocol.change_1d : null,
    mcap_usd: s.protocol.mcap_usd,
    listed_at: s.protocol.listed_at,
    gecko_id: s.protocol.gecko_id,
    symbol: s.protocol.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      float_weight: model.float_weight,
      growth_pct: round4(s.growthPct),
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      category_tailwind: s.tailwind,
      rising_boost: s.rising,
      age_days: s.age,
    },
    farm_steps: farmSteps(s.protocol, s.age).map(stepText),
  }));
}

/** The tailwinds the board used, by sector, with how many rows carry each. */
export function categoryTable(board: BoardRow[]): { name: string; tailwind: number; count: number }[] {
  const counts = new Map<string, { name: string; tailwind: number; count: number }>();
  for (const row of board) {
    const name = row.category ?? 'Other';
    const entry = counts.get(name);
    if (entry === undefined) counts.set(name, { name, tailwind: row.model.category_tailwind, count: 1 });
    else entry.count += 1;
  }
  return [...counts.values()].sort((a, b) => b.tailwind - a.tailwind || b.count - a.count || (a.name < b.name ? -1 : 1));
}

/** The page's whole dataset, out of the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((row) => !snapshot.watchlist.includes(row.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    categories: categoryTable(board),
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** An optional number field, refused when present and not a finite number. */
function numberField(value: unknown, where: string): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new SnapshotError(`${where} is not a number`);
  return value;
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const doc = raw as Record<string, unknown>;
  if (typeof doc.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(doc.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof doc.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof doc.floor_usd !== 'number' || !Number.isSafeInteger(doc.floor_usd) || doc.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(doc.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(doc.watchlist) || doc.watchlist.some((slug) => typeof slug !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = doc.protocols.map((value, i) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = value as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((chain): chain is string => typeof chain === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: numberField(p.change_7d, `protocol ${i}'s change_7d`),
      change_1d: numberField(p.change_1d, `protocol ${i}'s change_1d`),
      mcap_usd: numberField(p.mcap_usd, `protocol ${i}'s mcap_usd`),
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
      audits: numberField(p.audits, `protocol ${i}'s audits`),
      oracle: typeof p.oracle === 'boolean' ? p.oracle : null,
      twitter: typeof p.twitter === 'boolean' ? p.twitter : null,
    };
  });
  return { as_of: doc.as_of, source: doc.source, floor_usd: doc.floor_usd, protocols, watchlist: doc.watchlist as string[] };
}

/** Why the gate would refuse the board, or null: coverage, ranks, order, one shared value, steps, caps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((row) => row.slug));
  const missing = snapshot.watchlist.filter((slug) => !slugs.has(slug));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((row) => row.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i += 1) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i += 1) {
    if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  }
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const row of board) {
    const value = row.implied_value_usd;
    if (!Number.isSafeInteger(value) || value <= 0 || value > 1e14) return `${row.slug} has implied value ${value}`;
    if (row.farm_steps.length < 3 || row.farm_steps.length > 12) return `${row.slug} has ${row.farm_steps.length} farm steps`;
    for (const step of row.farm_steps) if (step.length < 20 || step.length > 600) return `${row.slug} has a farm step of ${step.length} characters`;
  }
  return null;
}

/** The page's dataset as one script: no fetch, no network, nothing to fail at load. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
