export class UnauthorizedError extends Error {
  constructor() {
    // The message should remain unchanged - "Unauthorized".
    // So that the authorizer automatically returns a 401 error.
    super("Unauthorized");
  }
}
