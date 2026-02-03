export type IScopedFeatureToggle = {
  ID: string;
  enabled: boolean;
  name?: string;
};
export type IFeatureToggle = {
  name: string;
  enabled?: boolean;
  orgs?: IScopedFeatureToggle[];
  users?: IScopedFeatureToggle[];
};
