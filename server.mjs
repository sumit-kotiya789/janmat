// Thin custom server around Next.js.
//
// Why: Next.js keeps any client-supplied X-Forwarded-For header and only fills it in from the
// socket when it is missing, so a voter could spoof their IP. Unless TRUST_PROXY=true we strip
// the forwarding headers before Next sees them; Next then records the real socket address.
//
//   node server.mjs          → development (Turbopack + HMR)
//   node server.mjs --prod   → production (run `npm run build` first)
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import nextEnv from "@next/env";

const prod = process.argv.includes("--prod");
if (prod) process.env.NODE_ENV = "production";
nextEnv.loadEnvConfig(process.cwd(), !prod);

if (!prod && !existsSync(".env") && !process.env.DATABASE_URL) {
  // Fresh clone: run on the example values so the quick start needs no manual copy step.
  (await import("dotenv")).config({ path: ".env.example", quiet: true });
  console.warn("> No .env found, using .env.example values (development only). Copy it to .env to customise.");
}

if (prod) {
  const weak = ["SESSION_SECRET", "VOTER_COOKIE_SECRET", "HASH_SALT", "CRON_SECRET"].filter((k) =>
    process.env[k]?.includes("change-me"),
  );
  if (weak.length) {
    console.error(`> Refusing to start: replace the example values of ${weak.join(", ")} with random secrets.`);
    process.exit(1);
  }
}

const { default: next } = await import("next");

const trustProxy = process.env.TRUST_PROXY === "true";
const port = Number(process.env.PORT ?? 3000);
// Unset: listen on IPv6 and IPv4 like `next start`. Binding only 0.0.0.0 made every "localhost" connection
// (tried as ::1 first on Windows) fail over to IPv4, about 200 ms per connection.
const hostname = process.env.HOST;

const app = next({ dev: !prod, hostname, port });
const handle = app.getRequestHandler();
await app.prepare();

const UNTRUSTED = ["x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-forwarded-port", "x-real-ip"];

const server = createServer((req, res) => {
  if (!trustProxy) for (const h of UNTRUSTED) delete req.headers[h];
  handle(req, res);
});
server.on("upgrade", (req, socket, head) => {
  if (!trustProxy) for (const h of UNTRUSTED) delete req.headers[h];
  app.getUpgradeHandler()(req, socket, head);
});
server.listen(port, hostname, () => {
  console.log(
    `> Janmat ready on http://localhost:${port} (${prod ? "production" : "development"}, TRUST_PROXY=${trustProxy})`,
  );
});
