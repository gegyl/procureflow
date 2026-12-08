/** Runtime values come from explicit configuration or the host's assigned URL. */
export function runtimeConfig(env: Record<string, string | undefined>) {
  const production = env.NODE_ENV === "production";
  const port = Number(env.PORT ?? 4317);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("PORT must be an integer between 1 and 65535.");
  const originUrl = new URL(
    env.APP_ORIGIN ?? env.RENDER_EXTERNAL_URL ?? `http://localhost:${port}`,
  );
  if (
    !["http:", "https:"].includes(originUrl.protocol) ||
    originUrl.pathname !== "/" ||
    originUrl.search ||
    originUrl.hash ||
    originUrl.username ||
    originUrl.password
  )
    throw new Error(
      "APP_ORIGIN must be an HTTP(S) origin without a path or credentials.",
    );
  if (
    production &&
    originUrl.protocol !== "https:" &&
    !["localhost", "127.0.0.1"].includes(originUrl.hostname)
  )
    throw new Error("Public deployments require an HTTPS APP_ORIGIN.");
  const trustProxyHops = Number(env.TRUST_PROXY_HOPS ?? 0);
  if (
    !Number.isInteger(trustProxyHops) ||
    trustProxyHops < 0 ||
    trustProxyHops > 3
  )
    throw new Error("TRUST_PROXY_HOPS must be an integer from 0 to 3.");
  return {
    production,
    port,
    origin: originUrl.origin,
    secureCookies: originUrl.protocol === "https:",
    trustProxyHops,
  };
}
