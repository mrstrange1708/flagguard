import { flagsmithClient, handleChange, loadRules, verifySignature, webhookPayload } from "flagguard";

// Flagsmith calls this on every flag change (environment webhook, FLAG_UPDATED).
export async function POST(request: Request) {
  const raw = await request.text();
  const secret = process.env.FLAGSMITH_WEBHOOK_SECRET;
  if (!secret || !verifySignature(raw, request.headers.get("x-flagsmith-signature"), secret)) {
    return Response.json({ error: "invalid signature" }, { status: 401 });
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return Response.json({ error: "body is not JSON" }, { status: 400 });
  }
  const payload = webhookPayload.safeParse(json);
  if (!payload.success) return Response.json({ error: payload.error.issues }, { status: 400 });

  try {
    const event = await handleChange(payload.data, { rules: loadRules(), flagsmith: flagsmithClient() });
    return Response.json({ event });
  } catch (error) {
    // Flagsmith does not retry webhooks, so log loudly; `flagguard check` in CI is the safety net.
    console.error("[flagguard] failed to handle change:", error);
    return Response.json({ error: String(error) }, { status: 500 });
  }
}
