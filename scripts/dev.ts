import { startDatabase, migrate } from "./database.js";
import { startServer } from "../server/src/index.js";
let stopDatabase = async () => {};
let url = process.env.DATABASE_URL;
if (!url) {
  const pg = await startDatabase("dev");
  url = pg.url;
  stopDatabase = pg.stop;
}
migrate(url);
const server = await startServer(url);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => {
    void server
      .close()
      .then(stopDatabase)
      .then(() => process.exit(0));
  });
