import { createApp } from "./app.js";
import { db } from "./config/db.js";
import { env } from "./config/env.js";
await db.authenticate();
const server = createApp().listen(env.port, "0.0.0.0", () =>
  console.log(`Medical API listening on ${env.port}`),
);
process.on("SIGTERM", () =>
  server.close(async () => {
    await db.close();
    process.exit(0);
  }),
);
