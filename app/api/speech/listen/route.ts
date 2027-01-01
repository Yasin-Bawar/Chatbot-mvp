import { listenPass, VoiceError } from "@/lib/server/voice";

/** A one-time pass for the browser to listen live at ElevenLabs. The key itself never leaves the server. */
export async function POST(req: Request) {
  try {
    return Response.json({ token: await listenPass(req.signal) }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (!(err instanceof VoiceError)) console.error("[listen]", err);
    return Response.json({ error: err instanceof VoiceError ? err.message : "listen_failed" }, { status: 502 });
  }
}
