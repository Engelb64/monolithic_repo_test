export class PermissionError extends Error {
  status = 403;
  constructor(message?: string) {
    super(message || "ERP Dimension Permission Exception.");
  }
}
