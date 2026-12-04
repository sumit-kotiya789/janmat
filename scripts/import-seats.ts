// npm run seats:import — loads prisma/data/seats.json (all Vidhan Sabha seats) into the database.
// Safe to re-run: only new or changed seats are written. Run it once in production after migrations.
import "./load-env";
import { db } from "../src/lib/db";
import { importSeats } from "../src/lib/seats/import";

importSeats(db)
  .then((r) => console.log(`✔ ${r.states} states · ${r.created} seats added · ${r.updated} updated`))
  .catch((err) => {
    console.error("✖ Seat import failed:", err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
