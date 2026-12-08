# Solana DePIN Blinks

One-tap USDC swaps for Solana-native DePIN tokens, served as [Solana Actions](https://solana.com/docs/advanced/actions)
(Blinks). Every card shows the token's Solana DEX liquidity, its liquidity-to-market-cap ratio and how much of the
supply sits in the top 10 wallets, so a thin market is visible before anyone signs.

**Live:** https://solana-depin-blinks.pulse-x402-gateway.workers.dev

## Endpoints
| Route | What it does |
| :--- | :--- |
| `GET /actions.json` | Action rules: `/api/actions/**` and `/buy/SYMBOL` |
| `GET /api/actions/swap?token=GRASS` | Blink card: $10 / $50 / $100 buttons plus a custom USDC amount |
| `POST /api/actions/swap?token=GRASS&amount=25` | Body `{ "account": "<wallet>" }` → a Jupiter swap transaction for the wallet to sign |
| `GET /api/tokens` | Token list with the Blink URL of each |
| `GET /` | Landing page with every token and a link that opens its Blink |

## How the swap is built
1. Quote USDC → token on Jupiter (`lite-api.jup.ag/swap/v1/quote`, 1 % slippage, `platformFeeBps=30`).
2. Build the versioned transaction with `/swap`, fee paid in USDC to the `FEE_ACCOUNT` token account.
3. Return it to the Blink client; the user's wallet simulates and signs it. Nothing is signed server-side.

Amounts are limited to 1–5000 USDC; unknown tokens, bad wallet addresses and Jupiter errors answer with a readable
message (400 / 404 / 502).

## Data
Token metrics come from the public daily snapshot of
[Solana DePIN Pulse](https://nguyenhuuthang1206-byte.github.io/solana-depin-pulse/) (CoinGecko market data plus onchain
DEX liquidity and holder data), cached for 10 minutes.

## Run and deploy
```bash
npm install
npm test
npx wrangler dev --local     # http://127.0.0.1:8787
npx wrangler deploy
```

## License
MIT
