// The secret code of the admin panel. A proper one lives only in the server's settings on Render (ADMIN_CODE), never in this public repository.
import { createHash, timingSafeEqual } from "node:crypto";

const TRIES = 8, WAIT = 10 * 60_000; // wrong guesses, all players together, before nobody can try for a while
let wrong: number[] = [];
/** Gus's easy code for now, scrambled so it can't simply be read here. It is short, so anyone who really wants to can work it out: setting ADMIN_CODE replaces it. */
const EASY = "9b38b077318e07db363877bcfd91acdfda7a44036eb968ac0b0486293fbc743e";
const hash = (s: string) => createHash("sha256").update(s).digest();
/** Big and small letters count the same, because the keypad in the hall only has big ones. "ok", "no", "wait" after too many wrong ones, or "off" when the one that was set is too short. */
export function tryCode(given: unknown, real = process.env.ADMIN_CODE ?? "", now = Date.now()): "ok" | "no" | "wait" | "off" {
  const own = real.trim(); if (own && own.length < 8) return "off"; wrong = wrong.filter((t) => now - t < WAIT); if (wrong.length >= TRIES) return "wait";
  if (typeof given === "string" && given.length <= 200 && timingSafeEqual(hash(given.trim().toUpperCase()), own ? hash(own.toUpperCase()) : Buffer.from(EASY, "hex"))) return "ok";
  wrong.push(now); return "no";
}
