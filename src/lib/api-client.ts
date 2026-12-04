import { CSRF_COOKIE, CSRF_HEADER } from "@/lib/constants";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public fieldErrors?: Record<string, string[]>,
    public data?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export function csrfToken() {
  const match = document.cookie.match(new RegExp(`(?:^|; )${CSRF_COOKIE}=([^;]+)`));
  return match ? decodeURIComponent(match[1]!) : "";
}

type Options = { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown };

/** Browser fetch wrapper: JSON or FormData body, CSRF header, typed errors. */
export async function api<T = unknown>(url: string, { method = "POST", body }: Options = {}): Promise<T> {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const res = await fetch(url, {
    method,
    credentials: "same-origin",
    headers: {
      ...(isForm || body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(method === "GET" ? {} : { [CSRF_HEADER]: csrfToken() }),
    },
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(
      (data.error as string) ?? "Something went wrong. Please try again.",
      res.status,
      data.fieldErrors as Record<string, string[]> | undefined,
      data,
    );
  }
  return data as T;
}
