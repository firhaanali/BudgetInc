import { describe, expect, it } from "vitest";
import { config } from "./proxy";

// The proxy runs (and demands a session) for every path the matcher accepts.
const protectedPath = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);

describe("proxy matcher", () => {
  it.each([
    "/locked",
    "/open",
    "/api/ingest",
    "/api/summary",
    "/api/cron/reminders",
    "/sw.js",
    "/offline.html",
    "/splash/1170x2532.png",
    "/manifest.webmanifest",
    "/icon-192.png",
    "/apple-touch-icon.png",
    "/_next/static/chunks/app.js",
  ])("leaves %s public", (path) => expect(protectedPath(path)).toBe(false));

  it.each([
    "/",
    "/transactions",
    "/transactions/1.0",
    "/rencana.x",
    "/splashx",
    "/splash/1170x2532.pngx",
    "/lockedx",
    "/open/extra",
    "/api/export",
    "/api/ingestx",
    "/atur/iphone",
  ])("requires a session for %s", (path) => expect(protectedPath(path)).toBe(true));
});
