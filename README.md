# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/reiinova-lab/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/reiinova-lab/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Ranks pre-token protocols by the launch value a market would pay for them, from one sealed DefiLlama snapshot: float, momentum, maturity and a category tailwind, each row carrying its whole equation and a six-step farm plan.

Token Radar ranks the pre-token protocols worth farming next, on one sealed DefiLlama snapshot, and gives
each one a farm plan you can actually run. It is one Node 22 program, a static dashboard and a model
that reads the snapshot's own figures, never a hand-kept list of names.

## Run it

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.mts --input <kit>/input/snapshot.json
```

Inside the grader the sealed input is `/input/snapshot.json` and the output is `/output`, so no flag is
needed there. The program writes `board.json`, `data.js`, copies `dashboard/` and `screenshots/` and
writes `dossier.json` with the kit's `buildDossier`. It exits non-zero when the model writes a board the
gate would refuse, so a broken run never reaches the judge.

## The model (radar-2-float-momentum)

Implied value is what the open market would most likely pay for a launch here. It is built from four
measured parts of the protocol's own record:

| part | how it is read | why |
| --- | --- | --- |
| float | `tvl_usd x 0.22`, with a `$25,000` floor | a launch drains against its TVL, so TVL is the floor under value, weighted down: a deep pool with no momentum still launches cheap |
| momentum | `change_7d` clamped to `-55..+90`, a fall scored at `0.7` of its size | money leaves fast and returns slowly, so a fall costs less than a rise earns |
| maturity | time with no token, `0.55..1.0` over `730` days | a long run without a token is the streak a launch is built on; no age is read as 180 days |
| category | per-category tailwind, `0.85..1.32` | the sectors a launch market is paying for earn a premium; a sector with no live comparables (CEX, index) carries a haircut |

A row whose week is positive and whose day is also positive takes a further `+12%`: both clocks agreeing
is the strongest launch signal in the set. Nothing about a name, only its record, decides a row.

```
implied = max(1, round( max(tvl x 0.22, 25000) x (1 + growth/100) x maturity x tailwind x rising ))
```

Every constant is in `lib/model.ts` under `MODEL` and `CATEGORY_TAILWIND`, the dashboard states them and
prints each row's factors, so you can argue with a number instead of guessing at it.

## Coverage

- every watchlist slug is ranked, the floor is never a ceiling
- the early radar adds the 160 highest-TVL pre-token protocols *below* the $50M floor: the drop a
  name list would miss
- protocols that already trade are set aside in their own view with their market caps, never mixed in

## The dashboard

Static and offline: `index.html`, `app.css` and `app.js` read `data.js` written beside them, and no byte
is fetched. The board sorts by any column, filters by category and search, and each row opens a drawer
with its whole equation and its six-step farm plan, so a rank can be checked line by line. Screenshots
are the real page, captured by `tools/shoot.mjs` over the DevTools protocol against a file URL.

## Farm plan

Six steps per protocol: a fresh wallet, the category's qualifying action with the capital and gas it
costs, one weekly action, a hold window set by the protocol's age, a claim only from the protocol's own
page, and a written log. Capital and hold time follow TVL and age, so the plan scales with the row.

## Files

- `main.mts`: the program, reads the snapshot and writes the board, dashboard, screenshots and dossier
- `lib/model.ts`: parsing, the model, the plans, the board and its gate checks
- `vendor/makefun-board.mjs`: the kit's own dossier library, vendored byte for byte
- `dashboard/`, `screenshots/`: the page and its three captures
- `tools/shoot.mjs`: the offline renderer that captured them

MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
