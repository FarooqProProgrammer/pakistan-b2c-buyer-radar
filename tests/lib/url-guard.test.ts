import { describe, expect, it } from "vitest";
import { isPublicUrl } from "@/lib/url-guard";

const resolvesTo = (...addresses: string[]) => async () =>
  addresses.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));

describe("isPublicUrl", () => {
  it("accepts a public web address", async () => {
    expect(await isPublicUrl("https://daraz.pk/x", resolvesTo("104.18.1.1"))).toBe(true);
  });

  it.each([
    "http://localhost:3000/api/leads",
    "http://127.0.0.1/",
    "http://10.1.2.3/",
    "http://192.168.0.98:3101/",
    "http://169.254.169.254/latest",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "file:///etc/passwd",
    "ftp://example.com/",
    "not a url",
  ])("refuses %s", async (url) => {
    expect(await isPublicUrl(url, resolvesTo("93.184.216.34"))).toBe(false);
  });

  it("refuses a public name that resolves to a private address", async () => {
    expect(await isPublicUrl("https://evil.example/", resolvesTo("93.184.216.34", "10.0.0.5"))).toBe(false);
  });

  it("refuses a name that does not resolve", async () => {
    expect(
      await isPublicUrl("https://nothing.example/", async () => {
        throw new Error("ENOTFOUND");
      })
    ).toBe(false);
  });
});
