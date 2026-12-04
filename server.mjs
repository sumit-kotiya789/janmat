// Thin custom server around Next.js.
//
// Why: Next.js keeps any client-supplied X-Forwarded-For header and only fills it in from the
// socket when it is missing, so a voter could spoof their IP. Unless TRUST_PROXY=true we strip
// the forwarding headers before Next sees them; Next then records the real socket address.
//
//   node server.mjs          → development (Turbopack + HMR)
//   node server.mjs --prod   → production (run `npm run build` first)
import { createServer } from "node:http";
import nextEnv from "@next/env";

const prod = process.argv.includes("--prod");
if (prod) process.env.NODE_ENV = "production";
nextEnv.loadEnvConfig(process.cwd(), !prod);

const { default: next } = await import("next");

const trustProxy = process.env.TRUST_PROXY === "true";
const port = Number(process.env.PORT ?? 3000);
const hostname = process.env.HOST ?? "0.0.0.0";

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
    `> Inkmark ready on http://localhost:${port} (${prod ? "production" : "development"}, TRUST_PROXY=${trustProxy})`,
  );
});
