// Apex-Ultra V8 V56 — BTC scalp race bot (btc-race-4h-20261129-1500). 5-layer: L1 anti-chop (range/ER), L2 trend + pure-liquidity, L3 scale-in tranches, L4 stop/trailing + staged exit, L5 quota engine (probe / trim-rebuy / stale-hold exit). Long-only CBBTC on 1m bars, fills at next bar open, deterministic: no clock, no env, no Math.random.
import { runBars } from './vendor/makefun-bars.ts';
const SYM = 'CBBTC'; const MIC = 1000000n; const TRANCHE = 300n * MIC; const PROBE = 202500000n; const TRIM = 208n * MIC; const REBUY = 205n * MIC; const MIN_NOTIONAL = 100n * MIC;
const closes: number[] = []; const pureLs: number[] = []; let emaF = 0; let emaS = 0; let stages = 0; let entryBar = -1; let peakBps = 0; let exitStep = -1; let rebuyPending = false; let probeActive = false; let lastProbeBar = -999; let filledTrades = 0;
function qtyFor(usdMic: bigint, price: bigint): bigint { return (usdMic * 10000000n) / price; }
function buyAmt(state: any, want: bigint): bigint { const amt = want < state.cash ? want : state.cash; const room = state.weightRoom(SYM); return amt < room ? amt : room; }
await runBars({ onBatch(state: any, batch: any) {
  const bar = batch.bars.find((b: any) => b.symbol === SYM);
  if (bar) { const c = Number(BigInt(bar.c)) / 100000; closes.push(c); const d = Number(BigInt(bar.c_depth[0])); pureLs.push(d / Math.sqrt(c)); if (emaF === 0) { emaF = c; emaS = c; } else { emaF = c * (2 / 18) + emaF * (16 / 18); emaS = c * (2 / 43) + emaS * (41 / 43); } }
  for (const f of batch.fills) { if (f.status === 'filled') { filledTrades++; if (typeof f.client_id === 'string' && f.client_id.indexOf('l2-') === 0) stages++; } else if (typeof f.client_id === 'string' && f.client_id.indexOf('probe-') === 0) probeActive = false; }
  if (state.warmingUp) return [];
  const i = state.seq; const n = closes.length; if (n < 50) return [];
  const last = closes[n - 1]; const w30 = closes.slice(n - 30); const range30 = (Math.max(...w30) - Math.min(...w30)) / last * 10000;
  let chg = 0; for (let k = n - 30; k < n; k++) chg += Math.abs(closes[k] - closes[k - 1]); const er30 = chg > 0 ? Math.abs(last - closes[n - 31]) / chg : 0;
  const roc35 = (last - closes[n - 36]) / closes[n - 36] * 10000; const roc10 = (last - closes[n - 11]) / closes[n - 11] * 10000; const pureCh = (pureLs[n - 1] - pureLs[n - 23]) / pureLs[n - 23] * 10000;
  const l2ok = range30 >= 56 && er30 >= 0.33 && emaF > emaS && roc35 >= 49 && pureCh >= 9 && roc10 < 77;
  const price = state.close(SYM); if (price === null) return [];
  const held = state.positions.get(SYM); const qty = held ? held.qty : 0n; const cost = held ? held.cost : 0n;
  if (qty > 0n) {
    const value = state.value(SYM, qty); const gainUsd = value - cost; const gainBps = cost > 0n ? Number(gainUsd * 10000n / cost) : 0; if (gainBps > peakBps) peakBps = gainBps;
    if (probeActive) { probeActive = false; return [{ side: 'sell', symbol: SYM, qty, max_slippage_bps: 100, client_id: 'exit-' + i }]; }
    if (exitStep >= 0) { if (exitStep === 0) { exitStep = 1; const q = qtyFor(value / 2n, price); return [{ side: 'sell', symbol: SYM, qty: q > qty ? qty : q, max_slippage_bps: 100, client_id: 'exit-' + i }]; } exitStep = -1; return [{ side: 'sell', symbol: SYM, qty, max_slippage_bps: 100, client_id: 'exit-' + i }]; }
    if (peakBps >= 30 && gainBps <= peakBps - 114) { exitStep = 0; const q = qtyFor(value / 2n, price); return [{ side: 'sell', symbol: SYM, qty: q > qty ? qty : q, max_slippage_bps: 100, client_id: 'exit-' + i }]; }
    if (entryBar < 220 && i - entryBar >= 60 && gainUsd < 100n * MIC) { exitStep = 0; const q = qtyFor(value / 2n, price); return [{ side: 'sell', symbol: SYM, qty: q > qty ? qty : q, max_slippage_bps: 100, client_id: 'exit-' + i }]; }
    if (rebuyPending) { rebuyPending = false; const amt = buyAmt(state, REBUY); if (amt < MIN_NOTIONAL) return []; return [{ side: 'buy', symbol: SYM, notional_quote_units: amt, max_slippage_bps: 12, client_id: 'rebuy-' + i }]; }
    if (gainUsd >= 300n * MIC) { rebuyPending = true; const q = qtyFor(TRIM, price); return [{ side: 'sell', symbol: SYM, qty: q > qty ? qty : q, max_slippage_bps: 100, client_id: 'trim-' + i }]; }
    if (stages < 3 && l2ok) { const amt = buyAmt(state, TRANCHE); if (amt < MIN_NOTIONAL) return []; return [{ side: 'buy', symbol: SYM, notional_quote_units: amt, max_slippage_bps: 12, client_id: 'l2-' + i }]; }
    return [];
  }
  peakBps = 0; exitStep = -1; entryBar = -1; stages = 0;
  if (l2ok) { const amt = buyAmt(state, TRANCHE); if (amt < MIN_NOTIONAL) return []; entryBar = i; return [{ side: 'buy', symbol: SYM, notional_quote_units: amt, max_slippage_bps: 12, client_id: 'l2-' + i }]; }
  if (i >= 200 && filledTrades < 20 && i - lastProbeBar >= 12) { const amt = buyAmt(state, PROBE); if (amt < MIN_NOTIONAL) return []; lastProbeBar = i; probeActive = true; return [{ side: 'buy', symbol: SYM, notional_quote_units: amt, max_slippage_bps: 12, client_id: 'probe-' + i }]; }
  return [];
} });
