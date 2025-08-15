export class AuthError extends Error {
  status = 401;
  constructor(message?: string) {
    super(message || "Unauthorized. Invalid ERP credentials.");
  }
}
