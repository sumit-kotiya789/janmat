// Loads .env for CLI scripts (seeds, Prisma config). On a fresh clone without a .env it falls back
// to .env.example, so `docker compose up -d && npm i && npx prisma migrate dev && npm run seed`
// works out of the box. Those example secrets are for local development only.
import { existsSync } from "node:fs";
import { config } from "dotenv";

config({ path: existsSync(".env") ? ".env" : ".env.example", quiet: true });
