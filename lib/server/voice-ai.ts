import type Anthropic from "@anthropic-ai/sdk";
import { LIGHT_MODEL } from "@/lib/models";
import { voiceTeacherPrompt } from "@/lib/prompts/voice-teacher";
import type { Teacher } from "@/lib/teachers";

/**
 * Which AI answers in a voice lesson, and how it is asked. Voice needs both a
 * good teacher and a fast first word, so it has its own models:
 * - strong (default): Claude Sonnet 5.6 at low effort
 * - VOICE_MODEL=light: the cheapest model, as in the first versions
 */

const STRONG = "claude-sonnet-5-6";

export function voiceModel(): string {
  return process.env.VOICE_MODEL?.trim() === "light" ? LIGHT_MODEL : STRONG;
}

type Params = Omit<Anthropic.Beta.Messages.MessageCreateParamsStreaming, "stream">;
export type VoiceMessage = { role: "user" | "assistant"; content: string };

export function voiceRequest(model: string, teacher: Teacher, messages: VoiceMessage[]): Params {
  const base: Params = {
    model,
    max_tokens: 900,
    // The instructions have their own cache point, so every lesson with this teacher shares them.
    system: [{ type: "text", text: voiceTeacherPrompt(teacher), cache_control: { type: "ephemeral" } }],
    messages,
    cache_control: { type: "ephemeral" },
  };
  if (model === LIGHT_MODEL) return base;
  return {
    ...base,
    max_tokens: 3000, // room for the short thinking before the answer
    output_config: { effort: "low" },
    // A question refused by mistake is answered by another model instead of silence.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  };
}
