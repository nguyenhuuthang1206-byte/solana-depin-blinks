// Jupiter swap building for the Blink: USDC in, a Solana DePIN token out.
// The interface fee (platformFeeBps) is taken in USDC and paid to FEE_ACCOUNT, the fee wallet's USDC token account.

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const JUP_BASE = "https://lite-api.jup.ag/swap/v1";
export const MAX_USDC = 5000;
export const MIN_USDC = 1;

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export class InputError extends Error {}
export class UpstreamError extends Error {}

export function isPubkey(s) {
  return typeof s === "string" && BASE58.test(s);
}

export function parseAmount(raw) {
  const n = Number(String(raw ?? "").replace(",", "."));
  if (!Number.isFinite(n) || n < MIN_USDC || n > MAX_USDC) {
    throw new InputError(`Amount must be between ${MIN_USDC} and ${MAX_USDC} USDC.`);
  }
  return Math.round(n * 100) / 100;
}

export function toAtomic(usdc) {
  return String(Math.round(usdc * 1e6)); // USDC has 6 decimals
}

export function quoteUrl({ outputMint, usdc, feeBps, slippageBps = 100 }) {
  const q = new URLSearchParams({
    inputMint: USDC_MINT,
    outputMint,
    amount: toAtomic(usdc),
    slippageBps: String(slippageBps),
    platformFeeBps: String(feeBps),
  });
  return `${JUP_BASE}/quote?${q}`;
}

async function jup(fetcher, url, init) {
  let res;
  try {
    res = await fetcher(url, { ...init, signal: AbortSignal.timeout(10000) });
  } catch (e) {
    throw new UpstreamError(`Jupiter did not answer (${e.message})`);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    throw new UpstreamError(body.error || `Jupiter returned HTTP ${res.status}`);
  }
  return body;
}

/**
 * Quote USDC -> token and build a versioned swap transaction for `account`.
 * Returns { transaction (base64), outAmount, priceImpactPct, platformFee }.
 */
export async function buildSwap({ account, outputMint, usdc, feeBps, feeAccount, fetcher = fetch }) {
  if (!isPubkey(account)) throw new InputError("A valid Solana account is required.");
  if (!isPubkey(outputMint)) throw new InputError("Unknown token.");
  const quote = await jup(fetcher, quoteUrl({ outputMint, usdc, feeBps }));
  const swap = await jup(fetcher, `${JUP_BASE}/swap`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      quoteResponse: quote,
      userPublicKey: account,
      feeAccount,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: "auto",
    }),
  });
  if (!swap.swapTransaction) throw new UpstreamError("Jupiter returned no transaction.");
  return {
    transaction: swap.swapTransaction,
    outAmount: quote.outAmount,
    priceImpactPct: Number(quote.priceImpactPct || 0),
    platformFee: quote.platformFee || null,
  };
}
