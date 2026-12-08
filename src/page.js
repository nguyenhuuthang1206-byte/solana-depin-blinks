// Landing page: every Solana-native DePIN token with its liquidity numbers and a link that opens
// the token's Blink (a one-tap USDC swap card) in any Blink-aware client.

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const usd = (v) => (typeof v !== "number" ? "—" : v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(0)}K` : `$${v.toFixed(2)}`);

export function pageHtml({ origin, data, feeBps }) {
  const rows = data.list.map((t) => {
    const action = `${origin}/api/actions/swap?token=${encodeURIComponent(t.symbol)}`;
    const dial = `https://dial.to/?action=${encodeURIComponent(`solana-action:${action}`)}`;
    const ratio = typeof t.liq_to_mcap === "number" ? `${(t.liq_to_mcap * 100).toFixed(2)}%` : "—";
    const thin = typeof t.liq_to_mcap === "number" && t.liq_to_mcap < 0.005;
    return `<tr>
      <td><b>${esc(t.symbol)}</b><span>${esc(t.name)}</span></td>
      <td>${esc(t.sector || "")}</td>
      <td class="n">${usd(t.market_cap)}</td>
      <td class="n">${usd(t.liquidity_usd)}</td>
      <td class="n ${thin ? "warn" : ""}">${ratio}</td>
      <td class="n">${typeof t.top10_pct === "number" ? t.top10_pct.toFixed(1) + "%" : "—"}</td>
      <td><a class="btn" href="${esc(dial)}" rel="noopener">Buy</a> <button class="copy" data-link="${esc(action)}">Copy Blink</button></td>
    </tr>`;
  }).join("");

  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Solana DePIN Blinks — buy DePIN tokens in one tap, with the liquidity in view</title>
<meta name="description" content="One-tap USDC swaps for Solana-native DePIN tokens as Solana Actions (Blinks), with DEX liquidity and holder concentration on every card.">
<link rel="icon" href="/icon.png" type="image/svg+xml">
<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;600&family=JetBrains+Mono:wght@400&display=swap" rel="stylesheet">
<style>
:root{--bg:#F3F0EA;--panel:#FBFAF7;--ink:#1F1E1D;--muted:#6B665E;--line:#D8D4CC;--accent:#B5562F;--warn:#8F5E12}
@media (prefers-color-scheme:dark){:root{--bg:#1F1E1D;--panel:#2A2826;--ink:#ECE9E2;--muted:#A9A59C;--line:#3A3733;--accent:#D98A6C;--warn:#E0B36A}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 "Be Vietnam Pro","Segoe UI",sans-serif}
.wrap{max-width:1100px;margin:0 auto;padding:0 24px}h1{font-size:36px;line-height:1.2;margin:48px 0 12px;font-weight:600}
p{color:var(--muted);max-width:720px}.panel{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:8px 0;margin:24px 0;overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:10px 16px;border-bottom:1px solid var(--line);text-align:left;white-space:nowrap}
th{font-size:12px;color:var(--muted);font-weight:600}td span{display:block;color:var(--muted);font-size:12px}.n{text-align:right;font-family:"JetBrains Mono",Consolas,monospace;font-size:13px}
.warn{color:var(--warn)}.btn{background:var(--accent);color:#fff;text-decoration:none;padding:4px 12px;border-radius:6px;font-weight:600}
@media (prefers-color-scheme:dark){.btn{color:#1F1E1D}}
.copy{background:none;border:1px solid var(--line);color:var(--ink);border-radius:6px;padding:3px 10px;font:inherit;font-size:13px;cursor:pointer}
code{font-family:"JetBrains Mono",Consolas,monospace;font-size:13px}footer{color:var(--muted);font-size:13px;padding:24px 0;border-top:1px solid var(--line)}
@media (max-width:560px){.wrap{padding:0 16px}h1{font-size:28px;margin-top:32px}th,td{padding:8px}}
</style></head><body><main class="wrap">
<h1>Buy Solana DePIN tokens in one tap — with the liquidity in view.</h1>
<p>Each token below is a Solana Action (Blink): paste its link in a post and readers can swap USDC for the token right
from the feed. Every card shows how much DEX liquidity backs the token and how much sits in the top 10 wallets, so a
thin market is visible before anyone signs. Swaps route through Jupiter and include a ${(feeBps / 100).toFixed(1)}% interface fee.</p>
<div class="panel"><table>
<thead><tr><th>Token</th><th>Sector</th><th class="n">Market cap</th><th class="n">DEX liquidity</th><th class="n">Liq / mcap</th><th class="n">Top 10</th><th></th></tr></thead>
<tbody>${rows || `<tr><td colspan="7">Token data is loading slowly — refresh in a minute.</td></tr>`}</tbody></table></div>
<p>Developers: the Action endpoint is <code>${esc(origin)}/api/actions/swap?token=SYMBOL</code>; <code>/actions.json</code> maps
<code>/buy/SYMBOL</code> to it. Data from the daily <a href="https://nguyenhuuthang1206-byte.github.io/solana-depin-pulse/">Solana DePIN Pulse</a> snapshot${data.generatedAt ? ` (${esc(String(data.generatedAt).slice(0, 10))})` : ""}.</p>
<footer>Open source · <a href="https://github.com/nguyenhuuthang1206-byte/solana-depin-blinks">GitHub</a> · Not financial advice. Your wallet signs every transaction.</footer>
</main>
<script>
document.querySelectorAll(".copy").forEach(function(b){b.addEventListener("click",function(){
  var link="solana-action:"+b.dataset.link;
  (navigator.clipboard?navigator.clipboard.writeText(link):Promise.reject()).then(function(){b.textContent="Copied";setTimeout(function(){b.textContent="Copy Blink"},1500)}).catch(function(){prompt("Blink link",link)});
});});
</script></body></html>`;
}
