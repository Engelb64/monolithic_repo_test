import type { FeatureFlag, FeatureFlags } from "./flags";
import type { TargetingGroup, TargetingGroups } from "./targetingGroups";

type FeatureFlagOrgContext = {
  organization: { key: string };
  user?: never;
};

type FeatureFlagUserContext = {
  user: { key: string; email?: string };
  organization?: never;
};

type FeatureFlagMultiContext = {
  organization: { key: string };
  user: { key: string; email?: string };
};

export type FeatureFlagContext =
  | FeatureFlagUserContext
  | FeatureFlagOrgContext
  | FeatureFlagMultiContext;

export type PatchWithComment = {
  patch: {
    op: string;
    path: string;
    value: unknown;
  }[];
  comment?: string;
};

/**
 * Represents a client for interacting with feature flags.
 */
export type FeatureFlagsClient = {
  /**
   * Retrieves all feature flags for the given context.
   * @param ctx - The context in which the flags are being evaluated.
   */
  getAllFlags(featureFlagContext: FeatureFlagContext): Promise<FeatureFlags>;
  /**
   * Retrieves the value of a feature flag for the given context and key.
   * @param context - The context in which the flag is being evaluated.
   * @param key - The key of the feature flag.
   */
  getFlagValue<T extends FeatureFlag>(
    featureFlagContext: FeatureFlagContext,
    key: T,
  ): Promise<FeatureFlags[T]>;

  /**
   * Retrieves the targeting group for the given key.
   * @param project - The project of the targeting group.
   * @param environment - The environment of the targeting group.
   * @param key - The key of the targeting group.
   */
  getTargetingGroup<T extends TargetingGroup>(
    project: string,
    environment: string,
    key: T,
  ): Promise<TargetingGroups[T]>;

  /**
   * Updates the targeting group for the given project, environment and key.
   * @param object - The properties of the targeting group to be updated.
   * @param object.project - The project where targeting group should be updated.
   * @param object.environment - The environment where targeting group should be updated.
   * @param object.key - The key of the targeting group to be updated.
   * @param object.patch - Instructions how to update targeting group.
   */
  patchTargetingGroup<T extends TargetingGroup>({
    environment,
    patch,
    project,
    key,
  }: {
    environment: string;
    key: T;
    patch: PatchWithComment;
    project: string;
  }): Promise<TargetingGroups[T]>;
};
