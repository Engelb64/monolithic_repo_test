import { Config, type StackContext } from "sst/constructs";

export const Secrets = ({ stack }: StackContext) => {
  const GoogleMapsKey = new Config.Secret(stack, "GOOGLE_MAPS_KEY");

  return {
    GoogleMapsKey,
  };
};
