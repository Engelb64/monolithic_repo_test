export class AuthProviderApiError extends Error {
  public statusCode: number;
  public data: unknown;

  constructor(message: string, statusCode: number, data: unknown) {
    super(message);

    this.statusCode = statusCode;
    this.data = data;
  }
}
