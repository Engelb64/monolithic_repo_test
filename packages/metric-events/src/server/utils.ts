export const getMetricEventsEndpoint = (env: string): string => {
  return `${getBaseUrl(env)}/metrics/v3.0/events`;
};

const getBaseUrl = (env: string): string => {
  const lowerCaseEnv = env.toLowerCase();
  switch (lowerCaseEnv) {
    case "prod":
      return "https://api.centercard.com";
    case "stage":
      return "https://stage2-api.centercard.com";
    default:
      throw new Error(`Unknown environment: ${lowerCaseEnv}`);
  }
};
