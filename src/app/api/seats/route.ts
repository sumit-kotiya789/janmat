import { NextResponse } from "next/server";
import { handler } from "@/lib/http";
import { notFound } from "@/lib/http-error";
import { db } from "@/lib/db";

/** Public seat list for the wizard: `/api/seats` → states, `/api/seats?state=up` → that state's seats. */
export const GET = handler(async (req) => {
  const slug = req.nextUrl.searchParams.get("state");
  const cache = { headers: { "Cache-Control": "public, max-age=3600" } };
  if (!slug) {
    const states = await db.state.findMany({
      orderBy: { name: "asc" },
      select: { slug: true, name: true, nameHi: true },
    });
    return NextResponse.json({ states }, cache);
  }
  const state = await db.state.findUnique({
    where: { slug },
    select: {
      constituencies: {
        orderBy: { name: "asc" },
        select: { id: true, number: true, name: true, nameLocal: true, slug: true, district: true },
      },
    },
  });
  if (!state) throw notFound("That state");
  return NextResponse.json({ seats: state.constituencies }, cache);
});
