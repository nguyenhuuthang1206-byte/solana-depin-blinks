import { ACTIONS_CORS_HEADERS, BLOCKCHAIN_IDS } from "@solana/actions";
import { buildSwap, InputError, isPubkey, parseAmount, UpstreamError, USDC_MINT } from "./swap.js";
import { describe, findToken, loadTokens } from "./tokens.js";
import { pageHtml } from "./page.js";

const DEFAULTS = {
  SNAPSHOT_URL: "https://nguyenhuuthang1206-byte.github.io/solana-depin-pulse/data/latest.json",
  FEE_BPS: "30",
  // USDC token account of the fee wallet 9vukPnZVjyGdqxM3779QQh4AcGhC99oPsLhfg77gJW2Q
  FEE_ACCOUNT: "2JLDWSNbnUdAJ73AdiHBzMDadznn2EVnHhSbyCbd8cpv",
  ICON_URL: "",
};

const HEADERS = {
  ...ACTIONS_CORS_HEADERS,
  "X-Action-Version": "2.4",
  "X-Blockchain-Ids": BLOCKCHAIN_IDS.mainnet,
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS });
const fail = (message, status = 400) => json({ message }, status);

function actionMeta(token, origin, generatedAt, env) {
  const base = `${origin}/api/actions/swap?token=${encodeURIComponent(token.symbol)}`;
  return {
    type: "action",
    icon: token.image || env.ICON_URL || `${origin}/icon.png`,
    title: `Buy ${token.symbol} with USDC`,
    description: describe(token, generatedAt),
    label: `Buy ${token.symbol}`,
    links: {
      actions: [
        { type: "transaction", label: "$10", href: `${base}&amount=10` },
        { type: "transaction", label: "$50", href: `${base}&amount=50` },
        { type: "transaction", label: "$100", href: `${base}&amount=100` },
        {
          type: "transaction",
          label: `Buy ${token.symbol}`,
          href: `${base}&amount={amount}`,
          parameters: [{ name: "amount", label: "USDC amount (1–5000)", type: "number", required: true, min: 1, max: 5000 }],
        },
      ],
    },
  };
}

export function createApp(overrides = {}) {
  const fetcher = overrides.fetcher || fetch;

  return {
    async fetch(request, workerEnv = {}) {
      const env = { ...DEFAULTS, ...workerEnv, ...(overrides.env || {}) };
      const url = new URL(request.url);
      const origin = url.origin;

      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: HEADERS });

      try {
        if (url.pathname === "/actions.json") {
          return json({ rules: [{ pathPattern: "/api/actions/**", apiPath: "/api/actions/**" }, { pathPattern: "/buy/*", apiPath: "/api/actions/swap?token=*" }] });
        }

        if (url.pathname === "/api/actions/swap") {
          const data = await loadTokens(env.SNAPSHOT_URL, fetcher);
          const token = findToken(data, url.searchParams.get("token") || "GRASS");
          if (!token) return fail("Unknown token. Try RENDER, GRASS, HNT, IO or another Solana-native DePIN symbol.", 404);

          if (request.method === "GET") return json(actionMeta(token, origin, data.generatedAt, env));

          if (request.method === "POST") {
            const len = Number(request.headers.get("content-length") || 0);
            if (len > 4096) return fail("Request body too large.", 413);
            const body = await request.json().catch(() => null);
            if (!body || !isPubkey(body.account)) return fail("Missing or invalid 'account'.");
            const usdc = parseAmount(url.searchParams.get("amount"));
            const swap = await buildSwap({
              account: body.account,
              outputMint: token.mint,
              usdc,
              feeBps: Number(env.FEE_BPS),
              feeAccount: env.FEE_ACCOUNT,
              fetcher,
            });
            const thin = typeof token.liq_to_mcap === "number" && token.liq_to_mcap < 0.005;
            return json({
              type: "transaction",
              transaction: swap.transaction,
              message: `Swapping ${usdc} USDC for ${token.symbol} via Jupiter (price impact ${(swap.priceImpactPct * 100).toFixed(2)}%).` +
                (thin ? " Thin liquidity: review the received amount in your wallet before signing." : ""),
            });
          }
          return fail("Method not allowed.", 405);
        }

        if (url.pathname === "/api/tokens") {
          const data = await loadTokens(env.SNAPSHOT_URL, fetcher);
          return json({
            generated_at: data.generatedAt,
            tokens: data.list.map((t) => ({ symbol: t.symbol, name: t.name, mint: t.mint, sector: t.sector, liq_to_mcap: t.liq_to_mcap, blink: `${origin}/api/actions/swap?token=${t.symbol}` })),
          });
        }

        if (url.pathname === "/" || url.pathname === "/index.html") {
          const data = await loadTokens(env.SNAPSHOT_URL, fetcher).catch(() => ({ list: [], generatedAt: null }));
          return new Response(pageHtml({ origin, data, feeBps: Number(env.FEE_BPS), feeAccount: env.FEE_ACCOUNT, usdcMint: USDC_MINT }), {
            headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" },
          });
        }

        if (url.pathname === "/icon.png" || url.pathname === "/favicon.ico") {
          return new Response(ICON_SVG, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" } });
        }

        return fail("Not found.", 404);
      } catch (err) {
        if (err instanceof InputError) return fail(err.message, 400);
        if (err instanceof UpstreamError) return fail(err.message, 502);
        return fail("Something went wrong, please try again.", 500);
      }
    },
  };
}

const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#1F1E1D"/><path d="M14 40l10-12 8 7 18-19" fill="none" stroke="#D98A6C" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export default createApp();
