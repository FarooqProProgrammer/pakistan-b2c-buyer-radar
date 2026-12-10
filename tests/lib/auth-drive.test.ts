import { afterEach, describe, expect, it, vi } from "vitest";
import { isEmailAllowed, parseAllowedEmails } from "@/lib/auth-config";

vi.mock("@clerk/nextjs/server", () => ({ clerkClient: vi.fn() }));
import {
  DriveError,
  ensureAppFolder,
  hasDriveScope,
  uploadFile,
} from "@/lib/google-drive";
import { toCsv } from "@/lib/exports";

afterEach(() => vi.unstubAllGlobals());

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

describe("allowlist", () => {
  it("parses and matches case-insensitively", () => {
    const list = parseAllowedEmails(" A@x.com, b@y.com ,");
    expect(list).toEqual(["a@x.com", "b@y.com"]);
    expect(isEmailAllowed("A@X.com", list)).toBe(true);
    expect(isEmailAllowed("c@z.com", list)).toBe(false);
    expect(isEmailAllowed(null, list)).toBe(false);
    expect(isEmailAllowed("anyone@z.com", [])).toBe(true);
  });
});

describe("google drive", () => {
  it("detects the drive scope", () => {
    expect(hasDriveScope(["https://www.googleapis.com/auth/drive.file"])).toBe(true);
    expect(hasDriveScope(["email"])).toBe(false);
  });

  it("reuses an existing folder", async () => {
    const f = vi.fn().mockResolvedValue(json({ files: [{ id: "F1" }] }));
    vi.stubGlobal("fetch", f);
    expect(await ensureAppFolder("t")).toBe("F1");
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("creates the folder when missing", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(json({ files: [] }))
      .mockResolvedValueOnce(json({ id: "NEW" }));
    vi.stubGlobal("fetch", f);
    expect(await ensureAppFolder("t")).toBe("NEW");
    expect(f.mock.calls[1][1].method).toBe("POST");
  });

  it("uploads multipart into the folder", async () => {
    const f = vi.fn().mockResolvedValue(json({ id: "X", name: "a.csv" }));
    vi.stubGlobal("fetch", f);
    await uploadFile("t", "F1", "a.csv", "text/csv", "a,b");
    const [url, init] = f.mock.calls[0];
    expect(url).toContain("uploadType=multipart");
    expect(init.body).toContain('"parents":["F1"]');
    expect(init.body).toContain("a,b");
    expect(init.headers.Authorization).toBe("Bearer t");
  });

  it("maps 401 and 403", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({}, 401)));
    await expect(ensureAppFolder("t")).rejects.toMatchObject({ code: "token_expired" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({}, 403)));
    await expect(ensureAppFolder("t")).rejects.toBeInstanceOf(DriveError);
  });
});

describe("csv", () => {
  it("escapes commas, quotes and newlines", () => {
    expect(toCsv([{ a: 'x,"y"', b: null }], ["a", "b"])).toBe('a,b\n"x,""y""",');
  });
});
