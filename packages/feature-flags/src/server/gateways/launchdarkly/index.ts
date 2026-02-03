import { init, type LDClient, type LDContext, type LDOptions } from "@launchdarkly/node-server-sdk";
import { Configuration, SegmentsApi } from "launchdarkly-api-typescript";

import type { FeatureFlagContext, FeatureFlagsClient, PatchWithComment } from "../../ports/client";
import type { FeatureFlag, FeatureFlags } from "../../ports/flags";
import type { TargetingGroup, TargetingGroups } from "../../ports/targetingGroups";

export class LaunchDarklyClient implements FeatureFlagsClient {
  private client: LDClient;
  private validated = false;
  private segmentApiInstance: SegmentsApi | undefined;

  constructor({
    apiKey,
    sdkKey,
    shouldStream,
    proxyOptions,
  }: {
    apiKey?: string;
    proxyOptions?: LDOptions["proxyOptions"] | undefined;
    sdkKey?: string;
    shouldStream?: boolean; // This should likely be true always, but will take time to verify
  }) {
    const _sdkKey = sdkKey ?? process.env.FEATURE_FLAGS_SDK_KEY;
    const _apiKey = apiKey ?? process.env.FEATURE_FLAGS_API_KEY;

    if (!_sdkKey) {
      throw new Error("No LaunchDarkly SDK key provided");
    }
    const ldOptions: LDOptions = { stream: !!shouldStream };
    if (proxyOptions) {
      ldOptions.proxyOptions = proxyOptions;
    }
    this.client = init(_sdkKey, ldOptions);

    if (_apiKey) {
      const config = new Configuration({ apiKey: _apiKey });
      this.segmentApiInstance = new SegmentsApi(config);
    }
  }

  private async validate() {
    await this.client.waitForInitialization();
    this.validated = true;
  }

  private static buildContext(featureFlagContext: FeatureFlagContext): LDContext {
    const { user, organization } = featureFlagContext;
    if (user && organization) {
      return { kind: "multi", organization, user: { ...user, email: user.email?.toLowerCase() } };
    }
    if (user) {
      return { kind: "user", key: user.key };
    }
    return { kind: "organization", key: organization.key };
  }

  async getAllFlags(featureFlagContext: FeatureFlagContext): Promise<FeatureFlags> {
    if (!this.validated) {
      await this.validate();
    }
    const flags = await this.client.allFlagsState(
      LaunchDarklyClient.buildContext(featureFlagContext),
    );
    return flags.allValues() as FeatureFlags;
  }

  async getFlagValue<T extends FeatureFlag>(
    featureFlagContext: FeatureFlagContext,
    key: T,
  ): Promise<FeatureFlags[T]> {
    if (!this.validated) {
      await this.validate();
    }
    const ldCtx = LaunchDarklyClient.buildContext(featureFlagContext);
    return this.client.variation(key, ldCtx, false) as Promise<FeatureFlags[T]>;
  }

  async getTargetingGroup<T extends TargetingGroup>(
    project: string,
    environment: string,
    key: T,
  ): Promise<TargetingGroups[T]> {
    if (!this.segmentApiInstance) {
      throw new Error("No LaunchDarkly APIClient provided");
    }
    const segment = await this.segmentApiInstance.getSegment(project, environment, key);
    return segment.data;
  }

  async patchTargetingGroup<T extends TargetingGroup>({
    environment,
    patch,
    project,
    key,
  }: {
    environment: string;
    key: T;
    patch: PatchWithComment;
    project: string;
  }): Promise<TargetingGroups[T]> {
    if (!this.segmentApiInstance) {
      throw new Error("No LaunchDarkly APIClient provided");
    }
    const segment = await this.segmentApiInstance.patchSegment(project, environment, key, patch);
    return segment.data;
  }
}
