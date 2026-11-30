# Apex-Ultra V8 V56 — BTC scalp race bot (btc-race-4h-20261129-1500)

A 5-layer scalp bot trading Coinbase Wrapped BTC (CBBTC) against USDC on 1-minute bars in the make.fun BTC race 4h. Long-only, $1,000 paper start, deterministic (no clock, no env, no randomness).

## Layers

- **L1 Anti-Chop** — block entries when the 30-minute range is under 56 bps or Kaufman efficiency ratio (30) is under 0.33.
- **L2 Trend + Pure-LP** — enter only when EMA(17) > EMA(42), ROC(35) ≥ 49 bps, pure liquidity (close depth / sqrt(price)) rising ≥ +9 bps over 22 bars, and anti-chase ROC(10) < 77 bps.
- **L3 Scale-in** — $300 chunks per bar (max 3 stages), buy max slippage 12 bps.
- **L4 Stops** — initial stop 76 bps; after +30 bps profit a 114 bps trailing stop from the peak; staged exit over 2 bars (half, then the rest); sell max slippage 100 bps.
- **L5 Quota Engine** — from scored bar 200, while filled trades are under 20: flat → micro-probe ($202.50 buy, sell next bar) with a 12-bar cooldown; a winning hold (gain ≥ $300) → trim $208 then re-buy $205; a stale small/losing hold (entered before bar 220 and held ≥ 60 bars) → staged exit. Rejected probe/trim orders retry on the next bar. A rejected probe buy never triggers a sell of a later L2 entry (probe flag cleared on rejection).

## Files

- `main.ts` — the bot (Node 22, erasable TypeScript, stdlib only)
- `vendor/makefun-bars.ts` — the kit's bars-replay SDK shim, copied byte-for-byte
- `LICENSE` — MIT

## Run

Grade locally with the kit's `makefun grade-local --kit <kit> --bot . --driver process`. The bot speaks agent-fun/bars-replay/v1 over NDJSON stdin/stdout via `runBars`.
