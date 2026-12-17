import { NextResponse, type NextRequest } from "next/server";
import { getPaymentProvider } from "@/lib/payments";
import { processPaymentEvent } from "@/lib/payments/process-event";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED = new Set(["mock", "paymob"]);

export async function POST(request: NextRequest, ctx: RouteContext<"/api/webhooks/payments/[provider]">) {
  const { provider: name } = await ctx.params;
  if (!ALLOWED.has(name)) return NextResponse.json({ error: "unknown provider" }, { status: 404 });

  const rawBody = await request.text();
  if (rawBody.length > 256_000) return NextResponse.json({ error: "payload too large" }, { status: 413 });

  let provider;
  try {
    provider = getPaymentProvider(name);
  } catch {
    return NextResponse.json({ error: "provider not configured" }, { status: 503 });
  }

  try {
    const event = await provider.verifyWebhook({ headers: request.headers, rawBody, url: new URL(request.url) });
    const result = await processPaymentEvent(name, event);
    return new NextResponse(result.body, { status: result.status });
  } catch (err) {
    console.error("[webhook]", name, err);
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
}
