import { connection } from "next/server";
import { checkAI } from "@/lib/server/anthropic";
import { checkVoice } from "@/lib/server/voice";
import { voiceModel } from "@/lib/server/voice-ai";

/** Open /api/speech/check in the browser to see whether the AI and voice keys work (and why not). */
export async function GET() {
  await connection();
  return Response.json({ ...(await checkAI(voiceModel())), ...(await checkVoice()) }, { headers: { "Cache-Control": "no-store" } });
}
