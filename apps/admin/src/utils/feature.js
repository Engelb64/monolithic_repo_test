export const userHasFeature = (userFeatures, featureRequired) =>
  userFeatures?.[featureRequired]?.enabled;
