import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../src/index.js";
import { parseAmount, quoteUrl, toAtomic } from "../src/swap.js";
import { resetTokenCache } from "../src/tokens.js";

const SNAP = {
  generated_at: "2026-12-07T09:52:56+00:00",
  tokens: [
    { id: "grass", symbol: "GRASS", name: "Grass", native: true, mint: "Grass7B4RdKfBCjTKgSqnXkqjwiGvQyFbuSCUJr3XXjs", sector: "Bandwidth & Data", market_cap: 204080632, liquidity_usd: 343932, liq_to_mcap: 0.00169, top10_pct: 50.13, image: "https://example.com/grass.png" },
    { id: "helium", symbol: "HNT", name: "Helium", native: true, mint: "hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux", sector: "Wireless", market_cap: 41000000, liquidity_usd: 338000, liq_to_mcap: 0.00825, top10_pct: 30 },
    { id: "bridged", symbol: "FIL", name: "Filecoin", native: false, mint: null, market_cap: 1e9 },
  ],
};
const ACCOUNT = "9vukPnZVjyGdqxM3779QQh4AcGhC99oPsLhfg77gJW2Q";

function fetcher(calls = []) {
  return async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).includes("latest.json")) return new Response(JSON.stringify(SNAP));
    if (String(url).includes("/quote?")) return new Response(JSON.stringify({ outAmount: "36610790526", priceImpactPct: "0.0012", platformFee: { amount: "110162860", feeBps: 30 } }));
    if (String(url).endsWith("/swap")) return new Response(JSON.stringify({ swapTransaction: "AQAAAA==" }));
    return new Response("{}", { status: 404 });
  };
}

const req = (app, path, init) => app.fetch(new Request(`https://blinks.example.com${path}`, init), {});

test("actions.json maps /buy/* and /api/actions/** with CORS headers", async () => {
  resetTokenCache();
  const app = createApp({ fetcher: fetcher() });
  const res = await req(app, "/actions.json");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
  const body = await res.json();
  assert.equal(body.rules.length, 2);
});

test("GET action returns a Blink card with amount buttons, a custom amount and liquidity in the description", async () => {
  resetTokenCache();
  const app = createApp({ fetcher: fetcher() });
  const res = await req(app, "/api/actions/swap?token=grass");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("x-blockchain-ids"), "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp");
  const a = await res.json();
  assert.equal(a.type, "action");
  assert.equal(a.icon, "https://example.com/grass.png");
  assert.equal(a.links.actions.length, 4);
  assert.match(a.description, /top 10 wallets hold 50\.1%/);
  assert.match(a.description, /Thin liquidity/);
  assert.ok(a.links.actions[3].parameters[0].name === "amount");
});

test("POST builds a Jupiter swap with the 0.3 % fee paid to the USDC fee account", async () => {
  resetTokenCache();
  const calls = [];
  const app = createApp({ fetcher: fetcher(calls) });
  const res = await req(app, "/api/actions/swap?token=GRASS&amount=25", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ account: ACCOUNT }) });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.type, "transaction");
  assert.equal(body.transaction, "AQAAAA==");
  const quote = calls.find((c) => c.url.includes("/quote?"));
  assert.match(quote.url, /platformFeeBps=30/);
  assert.match(quote.url, /amount=25000000/);
  assert.match(quote.url, /inputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/);
  const swap = JSON.parse(calls.find((c) => c.url.endsWith("/swap")).init.body);
  assert.equal(swap.feeAccount, "2JLDWSNbnUdAJ73AdiHBzMDadznn2EVnHhSbyCbd8cpv");
  assert.equal(swap.userPublicKey, ACCOUNT);
});

test("bad input: unknown token 404, bad account 400, amount out of range 400, bridged tokens not offered", async () => {
  resetTokenCache();
  const app = createApp({ fetcher: fetcher() });
  assert.equal((await req(app, "/api/actions/swap?token=NOPE")).status, 404);
  assert.equal((await req(app, "/api/actions/swap?token=FIL")).status, 404);
  const post = (q, account) => req(app, `/api/actions/swap?${q}`, { method: "POST", body: JSON.stringify({ account }) });
  assert.equal((await post("token=GRASS&amount=10", "not-a-key")).status, 400);
  assert.equal((await post("token=GRASS&amount=0.5", ACCOUNT)).status, 400);
  assert.equal((await post("token=GRASS&amount=999999", ACCOUNT)).status, 400);
  assert.equal((await req(app, "/api/actions/swap?token=GRASS", { method: "OPTIONS" })).status, 204);
});

test("Jupiter outage surfaces as 502 with a readable message", async () => {
  resetTokenCache();
  const down = async (url) => (String(url).includes("latest.json") ? new Response(JSON.stringify(SNAP)) : new Response(JSON.stringify({ error: "No routes found" }), { status: 400 }));
  const app = createApp({ fetcher: down });
  const res = await req(app, "/api/actions/swap?token=GRASS&amount=10", { method: "POST", body: JSON.stringify({ account: ACCOUNT }) });
  assert.equal(res.status, 502);
  assert.match((await res.json()).message, /No routes found/);
});

test("landing page lists native tokens with Blink links; helpers round amounts", async () => {
  resetTokenCache();
  const app = createApp({ fetcher: fetcher() });
  const html = await (await req(app, "/")).text();
  assert.match(html, /GRASS/);
  assert.match(html, /dial\.to\/\?action=solana-action/);
  assert.doesNotMatch(html, /Filecoin/);
  assert.equal(parseAmount("12,345"), 12.35);
  assert.equal(toAtomic(1.5), "1500000");
  assert.match(quoteUrl({ outputMint: "x", usdc: 1, feeBps: 30 }), /slippageBps=100/);
});
