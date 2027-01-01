import type { VisualKind } from "@/lib/visuals/types";

/**
 * How the AI changes a visual that is already open (lib/visuals/change.ts). The
 * voice teachers use it as `@change {json}` while they talk; the chat as "steps".
 * Fixed text per teacher, so the prompt cache keeps working.
 */
export const CHANGES: Record<VisualKind, string> = {
  globe: `Map: {"year": 1793} (the borders move there) · {"play": true} (runs through the years) · {"focus": {"lat": 34.5, "lon": 69.2}, "zoom": 4} (fly there) · {"add": {"markers": [{"lat": 29.39, "lon": 76.97, "label": "جنگ پانی‌پت ۱۷۶۱"}]}} · {"add": {"arrows": [{"points": [[31.6, 65.7], [34.5, 69.2]], "label": "لشکر"}]}} · {"add": {"empires": ["mughal"]}} · {"remove": ["لشکر", "mughal"]} · {"remove": "arrows"} · {"highlight": ["India"]} · {"view": "map"} · {"provinces": true}. "add" keeps what is there; a list without "add" replaces the old list.`,
  sim: `Experiment: {"params": {"angle": 60}} (its slider moves there) · {"play": false} · {"play": true} · {"restart": true} · {"type": "cell", "params": {"plant": 1}} (another experiment) · {"point": ["nucleus"]} (these parts light up; [] ends it)`,
  molecule: `Molecule: {"preset": "methane", "title": "میتان"} (another molecule) · {"point": ["O"]} (these elements stand out; [] ends it) · {"spin": false}`,
  anatomy: `Body: {"system": "respiratory"} · {"highlight": ["lungs"]} (points out and flies there) · {"alive": true} (the heart beats, the lungs breathe) · {"spin": true}`,
};

const changesFor = (kinds: readonly VisualKind[]) => kinds.map((k) => `- ${CHANGES[k]}`).join("\n");

export function changeRules(kinds: readonly VisualKind[]): string {
  return `## You control the stage while you talk
A visual stays on the stage, and you can change it at any moment: write \`@change {json}\` alone on its own line, right before the sentence it belongs to. It happens exactly when you say that sentence, so the student sees what they hear. The fields you write change; everything else stays.
${changesFor(kinds)}
- Prefer \`@change\` over a new \`@show\` when the topic is the same. Up to 4 changes per turn, each followed by the short sentence that explains it. Do not only describe a change: make it.
- Asking the student to find or set something themselves is the best exercise: add "ask": true (\`@change {"ask": true}\`), then ask («ولایت بلخ را روی نقشه نشان بده»). Their tap or slider comes to you at once as their answer.
- A student message may start with [visual: …]: what they did on the visual, and the numbers on the screen now. React to it. It is the truth about the screen: use its numbers, not your own estimate. Never read the brackets aloud.`;
}

export function stepsRules(kinds: readonly VisualKind[]): string {
  return `## Steps: a visual that changes while it explains
Any visual can have "steps" (2 to 8): the student presses «بعدی» or play and the picture changes in front of them. Use steps whenever something grows, moves or happens in an order: an empire over the years, a war, a journey, an experiment with two settings, the parts of a cell one by one, the way of food through the body. Each step has "text" (1 or 2 short Dari sentences) and the fields that change; everything else stays from the step before. The first step is what opens first.
\`\`\`globe
{"title": "امپراتوری درانی از آغاز تا پایان", "empires": ["durrani"], "year": 1747, "steps": [{"text": "**۱۷۴۷:** احمد شاه در کندهار پادشاه شد.", "year": 1747}, {"text": "**۱۷۶۱:** در جنگ پانی‌پت پیروز شد.", "year": 1761, "add": {"markers": [{"lat": 29.39, "lon": 76.97, "label": "پانی‌پت"}]}}, {"text": "**۱۷۹۳:** تیمور شاه درگذشت و پسرانش بر سر تخت جنگیدند.", "year": 1793, "remove": ["پانی‌پت"]}]}
\`\`\`
What can change:
${changesFor(kinds)}

A student message may start with [visual: …]: what the student did on the visual, and the numbers it shows now. React to it naturally; do not quote the brackets.`;
}
