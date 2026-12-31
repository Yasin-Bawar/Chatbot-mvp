/**
 * Login for the whole website. There are no roles: everyone is a student and
 * uses the same login (`student`). Set STUDENT_PASSWORD in the environment for
 * any site real students use; the password below is public.
 *
 * School books are added by whoever runs the site: only when ADMIN_PASSWORD is
 * set can `admin` log in, and only that login opens the library.
 *
 * The session cookie is "<username>~<device>.<signature>". Each login gets its
 * own random device id, so students who share the login each have their own
 * daily questions. Changing a password logs its users out. Uses Web Crypto
 * only, so it runs in proxy.ts as well as in route handlers.
 */

export const SESSION_COOKIE = "hs_session";
export const SESSION_DAYS = 30;

type Env = Record<string, string | undefined>;

export type AppUser = {
  username: string;
  /** Shown in the menu. */
  name: string;
  /** AI questions per day (chat and voice lessons together); null = no limit. */
  dailyLimit: number | null;
  /** May open the library and add or delete books. */
  managesBooks: boolean;
};

type Account = AppUser & { password: string };

function accounts(env: Env): Account[] {
  const student: Account = {
    username: "student",
    password: env.STUDENT_PASSWORD?.trim() || "12345678",
    name: "شاگرد",
    // No limit while testing; STUDENT_DAILY_LIMIT=20 brings one back.
    dailyLimit: Number(env.STUDENT_DAILY_LIMIT) > 0 ? Number(env.STUDENT_DAILY_LIMIT) : null,
    managesBooks: false,
  };
  const owner = env.ADMIN_PASSWORD?.trim();
  return owner ? [student, { username: "admin", password: owner, name: "مسئول سایت", dailyLimit: null, managesBooks: true }] : [student];
}

const publicUser = ({ password: _password, ...user }: Account): AppUser => user;

export function canUseLibrary(user: AppUser | null): boolean {
  return user?.managesBooks === true;
}

function secret(env: Env): string {
  // AUTH_SECRET is optional; without it the passwords themselves are the key material.
  return env.AUTH_SECRET?.trim() || `cheragh:v3:${accounts(env).map((a) => a.password).join("|")}`;
}

async function hmac(key: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time string comparison. */
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const findAccount = (username: string, env: Env) => accounts(env).find((a) => a.username === username.trim().toLowerCase());

/** The account for this username and password, or null. */
export function checkLogin(username: string, password: string, env: Env = process.env): AppUser | null {
  const account = findAccount(username, env);
  if (!account || !same(account.password, password)) return null;
  return publicUser(account);
}

/** Cookie value for a new login as `username`. */
export async function sessionFor(username: string, env: Env = process.env, device: string = crypto.randomUUID()): Promise<string> {
  const account = findAccount(username, env);
  if (!account) throw new Error(`unknown account ${username}`);
  const id = `${account.username}~${device}`;
  return `${id}.${await hmac(secret(env), `session:v3:${id}:${account.password}`)}`;
}

/** Whose cookie this is, or null if it is missing, forged or out of date. `id` is unique per login. */
export async function userFromSession(cookie: string | undefined, env: Env = process.env): Promise<(AppUser & { id: string }) | null> {
  if (!cookie) return null;
  const id = cookie.split(".")[0] ?? "";
  const [username, device] = id.split("~");
  if (!device) return null;
  const account = findAccount(username, env);
  if (!account) return null;
  return same(cookie, await sessionFor(account.username, env, device)) ? { ...publicUser(account), id } : null;
}
