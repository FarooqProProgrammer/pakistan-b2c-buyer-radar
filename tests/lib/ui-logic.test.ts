import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { highlightIntent } from "@/lib/highlight";
import { shortcutFor } from "@/lib/shortcuts";
import { SECTIONS, sectionFor } from "@/lib/nav";

const marked = (t: string) => highlightIntent(t).filter((s) => s.mark).map((s) => s.text);

describe("highlightIntent", () => {
  it("marks buying phrases in English and Roman Urdu without losing text", () => {
    const t = "Bhai koi dukaan batao, iPhone chahiye. Budget 1.2 lakh. Where can I buy?";
    expect(highlightIntent(t).map((s) => s.text).join("")).toBe(t);
    expect(marked(t)).toEqual(["koi dukaan batao", "chahiye", "Budget 1.2 lakh", "Where can I buy"]);
  });
  it("marks nothing in plain text or an empty string", () => {
    expect(marked("Nice weather today")).toEqual([]);
    expect(highlightIntent("")).toEqual([]);
  });
});

describe("shortcutFor", () => {
  const key = (k: string, extra = {}) => shortcutFor({ key: k, ...extra });
  it("maps keys to actions", () => {
    expect(["j", "k", "Enter", "w", "c", "d", "b", "/", "?"].map((k) => key(k))).toEqual(
      ["next", "prev", "open", "whatsapp", "copy", "dismiss", "notBuyer", "search", "help"]
    );
  });
  it("does nothing while typing, with modifiers, on repeat, or on a focused control", () => {
    for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) expect(key("d", { target: { tagName } })).toBeNull();
    expect(key("d", { target: { tagName: "DIV", isContentEditable: true } })).toBeNull();
    expect(key("Enter", { target: { tagName: "BUTTON" } })).toBeNull();
    for (const m of ["ctrlKey", "metaKey", "altKey", "repeat"]) expect(key("c", { [m]: true })).toBeNull();
    expect(key("x")).toBeNull();
  });
});

describe("navigation", () => {
  it("has five sections and every app page belongs to one", () => {
    expect(SECTIONS.map((s) => s.label)).toEqual(["Leads", "Searches", "Outreach", "Reports", "Settings"]);
    const appDir = path.resolve(__dirname, "../../src/app");
    const skip = ["(marketing)", "api", "sign-in", "sign-up", "access-denied", "leads"];
    const routes = fs
      .readdirSync(appDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !skip.includes(d.name))
      .map((d) => `/${d.name}`);
    for (const r of ["/", ...routes]) expect(sectionFor(r)?.items.map((i) => i.href), r).toContain(r);
    expect(sectionFor("/leads/12")?.label).toBe("Leads");
  });
});
