import { SESSION_COOKIE, userFromSession } from "@/lib/auth";
import { getDb, isDbConfigured } from "./db";

type SessionUser = NonNullable<Awaited<ReturnType<typeof userFromSession>>>;

/** The logged-in account that sent this request (proxy.ts already turned away everyone else). */
export async function currentUser(req: Request): Promise<SessionUser | null> {
  const cookie = (req.headers.get("cookie") ?? "")
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  return userFromSession(cookie ? decodeURIComponent(cookie.slice(SESSION_COOKIE.length + 1)) : undefined);
}

/** Start of today in Kabul (UTC+4:30). */
export function kabulDayStart(now = new Date()): Date {
  const offset = 4.5 * 3600_000;
  const day = 86400_000;
  return new Date(Math.floor((now.getTime() + offset) / day) * day - offset);
}

export async function questionsToday(id: string): Promise<number> {
  const db = await getDb();
  const [row] = await db.query<{ n: number | string }>(
    `SELECT count(*) AS n FROM user_questions WHERE username = $1 AND created_at >= $2`,
    [id, kabulDayStart().toISOString()],
  );
  return Number(row?.n ?? 0);
}

export const LIMIT_MESSAGE = (limit: number) =>
  `سهمیه امروز شما (${limit.toLocaleString("fa-AF")} سوال) تمام شد. فردا دوباره می‌توانید سوال بپرسید.`;

/**
 * Counts one AI question for this login (each device has its own count). Returns a 429 response when today's
 * limit is reached, or null to go ahead. Accounts without a limit are not
 * counted. If the count cannot be read, the question is allowed (and logged).
 */
export async function takeQuestion(user: SessionUser | null, kind: "chat" | "voice"): Promise<Response | null> {
  if (!user || user.dailyLimit === null) return null;
  if (!isDbConfigured()) {
    console.error("[quota] no database: the daily limit is not counted");
    return null;
  }
  try {
    // Write first, then look at this question's place in today's queue: questions
    // sent at the same moment cannot all slip under the limit.
    const db = await getDb();
    const [row] = await db.query<{ id: number | string }>(
      `INSERT INTO user_questions (username, kind) VALUES ($1, $2) RETURNING id`,
      [user.id, kind],
    );
    const [place] = await db.query<{ n: number | string }>(
      `SELECT count(*) AS n FROM user_questions WHERE username = $1 AND created_at >= $2 AND id <= $3`,
      [user.id, kabulDayStart().toISOString(), row.id],
    );
    if (Number(place?.n ?? 0) > user.dailyLimit) {
      await db.query(`DELETE FROM user_questions WHERE id = $1`, [row.id]);
      return Response.json(
        { error: "daily_limit", message: LIMIT_MESSAGE(user.dailyLimit), limit: user.dailyLimit, used: user.dailyLimit },
        { status: 429 },
      );
    }
    return null;
  } catch (err) {
    console.error("[quota] could not count the question", err);
    return null;
  }
}
