export const getEnvironmentVariable = (name: string, fallback?: string): string => {
  const value = process.env[name];
  if (value) {
    return value;
  }

  if (fallback !== undefined) {
    return fallback;
  }

  throw new Error(`Environment variable ${name} is not defined`);
};

export const ENVIRONMENT_VARIABLES = {
  TSID_ENVIRONMENT: "TSID_ENVIRONMENT",
} as const;
