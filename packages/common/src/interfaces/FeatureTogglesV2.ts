export type IScopedFeatureToggle = {
  ID: string;
  enabled: boolean;
  name: string;
  minClientVersions?: IClientVersions;
};

export type IFeatureToggles = Record<string, boolean>;

export type IFeatureToggleDBItem = {
  data: IFeatureToggles;
  entityID: string;
  minClientVersions?: IToggleClientVersions;
};

export type IFeatureTogglesFull = {
  toggles: IFeatureToggles;
  minClientVersions?: IToggleClientVersions;
};

export type IFeatureTogglesForEntityFull = {
  [entityID: string]: IFeatureTogglesForEntity;
  global: IFeatureTogglesForEntity;
};

export type IFeatureTogglesForEntity = {
  toggles: IFeatureToggles;
  minClientVersions?: IToggleClientVersions;
};

export type IFeatureToggleFull = {
  name: string;
  enabled?: boolean;
  minClientVersions?: IClientVersions;
  orgs?: IScopedFeatureToggle[];
  users?: IScopedFeatureToggle[];
};

export type IClientVersions = {
  android?: string;
  ios?: string;
  web?: string;
};

export type IToggleClientVersions = Record<string, IClientVersions>;
