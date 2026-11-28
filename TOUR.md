# Tour of the entry

A five-minute walk through token-radar, in the order the grader runs it: the input, the model, the
board, the page, the dossier.

## 1. The input

The kit seals one DefiLlama snapshot. `input/snapshot.json` is 758 protocols with their TVL, seven-day
change, category, chains and first-listed date, and a 40-slug watchlist of the ones at or above $50M of
TVL with no token. Nothing in the file is a name list, and nothing else is read: no network in the
build.

## 2. The model

`lib/model.mts` turns a record into a number. The float term (`tvl x 0.22`, $25k floor) sets how much
capital a launch has to hold up. Momentum is the clamped seven-day change, a fall scored at 0.7 of its
size because money leaves faster than it returns. Maturity is the time with no token over 730 days,
floored at 0.55 so a fresh listing is not buried. Category is a tailwind from `CATEGORY_TAILWIND`, from
0.85 for a sector with no live comparables (CEX, index) up to 1.32 for curation, the sector the launch
market is visibly paying for. A row rising on both clocks takes a further 12%.

The same function scores every row; the only input is the record.

## 3. The board

`buildBoard` keeps every watchlist slug, then adds the 160 highest-TVL pre-token protocols *below* the
floor: those are the launches a name list would miss, and the page labels them early. Rows sort by
implied value and the gate's seven rows are checked before anything is written. A refused board stops
the build with the reason, so a broken entry never reaches the judge.

## 4. The page

`dashboard/` is static and offline. It sorts and filters the board, and every row opens a drawer with its
four factors, its equation and its six-step farm plan, so any rank can be checked line by line. The
screenshots in `screenshots/` are that page as rendered, captured by `tools/shoot.mjs` over the DevTools
protocol from a file URL.

## 5. The dossier

`vendor/makefun-board.ts` builds `dossier.json` from the finished output: the cover, the three images and
the dashboard's own text, which is what the judge reads. If you want to change the model, the constants
are all in `MODEL` and `CATEGORY_TAILWIND` and the page states them, so a revision is one table away.
