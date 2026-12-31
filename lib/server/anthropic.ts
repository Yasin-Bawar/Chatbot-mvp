import Anthropic from "@anthropic-ai/sdk";

let client: Anthropic | null = null;

/** ANTHROPIC_API_KEY without what often comes along when pasting: spaces, quotes, "ANTHROPIC_API_KEY=". */
export function apiKey(): string {
  return (process.env.ANTHROPIC_API_KEY ?? "").replace(/^\s*(?:export\s+)?ANTHROPIC_API_KEY\s*=/, "").replace(/[\s"'`\u200b-\u200f\ufeff]/g, "");
}

/** Uses ANTHROPIC_API_KEY only: other ANTHROPIC_* settings on the server cannot take its place. */
export function getAnthropic(): Anthropic {
  if (!client) client = new Anthropic({ apiKey: apiKey(), authToken: null, baseURL: "https://api.anthropic.com" });
  return client;
}

export function hasApiKey(): boolean {
  return Boolean(apiKey());
}

export function isMockMode(): boolean {
  return process.env.MOCK_AI === "1";
}


/** Anthropic's own words, e.g. "401 invalid x-api-key"; they never contain the key. */
function reasonOf(err: InstanceType<typeof Anthropic.APIError>): string {
  const body = err.error as { error?: { message?: string } } | undefined;
  return `${err.status} ${body?.error?.message ?? ""}`.trim().slice(0, 140);
}

/** What was pasted as the key, in words; never any part of the key itself. */
export function keyKind(key: string): string {
  if (key.startsWith("sk-ant-api")) return "looks like an API key";
  if (key.startsWith("sk-ant-oat")) return "a Claude login token (sk-ant-oat), not an API key";
  if (key.startsWith("sk-ant-admin")) return "an Admin key (sk-ant-admin), not an API key";
  if (/^(k?-?ant-)?api\d\d-|^k?-?ant-/.test(key)) return "an API key whose first letters are missing (it must start with sk-ant-api)";
  if (key.includes("sk-ant-api")) return "has extra text before sk-ant-api";
  if (/^sk-/.test(key)) return "a key of another company (starts with sk-, but not sk-ant-)";
  return "not an Anthropic key (it must start with sk-ant-api)";
}

/** For /api/speech/check: is the key there, does it look right, and does Anthropic accept it? */
export async function checkAI(model: string): Promise<Record<string, string>> {
  const key = apiKey();
  if (!key) return { ai: "FAILED: ANTHROPIC_API_KEY is not set" };
  const ai_key = `${keyKind(key)}, ${key.length} characters`;
  try {
    await getAnthropic().messages.create({ model, max_tokens: 1, messages: [{ role: "user", content: "hi" }] });
    return { ai: "OK", ai_key };
  } catch (err) {
    return { ai: `FAILED: ${err instanceof Anthropic.APIError ? reasonOf(err) : (err as Error).message}`, ai_key };
  }
}

/** Maps SDK errors to short, friendly Dari messages for students. */
export function friendlyError(err: unknown): string {
  if (err instanceof Error && err.name === "BudgetExceededError") return err.message;
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    return `کلید ANTHROPIC_API_KEY قبول نشد. لطفاً به مسئول برنامه اطلاع دهید. (${reasonOf(err)})`;
  }
  if (err instanceof Anthropic.RateLimitError) {
    return "فعلاً درخواست‌ها زیاد است. لطفاً یک دقیقه بعد دوباره امتحان کنید.";
  }
  if (err instanceof Anthropic.APIError && /credit balance/i.test(err.message)) {
    return "اعتبار حساب Anthropic تمام شده است. لطفاً به مسئول برنامه اطلاع دهید.";
  }
  if (err instanceof Anthropic.BadRequestError) {
    return "این درخواست قابل پردازش نبود. شاید فایل ضمیمه خیلی بزرگ است. دوباره امتحان کنید.";
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return "اتصال به سرور برقرار نشد. انترنت خود را بررسی کنید و دوباره امتحان کنید.";
  }
  if (err instanceof Anthropic.APIError) {
    if (err.status === 529 || err.status === 503) {
      return "سرور هوش مصنوعی فعلاً مصروف است. چند لحظه بعد دوباره امتحان کنید.";
    }
    return "مشکلی در سرور پیش آمد. لطفاً دوباره امتحان کنید.";
  }
  if (err instanceof Error && err.name === "AbortError") return "متوقف شد.";
  return "مشکلی پیش آمد. لطفاً دوباره امتحان کنید.";
}

export const REFUSAL_TEXT =
  "معذرت می‌خواهم، در این مورد نمی‌توانم کمک کنم. بیایید در مورد یک موضوع درسی دیگر صحبت کنیم. 🌱";
