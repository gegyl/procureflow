import express from "express";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createApp } from "./app.js";
import { runtimeConfig } from "./runtime.js";
import { createDatabase } from "./db.js";
export async function startServer(url: string) {
  const { production, port, origin, secureCookies, trustProxyHops } =
    runtimeConfig(process.env);
  const db = createDatabase(url);
  const app = createApp(db, {
    origin,
    secureCookies,
    trustProxyHops,
    demoMode: process.env.DEMO_MODE !== "false",
    production,
    startLimit: production ? 5 : Number(process.env.DEMO_START_LIMIT ?? 5),
    writeLimit: production ? 30 : Number(process.env.DEMO_WRITE_LIMIT ?? 30),
  });
  let closeVite = async () => {};
  if (production) {
    app.use(express.static(resolve("dist/client")));
    app.get("/{*path}", (_req, res) =>
      res.sendFile(resolve("dist/client/index.html")),
    );
  } else {
    const { createServer } = await import("vite");
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    closeVite = () => vite.close();
  }
  const server = app.listen(port, production ? "0.0.0.0" : "127.0.0.1", () =>
    console.info(`ProcureFlow ready at http://localhost:${port}`),
  );
  return {
    close: async () => {
      await new Promise<void>((resolve, reject) =>
        server.close((e) => (e ? reject(e) : resolve())),
      );
      await closeVite();
      await db.$disconnect();
    },
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (!process.env.DATABASE_URL)
    throw new Error("Set DATABASE_URL before starting the server.");
  const server = await startServer(process.env.DATABASE_URL);
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => {
      void server.close().then(() => process.exit(0));
    });
}
