import { addPlaces, buildSeed, DB_VERSION } from "@/data/seed";
import type { DB } from "@/lib/types";

/**
 * Storage adapter for the test version: one JSON document in localStorage,
 * with live sync across tabs. Only src/lib/db may import this file.
 * Replace this file and index.ts with Supabase calls later.
 */

const KEY = "bbm-attendance:db:v1";
const CHANNEL = "bbm-attendance";

const listeners = new Set<() => void>();
let channel: BroadcastChannel | null = null;
let wired = false;

const emit = () => listeners.forEach((fn) => fn());

function wire() {
  if (wired || typeof window === "undefined") return;
  wired = true;
  if ("BroadcastChannel" in window) {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = emit;
  }
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) emit();
  });
}

export function readDB(): DB {
  wire();
  const raw = window.localStorage.getItem(KEY);
  if (raw) {
    try {
      const db = JSON.parse(raw) as DB;
      if (db.version === DB_VERSION) return db;
      if (db.version === 1) {
        // Version 2 added locations. Everything already saved is kept.
        const next = { ...addPlaces(db), version: DB_VERSION };
        window.localStorage.setItem(KEY, JSON.stringify(next));
        return next;
      }
    } catch {
      // fall through and reseed
    }
  }
  const fresh = buildSeed();
  window.localStorage.setItem(KEY, JSON.stringify(fresh));
  return fresh;
}

export function writeDB(db: DB) {
  wire();
  window.localStorage.setItem(KEY, JSON.stringify(db));
  emit();
  channel?.postMessage("changed");
}

export function subscribe(fn: () => void) {
  wire();
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/* Gifts already opened on this device. Kept apart from the data, so a demo reset does not bring them back. */
const GIFTS = "bbm-attendance:gifts-opened";

export function readOpenedGifts(): string[] {
  try {
    const ids = JSON.parse(window.localStorage.getItem(GIFTS) ?? "[]");
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

export function writeOpenedGift(userId: string) {
  window.localStorage.setItem(GIFTS, JSON.stringify([...new Set([...readOpenedGifts(), userId])]));
}
