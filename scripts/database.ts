import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
export async function startDatabase(mode: "dev" | "test") {
  const port = mode === "test" ? 55439 : 55438;
  const databaseDir = resolve(".data", mode);
  const pg = new EmbeddedPostgres({
    databaseDir,
    port,
    user: "procureflow",
    password: "local_demo_only",
    persistent: true,
    initdbFlags: ["--locale=C", "--encoding=UTF8"],
    autoRehydrateSymlinks: true,
    postgresFlags: ["-h", "127.0.0.1", "-k", resolve(".data")],
    onLog: () => {},
    onError: () => {},
  });
  if (!existsSync(resolve(databaseDir, "PG_VERSION"))) await pg.initialise();
  await pg.start();
  const client = pg.getPgClient();
  await client.connect();
  const name = mode === "test" ? "procureflow_test" : "procureflow";
  const found = await client.query(
    "SELECT 1 FROM pg_database WHERE datname=$1",
    [name],
  );
  await client.end();
  if (!found.rowCount) await pg.createDatabase(name);
  const url = `postgresql://procureflow:local_demo_only@127.0.0.1:${port}/${name}`;
  return { url, stop: () => pg.stop() };
}
export function migrate(url: string) {
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    {
      env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
      stdio: "pipe",
    },
  );
}
