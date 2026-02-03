export * from "./config";

/**
 * Retrieves an environment variable that should have been set by doppler.
 * An error will be thrown if the value is missing or blank.
 */
export function dopplerValue(varName: string): string {
  const value = process.env[varName];
  if (!value) {
    throw new Error(`${varName} environment variable is not set. This should come from doppler.`);
  }
  return value;
}

/**
 * Retrieves multiple environment variables that should have been set by doppler.
 * An error will be thrown if any individual value is missing or blank.
 */
export function dopplerValues<T extends string>(...varNames: T[]): Record<T, string> {
  const values = {} as Record<T, string>;
  const missingValues: T[] = [];
  for (const varName of varNames) {
    const value = process.env[varName];
    if (value) {
      values[varName] = value;
    } else {
      missingValues.push(varName);
    }
  }
  if (missingValues.length) {
    throw new Error(
      `The following environment variables are not set: ${missingValues.join(", ")}. These should come from doppler.`,
    );
  }
  return values;
}
