import { createApp } from "./app.js";
import { openDb } from "./db.js";

const port = process.env.PORT ?? 3000;
// Local only for now: there is no login yet, so other devices can't connect.
createApp(openDb()).listen(port, "127.0.0.1", (err) => {
  if (err) throw err;
  console.log(`Running at http://localhost:${port}`);
});
