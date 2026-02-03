import type { FeatureFlagContext, FeatureFlagsClient } from "../../ports/client";
import type { FeatureFlag, FeatureFlags } from "../../ports/flags";
import type { TargetingGroup, TargetingGroups } from "../../ports/targetingGroups";

/** A mock client to be used by unit tests that need it in ctx.params */
export class MockFeatureFlagsClient implements FeatureFlagsClient {
  private overrideMocks: Partial<FeatureFlags>;
  private mockedKeys: Partial<FeatureFlags>;
  private targetingGroup: TargetingGroups[TargetingGroup] | undefined;
  constructor({
    keys,
    targetingGroup,
  }: {
    keys: Partial<FeatureFlags>;
    targetingGroup?: TargetingGroups[TargetingGroup];
  }) {
    this.mockedKeys = keys;
    this.targetingGroup = targetingGroup;
    this.overrideMocks = {};
  }

  static overrideFlag(client: unknown, key: FeatureFlag, value: FeatureFlags[typeof key]) {
    if (!(client instanceof MockFeatureFlagsClient)) {
      throw new Error("Can only reset overrides on MockFeatureFlagsClient instances");
    }
    // Bypass private property
    (client as any).overrideMocks[key] = value;
  }

  static resetOverrides(client: unknown) {
    if (!(client instanceof MockFeatureFlagsClient)) {
      throw new Error("Can only reset overrides on MockFeatureFlagsClient instances");
    }
    // Bypass private property
    (client as any).overrideMocks = {};
  }

  getAllFlags(): Promise<FeatureFlags> {
    return Promise.resolve({ ...this.mockedKeys, ...this.overrideMocks } as FeatureFlags);
  }

  getFlagValue<T extends FeatureFlag>(
    _featureFlagContext: FeatureFlagContext,
    key: T,
  ): Promise<FeatureFlags[T]> {
    const value = this.overrideMocks[key] ?? this.mockedKeys[key];
    return value === undefined
      ? Promise.reject(new Error(`Un-mocked feature flag key: ${key}`))
      : Promise.resolve(value as FeatureFlags[T]);
  }

  getTargetingGroup<T extends TargetingGroup>(): Promise<TargetingGroups[T]> {
    if (this.targetingGroup === undefined) {
      return Promise.reject(
        new Error("MockFeatureFlagsClient was instantiated without specifying a targetingGroup"),
      );
    }
    return Promise.resolve(this.targetingGroup);
  }

  patchTargetingGroup<T extends TargetingGroup>(): Promise<TargetingGroups[T]> {
    if (this.targetingGroup === undefined) {
      return Promise.reject(
        new Error("MockFeatureFlagsClient was instantiated without specifying a targetingGroup"),
      );
    }
    return Promise.resolve(this.targetingGroup);
  }
}
