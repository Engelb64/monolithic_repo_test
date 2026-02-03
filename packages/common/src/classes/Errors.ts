import stringify from "json-stringify-safe";

export type IErrorOptions = {
  /** Original cause of this error, if this is wrapping another (e.g. a caught and re-thrown error ). Mimics the same property from Node 16.9. */
  cause?: any;
  /** Additional details about this error (for logging) */
  details?: Record<string, any>;
  /** If enabled, expose the error stack when converting to JSON (default: true) */
  exposeStack?: boolean;
};

/**
 * Subclass of Error with support for cause (which we won't get in Error until node 16),
 * and additional details for improved logging.
 */
export class CIDError extends Error {
  /** Original cause of this error, if this is wrapping another (e.g. a caught and re-thrown error ) */
  public cause: IErrorOptions["cause"];
  /** Additional details about this error (for logging) */
  public details: IErrorOptions["details"];

  constructor(message: string, { cause, details, exposeStack = true }: IErrorOptions = {}) {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype); // restore prototype chain

    // Fix Error hiding these properties
    Object.defineProperty(this, "message", { enumerable: true });
    if (exposeStack !== false) {
      Object.defineProperty(this, "stack", { enumerable: true });
    }

    // Update the name to match _this_ class, not Error
    this.name = this.constructor.name;

    if (cause) {
      this.cause = cause;
      // Error prevents these properties from being enumerable, but we can change that
      // for anything provided here as the cause.
      if (!(this.cause instanceof CIDError)) {
        CIDError.exposeErrorProperties(this.cause, exposeStack !== false);
      }
    }
    if (details) {
      // Run the details through json-stringify-safe to remove any circular references that would crash JSON.stringify
      this.details = JSON.parse(stringify(details));
    }
  }

  /**
   * Getter to expose access to a cause's statusCode (e.g. from dynamodb or opensearch)
   */
  get statusCode(): number | undefined {
    return this.cause?.statusCode ?? undefined;
  }

  /**
   * Shorthand factory for creating a CIDError from an existing error.
   */
  public static fromError(error: any, options?: Omit<IErrorOptions, "cause">): CIDError {
    if (error instanceof CIDError) {
      // No need to do anything if this is already a CIDError
      return error;
    }
    return new CIDError(error.message || String(error), { ...options, cause: error });
  }

  /**
   * Extending built-in Error class loses message or stack, "helpfully" resulting in
   * JSON encoding of `{}`. This method overrides that behavior so we can ensure full
   * details are logged appropriately.
   * This is typescript's "intentional feature" that is not specific to transpiler target:
   * For more info:
   * https://github.com/Microsoft/TypeScript/issues/13965
   * https://stackoverflow.com/questions/30402287/extended-errors-do-not-have-message-or-stack-trace
   * TODO: Other work arounds that don't require calling this method may exist
   */
  public static exposeErrorProperties<T = any>(error: T, exposeStack = true): T {
    if (error instanceof Error) {
      Object.defineProperty(error, "message", {
        ...Object.getOwnPropertyDescriptor(error, "message"),
        enumerable: true,
      });
      if (exposeStack) {
        Object.defineProperty(error, "stack", {
          ...Object.getOwnPropertyDescriptor(error, "stack"),
          enumerable: true,
        });
      }
    }
    return error;
  }
}
