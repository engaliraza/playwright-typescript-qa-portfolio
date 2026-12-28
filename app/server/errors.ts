/** An error with a defined HTTP status and a stable code that clients can rely on. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const notFound = (what: string) => new HttpError(404, 'NOT_FOUND', `${what} was not found.`);

export const invalid = (message: string) => new HttpError(400, 'INVALID_INPUT', message);
