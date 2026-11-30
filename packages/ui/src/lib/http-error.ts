/** A non-2xx response from a plain fetch, so callers branch on `status`. */
export class HttpError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Request failed with status ${status}`);
    this.name = "HttpError";
    this.status = status;
  }
}

export function assertOk(res: Response): void {
  if (!res.ok) throw new HttpError(res.status);
}
