import { NextResponse, type NextRequest } from "next/server";
import { z, ZodError } from "zod";
import { HttpError } from "@/lib/http-error";

export { HttpError, notFound } from "@/lib/http-error";

type Ctx<P> = { params: Promise<P> };

/** Wraps a route handler: maps HttpError / ZodError / unique-constraint errors to JSON responses. */
export function handler<P = Record<string, string>>(fn: (req: NextRequest, ctx: Ctx<P>) => Promise<Response>) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export function errorResponse(err: unknown): Response {
  if (err instanceof HttpError) {
    return NextResponse.json(
      { error: err.message, code: err.extra?.code, fieldErrors: err.extra?.fieldErrors },
      { status: err.status },
    );
  }
  if (err instanceof ZodError) {
    const flat = z.flattenError(err);
    const first = flat.formErrors[0] ?? Object.values(flat.fieldErrors).flat()[0];
    return NextResponse.json(
      { error: (first as string | undefined) ?? "Some fields need attention.", fieldErrors: flat.fieldErrors },
      { status: 400 },
    );
  }
  if (isUniqueViolation(err)) {
    return NextResponse.json({ error: "That already exists." }, { status: 409 });
  }
  console.error("[api] unhandled error", err);
  return NextResponse.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
}

export function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "P2002";
}

export async function readJson<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new HttpError(400, "The request body must be valid JSON.");
  }
  return schema.parse(body);
}

export const ok = (data: Record<string, unknown> = {}, init?: ResponseInit) =>
  NextResponse.json({ ok: true, ...data }, init);
