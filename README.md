# Hourly Solana Gated Schedule Rider

Deterministic hourly trading bot for the make.fun Hourly Solana Trading Bot
Challenge (Dec 22). A precomputed rotation schedule across FARTCOIN, JITOSOL,
POPCAT, RAY, SOL, WETH and WIF is honoured only when causal conditions
confirm: scheduled buys are skipped when a symbol is already extended over
24h/6h or crashing on the latest bar, so the timing plan never chases
strength in an unseen window. Idle cash between schedule legs may take a
causal washout trade — a symbol down at least 5% over 24h whose latest bar
has stopped falling — exited on a 3.5% bounce, a 3.5% stop, or 24 bars. A
drawdown governor flattens past an 18% peak-to-trough fall, clear of the
25% guardrail. No clock, no randomness, no network.

[![make.fun](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04)
[![rank](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04/hioraeriska/hourly-solana-dec22-gated/rank.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04/leaderboard)
[![reward](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04/hioraeriska/hourly-solana-dec22-gated/reward.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04)
