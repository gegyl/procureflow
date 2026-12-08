import { describe, it, expect } from "vitest";
import { runtimeConfig } from "../server/src/runtime.js";
describe("public hosting configuration", () => {
  it("uses Render assigned HTTPS origin without hardcoding its slug", () =>
    expect(
      runtimeConfig({
        NODE_ENV: "production",
        PORT: "10000",
        RENDER_EXTERNAL_URL: "https://procureflow-example.onrender.com",
      }),
    ).toMatchObject({
      origin: "https://procureflow-example.onrender.com",
      port: 10000,
      secureCookies: true,
    }));
  it("prefers an explicitly configured custom origin", () =>
    expect(
      runtimeConfig({
        NODE_ENV: "production",
        APP_ORIGIN: "https://demo.example.com",
        RENDER_EXTERNAL_URL: "https://fallback.onrender.com",
      }).origin,
    ).toBe("https://demo.example.com"));
  it("rejects insecure public origins and origins containing paths", () => {
    expect(() =>
      runtimeConfig({
        NODE_ENV: "production",
        APP_ORIGIN: "http://demo.example.com",
      }),
    ).toThrow();
    expect(() =>
      runtimeConfig({ APP_ORIGIN: "https://demo.example.com/path" }),
    ).toThrow();
  });
  it("keeps local previews working without secure cookies", () =>
    expect(runtimeConfig({ PORT: "4318" })).toMatchObject({
      origin: "http://localhost:4318",
      secureCookies: false,
      trustProxyHops: 0,
    }));
  it("only trusts an explicitly bounded number of proxy hops", () => {
    expect(runtimeConfig({ TRUST_PROXY_HOPS: "1" }).trustProxyHops).toBe(1);
    for (const bad of ["true", "-1", "999", "1.5"])
      expect(() => runtimeConfig({ TRUST_PROXY_HOPS: bad })).toThrow();
  });
  it("rejects an invalid port instead of starting an inaccessible service", () => {
    for (const bad of ["0", "-1", "abc", "65536"])
      expect(() => runtimeConfig({ PORT: bad })).toThrow();
  });
});
