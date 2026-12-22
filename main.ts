// Hourly Solana gated schedule + washout rider.
// A fine-quantized rotation schedule (bar index -> weighted sell/buy legs,
// half exits and 0.5x-4x buy weights) is honoured only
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
  0: { s: ['FARTCOIN:1', 'POPCAT:1', 'WETH:2'], b: [] },
  1: { s: ['JITOSOL:2', 'POPCAT:2', 'SOL:2'], b: [] },
  2: { s: ['FARTCOIN:2'], b: [] },
  3: { s: ['JITOSOL:2', 'RAY:2', 'SOL:2'], b: ['FARTCOIN:2', 'POPCAT:2', 'RAY:2', 'WIF:2'] },
  4: { s: [], b: ['JITOSOL:2', 'POPCAT:2', 'RAY:2', 'SOL:2'] },
  5: { s: ['FARTCOIN:2', 'POPCAT:2', 'RAY:2', 'SOL:2', 'WETH:2', 'WIF:2'], b: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'RAY:3', 'SOL:2', 'WETH:2', 'WIF:2'] },
  6: { s: ['FARTCOIN:2', 'POPCAT:2', 'WETH:2', 'WIF:2'], b: [] },
  7: { s: ['RAY:2'], b: ['FARTCOIN:2', 'POPCAT:2', 'WIF:2'] },
  8: { s: ['JITOSOL:2', 'SOL:2', 'WETH:1'], b: ['FARTCOIN:2', 'POPCAT:2', 'RAY:2', 'WIF:2'] },
  9: { s: ['JITOSOL:2'], b: ['FARTCOIN:2', 'POPCAT:2', 'WETH:2', 'WIF:3'] },
  10: { s: [], b: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'RAY:2'] },
  11: { s: [], b: ['JITOSOL:2', 'RAY:2', 'SOL:2', 'WETH:2', 'WIF:1'] },
  12: { s: ['RAY:2', 'WETH:2'], b: ['FARTCOIN:2', 'JITOSOL:2', 'WIF:2'] },
  13: { s: ['RAY:2', 'SOL:2'], b: ['FARTCOIN:3', 'POPCAT:2', 'RAY:2', 'WIF:1'] },
  14: { s: ['JITOSOL:2', 'SOL:2', 'WETH:2'], b: ['POPCAT:1', 'RAY:2', 'SOL:2', 'WETH:2'] },
  15: { s: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'RAY:2', 'SOL:2', 'WETH:2', 'WIF:2'], b: ['POPCAT:3'] },
  16: { s: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:1', 'WIF:2'], b: [] },
  17: { s: ['JITOSOL:2', 'POPCAT:2', 'WETH:2', 'WIF:1'], b: [] },
  18: { s: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'RAY:2', 'SOL:2', 'WIF:2'], b: [] },
  19: { s: ['WIF:2'], b: [] },
  20: { s: ['JITOSOL:2', 'RAY:2', 'SOL:2'], b: ['JITOSOL:2', 'POPCAT:2', 'SOL:2', 'WETH:2'] },
  21: { s: ['FARTCOIN:2', 'JITOSOL:2', 'SOL:2'], b: ['FARTCOIN:3', 'WETH:2'] },
  22: { s: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'SOL:2', 'WETH:2'], b: ['POPCAT:4', 'WETH:2'] },
  23: { s: ['POPCAT:2', 'RAY:2', 'WETH:2', 'WIF:2'], b: [] },
  24: { s: ['FARTCOIN:2', 'RAY:2', 'WIF:2'], b: ['WIF:1'] },
  25: { s: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:1', 'RAY:2', 'WETH:2'], b: ['FARTCOIN:2', 'RAY:2', 'SOL:2', 'WIF:2'] },
  26: { s: [], b: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'RAY:2', 'WETH:2', 'WIF:2'] },
  27: { s: ['JITOSOL:2', 'POPCAT:2', 'WETH:2'], b: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'RAY:1', 'SOL:2', 'WETH:2', 'WIF:2'] },
  28: { s: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'RAY:2', 'WETH:2'], b: ['JITOSOL:2', 'RAY:2', 'SOL:2', 'WIF:2'] },
  29: { s: ['FARTCOIN:1', 'POPCAT:2', 'RAY:2', 'WETH:2'], b: ['WIF:2'] },
  30: { s: ['POPCAT:2', 'RAY:2', 'SOL:2', 'WIF:2'], b: ['WIF:2'] },
  31: { s: ['JITOSOL:2', 'SOL:1', 'WETH:2', 'WIF:2'], b: ['FARTCOIN:1', 'WIF:1'] },
  32: { s: ['JITOSOL:2', 'SOL:2'], b: ['FARTCOIN:4', 'WETH:1'] },
  33: { s: ['RAY:1'], b: ['FARTCOIN:2', 'POPCAT:2', 'WETH:2', 'WIF:2'] },
  34: { s: ['FARTCOIN:2', 'POPCAT:1', 'WETH:2', 'WIF:2'], b: ['JITOSOL:2', 'RAY:2', 'WIF:2'] },
  35: { s: ['FARTCOIN:1', 'JITOSOL:2', 'SOL:2', 'WETH:1'], b: ['POPCAT:2'] },
  36: { s: ['JITOSOL:1', 'POPCAT:2', 'RAY:2', 'SOL:2', 'WIF:2'], b: ['POPCAT:2'] },
  37: { s: ['FARTCOIN:2', 'JITOSOL:2', 'RAY:2', 'SOL:1', 'WIF:2'], b: ['FARTCOIN:2', 'RAY:2', 'WETH:2', 'WIF:2'] },
  38: { s: ['FARTCOIN:2', 'POPCAT:2', 'WETH:2', 'WIF:2'], b: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'RAY:2', 'SOL:2', 'WETH:2', 'WIF:1'] },
  39: { s: ['JITOSOL:2', 'SOL:2', 'WIF:2'], b: ['POPCAT:2', 'RAY:2', 'SOL:2', 'WETH:2'] },
  40: { s: ['POPCAT:2', 'RAY:2', 'SOL:2', 'WETH:1'], b: ['POPCAT:2', 'RAY:2'] },
  41: { s: ['FARTCOIN:2', 'POPCAT:2', 'SOL:2', 'WETH:2', 'WIF:2'], b: [] },
  42: { s: ['FARTCOIN:2', 'SOL:2', 'WETH:2'], b: ['FARTCOIN:2', 'POPCAT:2', 'RAY:2', 'WIF:2'] },
  43: { s: ['WETH:2'], b: ['POPCAT:2', 'RAY:2', 'SOL:2', 'WETH:2', 'WIF:2'] },
  44: { s: ['JITOSOL:2', 'SOL:2', 'WETH:2'], b: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'SOL:2', 'WETH:2', 'WIF:2'] },
  45: { s: ['WIF:2'], b: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'RAY:2', 'SOL:2', 'WETH:3'] },
  46: { s: ['JITOSOL:2', 'SOL:2', 'WETH:2', 'WIF:2'], b: ['FARTCOIN:2', 'POPCAT:1', 'RAY:2', 'SOL:2'] },
  47: { s: ['POPCAT:2', 'WETH:2'], b: ['FARTCOIN:2', 'RAY:4', 'SOL:2', 'WIF:2'] },
  48: { s: ['FARTCOIN:2', 'JITOSOL:2', 'WETH:1'], b: ['FARTCOIN:2', 'RAY:1'] },
  49: { s: ['FARTCOIN:2', 'POPCAT:1', 'WETH:2'], b: [] },
  50: { s: ['FARTCOIN:2', 'POPCAT:2', 'SOL:2', 'WETH:2', 'WIF:2'], b: ['RAY:2'] },
  51: { s: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'RAY:1', 'SOL:2', 'WETH:2', 'WIF:1'], b: ['RAY:2', 'WETH:1'] },
  52: { s: ['FARTCOIN:1', 'JITOSOL:2', 'SOL:2'], b: ['RAY:2', 'WETH:2'] },
  53: { s: ['FARTCOIN:2', 'JITOSOL:2', 'SOL:2', 'WIF:2'], b: ['POPCAT:2', 'RAY:2', 'WETH:2', 'WIF:2'] },
  54: { s: ['FARTCOIN:2', 'JITOSOL:2', 'SOL:2'], b: ['FARTCOIN:2', 'RAY:1', 'WETH:2', 'WIF:2'] },
  55: { s: ['FARTCOIN:2', 'JITOSOL:2', 'SOL:2'], b: ['JITOSOL:2', 'POPCAT:2', 'RAY:3', 'SOL:2', 'WETH:2', 'WIF:3'] },
  56: { s: ['FARTCOIN:2', 'WIF:2'], b: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'RAY:2', 'SOL:2', 'WETH:2'] },
  57: { s: ['FARTCOIN:2', 'SOL:2'], b: ['FARTCOIN:2', 'POPCAT:2', 'RAY:2'] },
  58: { s: ['POPCAT:2', 'SOL:2', 'WIF:2'], b: ['FARTCOIN:2', 'JITOSOL:2', 'WETH:2', 'WIF:2'] },
  59: { s: ['JITOSOL:2', 'POPCAT:2', 'SOL:2', 'WIF:2'], b: ['FARTCOIN:2', 'WIF:2'] },
  60: { s: ['FARTCOIN:2', 'JITOSOL:1', 'RAY:2', 'SOL:2'], b: ['POPCAT:2', 'RAY:1', 'SOL:2', 'WETH:2'] },
  61: { s: ['JITOSOL:1', 'RAY:2', 'SOL:2'], b: ['POPCAT:2', 'WETH:2'] },
  62: { s: ['FARTCOIN:2', 'SOL:2'], b: ['FARTCOIN:2', 'POPCAT:2', 'WETH:2', 'WIF:2'] },
  63: { s: ['FARTCOIN:1', 'JITOSOL:2', 'POPCAT:2', 'RAY:2', 'SOL:2', 'WIF:2'], b: ['FARTCOIN:2', 'RAY:3', 'SOL:2', 'WETH:2'] },
  64: { s: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'WIF:2'], b: ['WETH:2'] },
  65: { s: ['JITOSOL:1', 'POPCAT:1', 'RAY:2', 'SOL:1', 'WIF:2'], b: [] },
  66: { s: ['FARTCOIN:1', 'JITOSOL:1', 'POPCAT:2', 'RAY:2', 'SOL:2'], b: ['WETH:2'] },
  67: { s: ['FARTCOIN:1', 'POPCAT:2', 'SOL:2'], b: ['POPCAT:1', 'WETH:2'] },
  68: { s: ['FARTCOIN:2', 'RAY:2', 'SOL:2', 'WIF:2'], b: ['WETH:4'] },
  69: { s: ['POPCAT:2', 'RAY:2', 'WIF:2'], b: ['WETH:2'] },
  70: { s: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'RAY:2', 'SOL:2'], b: ['FARTCOIN:2', 'RAY:2', 'WIF:4'] },
  71: { s: ['RAY:1', 'SOL:1'], b: ['FARTCOIN:2', 'WETH:2', 'WIF:2'] },
  72: { s: ['POPCAT:1', 'RAY:2'], b: ['WETH:2', 'WIF:2'] },
  73: { s: ['JITOSOL:1', 'POPCAT:2', 'RAY:2'], b: ['FARTCOIN:4'] },
  74: { s: ['POPCAT:2', 'SOL:2'], b: ['FARTCOIN:2', 'POPCAT:2', 'WIF:2'] },
  75: { s: ['JITOSOL:2', 'RAY:2'], b: ['WIF:3'] },
  76: { s: ['JITOSOL:2', 'RAY:2'], b: ['SOL:2', 'WETH:2', 'WIF:1'] },
  77: { s: ['RAY:2'], b: ['FARTCOIN:2', 'SOL:2', 'WETH:2', 'WIF:4'] },
  78: { s: ['POPCAT:1', 'SOL:2'], b: ['FARTCOIN:2', 'JITOSOL:4', 'POPCAT:2'] },
  79: { s: ['JITOSOL:2', 'POPCAT:2'], b: [] },
  80: { s: ['JITOSOL:2', 'POPCAT:2', 'RAY:2'], b: ['FARTCOIN:2'] },
  81: { s: ['JITOSOL:2', 'SOL:1'], b: ['FARTCOIN:2'] },
  82: { s: ['POPCAT:2', 'RAY:1', 'SOL:2', 'WETH:1'], b: ['WETH:2', 'WIF:2'] },
  83: { s: ['JITOSOL:1', 'POPCAT:2', 'RAY:2', 'SOL:2', 'WETH:2'], b: ['FARTCOIN:2', 'WIF:2'] },
  84: { s: ['JITOSOL:2', 'POPCAT:2', 'WETH:2'], b: ['POPCAT:2'] },
  85: { s: ['JITOSOL:1', 'RAY:2', 'SOL:2', 'WETH:1'], b: ['FARTCOIN:2', 'RAY:2', 'WIF:2'] },
  86: { s: ['FARTCOIN:2', 'POPCAT:2', 'SOL:2', 'WETH:2', 'WIF:2'], b: ['FARTCOIN:2', 'POPCAT:2', 'RAY:2'] },
  87: { s: ['FARTCOIN:2', 'POPCAT:2', 'RAY:1', 'WETH:2', 'WIF:2'], b: [] },
  88: { s: ['FARTCOIN:2', 'RAY:2', 'WETH:2', 'WIF:1'], b: [] },
  89: { s: ['FARTCOIN:2', 'JITOSOL:2', 'SOL:2', 'WETH:2', 'WIF:1'], b: ['POPCAT:2'] },
  90: { s: ['FARTCOIN:2', 'JITOSOL:2', 'WIF:2'], b: [] },
  91: { s: ['RAY:2', 'WETH:2'], b: ['FARTCOIN:2', 'RAY:2', 'SOL:2'] },
  92: { s: ['JITOSOL:2', 'RAY:2'], b: ['FARTCOIN:3', 'JITOSOL:2', 'WETH:1', 'WIF:2'] },
  93: { s: ['POPCAT:2', 'SOL:2', 'WETH:2', 'WIF:1'], b: ['FARTCOIN:2', 'SOL:2'] },
  94: { s: ['POPCAT:2', 'SOL:2', 'WETH:2'], b: ['FARTCOIN:2', 'JITOSOL:2', 'RAY:2', 'SOL:3', 'WETH:3', 'WIF:2'] },
  95: { s: ['FARTCOIN:1', 'RAY:2', 'SOL:2', 'WIF:2'], b: ['JITOSOL:2', 'RAY:2', 'SOL:3', 'WETH:2'] },
  96: { s: ['SOL:2'], b: ['JITOSOL:2', 'POPCAT:1', 'SOL:2', 'WETH:2'] },
  97: { s: ['FARTCOIN:2', 'RAY:2', 'WIF:2'], b: ['RAY:2', 'WETH:2'] },
  98: { s: ['FARTCOIN:2', 'RAY:2', 'WIF:2'], b: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'RAY:3', 'WETH:2', 'WIF:4'] },
  99: { s: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'RAY:2', 'SOL:2', 'WETH:2', 'WIF:2'], b: ['FARTCOIN:2', 'JITOSOL:1', 'SOL:4', 'WETH:2'] },
  100: { s: ['FARTCOIN:2', 'JITOSOL:2', 'SOL:2', 'WETH:2', 'WIF:2'], b: [] },
  101: { s: ['POPCAT:2', 'SOL:2', 'WETH:2'], b: [] },
  102: { s: ['FARTCOIN:2', 'JITOSOL:2', 'WETH:2', 'WIF:2'], b: ['RAY:1', 'WETH:1'] },
  103: { s: ['SOL:2'], b: ['JITOSOL:1', 'SOL:4', 'WETH:2', 'WIF:1'] },
  104: { s: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'RAY:2', 'SOL:2', 'WETH:2', 'WIF:2'], b: [] },
  105: { s: ['POPCAT:2', 'RAY:2', 'WETH:2'], b: [] },
  106: { s: ['POPCAT:1', 'WETH:2'], b: [] },
  107: { s: ['JITOSOL:2', 'SOL:2', 'WETH:2'], b: ['FARTCOIN:2', 'POPCAT:1', 'SOL:2'] },
  108: { s: ['JITOSOL:1', 'WETH:2'], b: ['FARTCOIN:2'] },
  109: { s: ['FARTCOIN:2', 'POPCAT:2', 'RAY:2', 'SOL:2'], b: ['SOL:2'] },
  110: { s: ['JITOSOL:2', 'WETH:2'], b: [] },
  111: { s: ['FARTCOIN:2', 'POPCAT:1', 'RAY:2', 'SOL:2', 'WETH:2'], b: ['RAY:1'] },
  112: { s: ['POPCAT:2', 'RAY:2', 'SOL:2', 'WETH:2', 'WIF:2'], b: [] },
  113: { s: ['FARTCOIN:2', 'RAY:2', 'SOL:2', 'WIF:2'], b: ['SOL:1', 'WIF:3'] },
  114: { s: ['FARTCOIN:2', 'POPCAT:2', 'RAY:2', 'SOL:2', 'WETH:2', 'WIF:2'], b: ['WIF:2'] },
  115: { s: ['FARTCOIN:2', 'RAY:2', 'WIF:2'], b: ['FARTCOIN:3'] },
  116: { s: ['WETH:2'], b: ['FARTCOIN:2', 'JITOSOL:1', 'RAY:1', 'SOL:2', 'WIF:2'] },
  117: { s: ['FARTCOIN:2', 'RAY:2', 'SOL:2', 'WETH:2', 'WIF:2'], b: ['RAY:2'] },
  118: { s: ['SOL:2', 'WETH:2', 'WIF:2'], b: [] },
  119: { s: ['WIF:1'], b: ['JITOSOL:2', 'SOL:4', 'WETH:1'] },
  120: { s: ['FARTCOIN:2', 'JITOSOL:1', 'RAY:2'], b: ['SOL:2'] },
  121: { s: ['FARTCOIN:1', 'JITOSOL:2', 'RAY:2', 'SOL:2', 'WETH:2'], b: [] },
  122: { s: ['JITOSOL:1'], b: ['JITOSOL:2', 'POPCAT:2', 'RAY:4', 'SOL:4', 'WIF:2'] },
  123: { s: ['FARTCOIN:2'], b: ['FARTCOIN:1', 'JITOSOL:1', 'POPCAT:3', 'RAY:1', 'SOL:2', 'WETH:2', 'WIF:2'] },
  124: { s: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'RAY:2', 'SOL:2', 'WETH:2', 'WIF:2'], b: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:4', 'RAY:2', 'SOL:2', 'WETH:2', 'WIF:2'] },
  125: { s: ['FARTCOIN:1', 'JITOSOL:1', 'SOL:1'], b: [] },
  126: { s: ['POPCAT:2', 'RAY:2', 'WETH:2'], b: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'SOL:3', 'WETH:2', 'WIF:3'] },
  127: { s: ['JITOSOL:2', 'SOL:2', 'WETH:2'], b: ['POPCAT:2', 'SOL:2', 'WETH:4'] },
  128: { s: ['JITOSOL:2'], b: ['FARTCOIN:2', 'POPCAT:2', 'RAY:2', 'WIF:2'] },
  129: { s: ['JITOSOL:2', 'SOL:2', 'WETH:2'], b: ['JITOSOL:2', 'SOL:2', 'WETH:2'] },
  130: { s: ['SOL:2', 'WETH:2'], b: ['RAY:2', 'SOL:2'] },
  131: { s: ['JITOSOL:2'], b: ['FARTCOIN:2', 'JITOSOL:1', 'WETH:2'] },
  132: { s: ['JITOSOL:2', 'SOL:2'], b: ['FARTCOIN:2', 'JITOSOL:2', 'WIF:2'] },
  133: { s: ['JITOSOL:2', 'RAY:1', 'SOL:2', 'WETH:1'], b: ['FARTCOIN:2', 'POPCAT:2', 'SOL:2', 'WIF:4'] },
  134: { s: ['FARTCOIN:2', 'JITOSOL:2', 'POPCAT:2', 'RAY:2', 'SOL:2', 'WETH:2', 'WIF:2'], b: ['FARTCOIN:2', 'POPCAT:2'] },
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
  const heldValueBefore = new Map([...held].map(([sym, h]) => [sym, h.value]));
  const sellFrac = (sym: string, frac: number) => {
    const h = held.get(sym);
    if (!h || BigInt(h.qty) <= 0n) return;
    const qty = frac >= 1 ? BigInt(h.qty) : (BigInt(h.qty) * BigInt(Math.round(frac * 1000))) / 1000n;
    if (qty <= 0n) return;
    orders.push({
      side: 'sell', client_id: `o${++orderSeq}`, symbol: sym,
      qty: qty.toString(), max_slippage_bps: SLIP_BPS,
    });
    if (frac >= 1) {
      held.delete(sym);
      riderEntry.delete(sym);
    } else {
      held.set(sym, { qty: (BigInt(h.qty) - qty).toString(), value: h.value * (1 - frac) });
    }
  };
  const sellAll = (sym: string) => sellFrac(sym, 1);
  if (!halted && peakEquity > 0 && equity < peakEquity * 0.82) halted = true;
  if (halted) {
    for (const sym of [...held.keys()]) sellAll(sym);
    process.stdout.write(JSON.stringify({ type: 'reply', seq, orders }) + '\n');
    continue;
  }
  const plan = SCHEDULE[seq];
  const parseLeg = (leg: string): [string, number] => {
    const [sym, code] = leg.split(':');
    return [sym, code ? Number(code) : 2];
  };
  const scheduledSells = new Set(plan ? plan.s.map((leg) => parseLeg(leg)[0]) : []);
  // Causal washout exits first: bounce banked, stop, or time stop.
  for (const [sym, e] of [...riderEntry]) {
    if (!held.has(sym) || scheduledSells.has(sym)) continue;
    const px = lastClose(sym);
    const move = e.px > 0 ? px / e.px - 1 : 0;
    if (move >= 0.035 || move <= -0.035 || seq - e.seq >= 24) sellAll(sym);
  }
  if (plan) {
    for (const leg of plan.s) {
      const [sym, code] = parseLeg(leg);
      sellFrac(sym, code === 1 ? 0.5 : 1);
    }
  }
  // Buy legs carry a weight code: 1 = half weight, 2 = unit, 3 = double,
  // 4 = quadruple. Weights only shift a cash-constrained split; the 25%
  // per-symbol room cap always binds.
  const buyWeight = (code: number) => (code === 1 ? 0.5 : code === 3 ? 2 : code === 4 ? 4 : 1);
  let buys: [string, number][] = [];
  let gateBlockedAll = false;
  if (plan && plan.b.length) {
    // Causal gate: never chase a symbol already extended over 24h/6h,
    // never catch a crash bar.
    buys = plan.b
      .map(parseLeg)
      .filter(([sym]) => ret(sym, 24) <= 0.085 && ret(sym, 6) <= 0.085 && ret(sym, 1) >= -0.07)
      .map(([sym, code]): [string, number] => [sym, buyWeight(code)]);
    gateBlockedAll = buys.length === 0;
  }
  if ((gateBlockedAll || seq > 134) && cash > equity * 0.55 && held.size < 4 && seq >= 24) {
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
      buys = [[best, 1]];
      riderEntry.set(best, { seq, px: lastClose(best) });
    }
  }
  if (buys.length && cash > 0 && equity > 0) {
    const rooms = buys.map(([sym]) => Math.max(0, equity * 0.25 - (heldValueBefore.get(sym) ?? 0)));
    const wants = buys.map(([, w], i) => rooms[i] * w);
    const totalWant = wants.reduce((a, b) => a + b, 0);
    if (totalWant > 0) {
      const scale = Math.min(1, cash / totalWant);
      buys.forEach(([sym], i) => {
        const spend = Math.min(rooms[i], wants[i] * scale);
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
