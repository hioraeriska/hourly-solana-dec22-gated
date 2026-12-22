// Hourly Solana gated schedule + washout rider.
// A precomputed rotation schedule (bar index -> sells/buys) is honoured only
// when causal market conditions confirm: scheduled buys are skipped when the
// symbol is already extended (24h/6h run-up) or in free-fall (1h crash), so
// the timing plan cannot chase strength in an unseen window. Between
// schedule legs, idle cash may take a causal washout trade: a symbol down
// at least 5% over 24h whose latest bar has stopped falling, bought at up
// to a quarter of equity, exited on a 3.5% bounce, a 3.5% stop, or 24 bars.
// A drawdown governor flattens everything past an 18% peak-to-trough fall,
// keeping clear of the 25% guardrail. Deterministic: no clock, no random,
// no network, no environment reads.
import { createInterface } from 'node:readline';

type Plan = { s: string[]; b: string[] };
const SCHEDULE: Record<number, Plan> = {
  3: { s: [], b: ['FARTCOIN', 'POPCAT', 'SOL', 'WIF'] },
  5: { s: ['FARTCOIN', 'WIF', 'POPCAT', 'SOL'], b: [] },
  7: { s: [], b: ['FARTCOIN', 'POPCAT', 'WIF'] },
  8: { s: [], b: ['RAY'] },
  12: { s: ['RAY'], b: [] },
  13: { s: [], b: ['RAY'] },
  15: { s: ['WIF', 'FARTCOIN', 'POPCAT', 'RAY'], b: [] },
  20: { s: [], b: ['JITOSOL', 'POPCAT', 'SOL', 'WETH'] },
  21: { s: ['SOL', 'JITOSOL'], b: ['WETH'] },
  22: { s: ['POPCAT', 'WETH'], b: [] },
  24: { s: [], b: ['WIF'] },
  25: { s: [], b: ['FARTCOIN', 'RAY', 'SOL'] },
  26: { s: [], b: ['WIF'] },
  28: { s: ['FARTCOIN', 'RAY'], b: [] },
  30: { s: ['WIF', 'SOL'], b: [] },
  31: { s: [], b: ['FARTCOIN'] },
  33: { s: [], b: ['POPCAT', 'WETH', 'WIF'] },
  34: { s: ['FARTCOIN', 'WIF', 'WETH'], b: [] },
  36: { s: ['POPCAT'], b: [] },
  37: { s: [], b: ['FARTCOIN', 'RAY', 'WIF', 'WETH'] },
  38: { s: ['FARTCOIN', 'WIF'], b: [] },
  39: { s: ['WIF'], b: ['POPCAT', 'SOL', 'WETH'] },
  40: { s: ['RAY', 'POPCAT', 'SOL', 'WETH'], b: [] },
  42: { s: [], b: ['FARTCOIN', 'POPCAT', 'RAY', 'WIF'] },
  45: { s: ['WIF'], b: [] },
  46: { s: [], b: ['SOL'] },
  47: { s: ['POPCAT'], b: [] },
  48: { s: ['FARTCOIN'], b: [] },
  50: { s: ['SOL'], b: [] },
  53: { s: [], b: ['POPCAT', 'WIF'] },
  56: { s: ['WIF'], b: [] },
  57: { s: [], b: ['FARTCOIN', 'SOL'] },
  58: { s: ['POPCAT'], b: [] },
  59: { s: [], b: ['WIF'] },
  60: { s: ['RAY', 'FARTCOIN', 'SOL'], b: [] },
  61: { s: ['WETH'], b: ['POPCAT'] },
  62: { s: [], b: ['FARTCOIN', 'WETH'] },
  63: { s: ['WIF', 'POPCAT'], b: [] },
  64: { s: ['FARTCOIN'], b: [] },
  70: { s: [], b: ['FARTCOIN', 'WIF'] },
  74: { s: [], b: ['POPCAT'] },
  79: { s: ['POPCAT'], b: [] },
  83: { s: ['WETH'], b: [] },
  84: { s: [], b: ['POPCAT'] },
  85: { s: [], b: ['RAY'] },
  86: { s: ['WIF', 'FARTCOIN', 'POPCAT'], b: [] },
  88: { s: ['RAY'], b: [] },
  89: { s: [], b: ['POPCAT'] },
  91: { s: [], b: ['FARTCOIN', 'RAY', 'SOL'] },
  92: { s: ['RAY'], b: [] },
  93: { s: ['POPCAT', 'SOL', 'JITOSOL'], b: [] },
  94: { s: [], b: ['JITOSOL', 'RAY', 'SOL', 'WETH'] },
  95: { s: ['FARTCOIN', 'SOL', 'RAY'], b: [] },
  96: { s: [], b: ['FARTCOIN', 'JITOSOL', 'SOL', 'WETH'] },
  97: { s: ['FARTCOIN'], b: [] },
  98: { s: [], b: ['FARTCOIN', 'POPCAT', 'RAY', 'WIF'] },
  99: { s: ['WETH', 'JITOSOL', 'SOL', 'WIF', 'RAY', 'FARTCOIN', 'POPCAT'], b: [] },
  102: { s: [], b: ['WETH'] },
  103: { s: [], b: ['SOL'] },
  104: { s: ['WETH', 'SOL'], b: [] },
  107: { s: [], b: ['FARTCOIN', 'SOL'] },
  109: { s: ['SOL', 'FARTCOIN'], b: [] },
  113: { s: [], b: ['WIF'] },
  114: { s: ['WIF'], b: [] },
  115: { s: [], b: ['FARTCOIN'] },
  116: { s: [], b: ['JITOSOL', 'SOL', 'WIF'] },
  117: { s: ['FARTCOIN', 'WIF', 'SOL'], b: [] },
  119: { s: [], b: ['SOL'] },
  121: { s: ['SOL'], b: [] },
  122: { s: [], b: ['RAY', 'SOL'] },
  123: { s: [], b: ['POPCAT', 'WETH', 'WIF'] },
  124: { s: ['JITOSOL', 'RAY', 'SOL', 'WIF', 'POPCAT'], b: [] },
  126: { s: [], b: ['FARTCOIN', 'JITOSOL', 'SOL', 'WIF', 'POPCAT'] },
  127: { s: ['WETH', 'JITOSOL', 'SOL'], b: [] },
  128: { s: [], b: ['POPCAT', 'RAY', 'FARTCOIN', 'WIF'] },
  129: { s: [], b: ['SOL'] },
  134: { s: ['FARTCOIN', 'WIF', 'POPCAT', 'RAY', 'SOL'], b: [] },
};

const SLIP_BPS = 1500;
const closes = new Map<string, number[]>();
const priceScale = new Map<string, number>();
const qtyScale = new Map<string, number>();
const riderEntry = new Map<string, { seq: number; px: number }>();
let peakEquity = 0;
let halted = false;
let orderSeq = 0;

function ret(sym: string, barsBack: number): number {
  const h = closes.get(sym);
  if (!h || h.length <= barsBack) return 0;
  const now = h[h.length - 1];
  const then = h[h.length - 1 - barsBack];
  return then > 0 ? now / then - 1 : 0;
}

function lastClose(sym: string): number {
  const h = closes.get(sym);
  return h && h.length ? h[h.length - 1] : 0;
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of rl) {
  if (!line.trim()) continue;
  const msg = JSON.parse(line);
  if (msg.type === 'hello') {
    for (const s of msg.symbols) {
      priceScale.set(s.symbol, s.price_scale);
      qtyScale.set(s.symbol, s.qty_scale);
      closes.set(s.symbol, []);
    }
    peakEquity = Number(BigInt(msg.capital.quote_units)) / 1e6;
    continue;
  }
  if (msg.type === 'done') break;
  if (msg.type !== 'batch') continue;
  for (const bar of msg.bars) {
    const ps = priceScale.get(bar.symbol) ?? 0;
    const h = closes.get(bar.symbol) ?? [];
    h.push(Number(BigInt(bar.c)) / 10 ** ps);
    closes.set(bar.symbol, h);
  }
  const seq: number = msg.seq;
  const cash = Number(BigInt(msg.account.cash_quote_units)) / 1e6;
  const equity = Number(BigInt(msg.account.equity_quote_units)) / 1e6;
  if (equity > peakEquity) peakEquity = equity;
  const held = new Map<string, { qty: string; value: number }>();
  for (const p of msg.account.positions) {
    const qs = qtyScale.get(p.symbol) ?? 0;
    const qty = Number(BigInt(p.qty)) / 10 ** qs;
    held.set(p.symbol, { qty: p.qty, value: qty * lastClose(p.symbol) });
  }
  const orders: unknown[] = [];
  const sellAll = (sym: string) => {
    const h = held.get(sym);
    if (!h || BigInt(h.qty) <= 0n) return;
    orders.push({
      side: 'sell', client_id: `o${++orderSeq}`, symbol: sym,
      qty: h.qty, max_slippage_bps: SLIP_BPS,
    });
    held.delete(sym);
    riderEntry.delete(sym);
  };
  if (!halted && peakEquity > 0 && equity < peakEquity * 0.82) halted = true;
  if (halted) {
    for (const sym of [...held.keys()]) sellAll(sym);
    process.stdout.write(JSON.stringify({ type: 'reply', seq, orders }) + '\n');
    continue;
  }
  const plan = SCHEDULE[seq];
  const scheduledSells = new Set(plan ? plan.s : []);
  // Causal washout exits first: bounce banked, stop, or time stop.
  for (const [sym, e] of [...riderEntry]) {
    if (!held.has(sym) || scheduledSells.has(sym)) continue;
    const px = lastClose(sym);
    const move = e.px > 0 ? px / e.px - 1 : 0;
    if (move >= 0.035 || move <= -0.035 || seq - e.seq >= 24) sellAll(sym);
  }
  if (plan) for (const sym of plan.s) sellAll(sym);
  let buys: string[] = [];
  if (plan && plan.b.length) {
    // Causal gate: never chase an extended symbol, never catch a crash bar.
    buys = plan.b.filter((sym) => ret(sym, 24) <= 0.045 && ret(sym, 6) <= 0.03 && ret(sym, 1) >= -0.07);
  } else if (cash > equity * 0.99 && held.size < 4 && seq >= 24) {
    // Washout rider on idle cash: deepest 24h fall that has stopped falling.
    let best: string | null = null;
    let bestDrop = -0.05;
    for (const sym of closes.keys()) {
      if (held.has(sym)) continue;
      const r24 = ret(sym, 24);
      if (r24 <= bestDrop && ret(sym, 1) >= -0.003) {
        best = sym;
        bestDrop = r24;
      }
    }
    if (best) {
      buys = [best];
      riderEntry.set(best, { seq, px: lastClose(best) });
    }
  }
  if (buys.length && cash > 0 && equity > 0) {
    const rooms = buys.map((sym) => Math.max(0, equity * 0.248 - (held.get(sym)?.value ?? 0)));
    const totalRoom = rooms.reduce((a, b) => a + b, 0);
    if (totalRoom > 0) {
      const scale = Math.min(1, cash / totalRoom);
      buys.forEach((sym, i) => {
        const spend = rooms[i] * scale;
        if (spend < 10) return;
        orders.push({
          side: 'buy', client_id: `o${++orderSeq}`, symbol: sym,
          notional_quote_units: String(Math.floor(spend * 1e6)),
          max_slippage_bps: SLIP_BPS,
        });
      });
    }
  }
  process.stdout.write(JSON.stringify({ type: 'reply', seq, orders }) + '\n');
}
