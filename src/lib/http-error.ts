export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public extra?: { code?: string; fieldErrors?: Record<string, string[]> },
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const notFound = (what = "That page") => new HttpError(404, `${what} could not be found.`);
