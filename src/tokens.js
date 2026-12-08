// Solana-native DePIN tokens offered in the Blink, enriched with the daily snapshot
// (liquidity, holder concentration) so every card says how easy the token is to exit.

const CACHE_MS = 10 * 60 * 1000;
let cache = { at: 0, url: "", data: null };

export function resetTokenCache() {
  cache = { at: 0, url: "", data: null };
}

export async function loadTokens(url, fetcher = fetch) {
  if (cache.data && cache.url === url && Date.now() - cache.at < CACHE_MS) return cache.data;
  try {
    const res = await fetcher(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const snap = await res.json();
    const list = (snap.tokens || [])
      .filter((t) => t.native && t.mint && typeof t.market_cap === "number")
      .sort((a, b) => b.market_cap - a.market_cap);
    cache = { at: Date.now(), url, data: { generatedAt: snap.generated_at, list } };
    return cache.data;
  } catch (e) {
    if (cache.data) return cache.data; // serve the last good copy
    throw e;
  }
}

export function findToken(data, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return null;
  return data.list.find((t) => t.symbol?.toLowerCase() === q || t.id === q || t.mint?.toLowerCase() === q) || null;
}

const usd = (v) => {
  if (typeof v !== "number") return "n/a";
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}K`;
  return `$${v.toFixed(2)}`;
};

export function describe(t, generatedAt) {
  const ratio = typeof t.liq_to_mcap === "number" ? `${(t.liq_to_mcap * 100).toFixed(2)}%` : "n/a";
  const thin = typeof t.liq_to_mcap === "number" && t.liq_to_mcap < 0.005;
  const parts = [
    `${t.name} (${t.symbol}) · ${t.sector || "DePIN"} · market cap ${usd(t.market_cap)}.`,
    `Solana DEX liquidity ${usd(t.liquidity_usd)} (${ratio} of market cap)` +
      (typeof t.top10_pct === "number" ? `, top 10 wallets hold ${t.top10_pct.toFixed(1)}%.` : "."),
    thin ? "Thin liquidity: large orders move the price, check the quote before signing." : "",
    `Buy with USDC via Jupiter; a 0.3% interface fee is included in the quote. Data as of ${String(generatedAt || "").slice(0, 10)}.`,
  ];
  return parts.filter(Boolean).join(" ");
}
