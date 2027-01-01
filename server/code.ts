// The secret code of the admin panel. It lives only in the server's settings on Render (ADMIN_CODE), never in this public repository.
import { createHash, timingSafeEqual } from "node:crypto";

const TRIES = 8, WAIT = 10 * 60_000; // wrong guesses, all players together, before nobody can try for a while
let wrong: number[] = [];
const hash = (s: string) => createHash("sha256").update(s).digest();
/** Big and small letters count the same, because the keypad in the hall only has big ones. "ok", "no", "wait" after too many wrong ones, or "off" when no proper code has been set. */
export function tryCode(given: unknown, real = process.env.ADMIN_CODE ?? "", now = Date.now()): "ok" | "no" | "wait" | "off" {
  if (real.trim().length < 8) return "off"; wrong = wrong.filter((t) => now - t < WAIT); if (wrong.length >= TRIES) return "wait";
  if (typeof given === "string" && given.length <= 200 && timingSafeEqual(hash(given.trim().toUpperCase()), hash(real.trim().toUpperCase()))) return "ok";
  wrong.push(now); return "no";
}
