import { ApiResponse, RoleCode, Utils, type Api, type IContext } from "@core/common";
import type { TargetingGroup } from "@core/feature-flags/src/server/ports/targetingGroups";

export type PatchOperation = {
  op: string;
  path: string;
  value: unknown;
};

const LD_ENVIRONMENTS = {
  test: "test",
  production: "production",
} as const;

export class TargetingGroups {
  static async evaluate(request: Api.IRequest, ctx: IContext) {
    const key = request.pathParams?.key as TargetingGroup | undefined;
    if (!key) {
      return ApiResponse.invalidParameter("key");
    }

    try {
      const target = await TargetingGroups.get({ ctx, key });
      return ApiResponse.ok(target);
    } catch (error) {
      ctx.logger.error(`Failed to retrieve targeting group ${key}`, { error });
      return ApiResponse.serverError(error);
    }
  }

  static async get({ ctx, key }: { ctx: IContext; key: TargetingGroup }) {
    const env = TargetingGroups.getTargetEnv(ctx);
    ctx.logger.verbose(`Getting Targeting Group ${key} in ${env}`);
    return await ctx.params?.featureFlags?.getTargetingGroup("core", env, key);
  }

  static getTargetEnv(ctx: IContext): string {
    return ctx.env.toLowerCase() === "prod" ? LD_ENVIRONMENTS.production : LD_ENVIRONMENTS.test;
  }

  static async updateEnabledOrgs(request: Api.IRequest, ctx: IContext) {
    const key = request.pathParams?.key as TargetingGroup | undefined;
    const orgID = request.pathParams?.orgID;
    if (!key) {
      return ApiResponse.invalidParameter("key");
    }
    if (!orgID) {
      return ApiResponse.invalidParameter("orgID");
    }
    if (!request.requestBody) {
      throw ApiResponse.invalidRequest("You must pass the request body");
    }

    const isIncluded = request.requestBody?.isIncluded;
    if (isIncluded === undefined) {
      return ApiResponse.parameterRequired("included");
    }
    const isIncludedOrg = Utils.asBool(isIncluded);

    const callersOrgID = ctx.user.orgID;
    if (ctx.user.hasRole(RoleCode.CR)) {
      ctx.logger.verbose("Endpoint invoked by CR...");
    } else if (callersOrgID !== orgID) {
      ctx.logger.warn(`attempt to update toggles for ${orgID} from another org ${callersOrgID}`);
      return ApiResponse.forbidden();
    }

    return TargetingGroups.updateEnabledOrgsInternal(ctx, { isIncludedOrg, key, orgID });
  }

  static async toggleSmartReceipts(request: Api.IRequest, ctx: IContext) {
    const key = "smart-receipts-disabled";
    const { orgID } = ctx.user;

    if (!request.requestBody) {
      throw ApiResponse.invalidRequest("You must pass the request body");
    }

    const isIncluded = request.requestBody?.isIncluded;
    if (isIncluded === undefined) {
      return ApiResponse.parameterRequired("included");
    }
    const isIncludedOrg = Utils.asBool(isIncluded);

    return TargetingGroups.updateEnabledOrgsInternal(ctx, { isIncludedOrg, key, orgID });
  }

  private static async updateEnabledOrgsInternal(
    ctx: IContext,
    data: { isIncludedOrg: boolean; key: TargetingGroup; orgID: string },
  ) {
    const { key, orgID, isIncludedOrg } = data;

    try {
      const target = await TargetingGroups.get({ ctx, key });
      if (!target) {
        return ApiResponse.notFound(`Cannot find target group ${key}`);
      }

      const orgIndex = target.includedContexts?.findIndex(
        ({ contextKind }) => contextKind === "organization",
      );

      const patch: PatchOperation[] = [];

      if (orgIndex !== undefined && orgIndex > -1) {
        // organization targeting exists in target
        if (isIncludedOrg) {
          patch.push({ op: "add", path: `/includedContexts/${orgIndex}/values/-`, value: orgID });
        } else {
          const orgList = target.includedContexts?.[orgIndex]?.values?.filter((e) => e !== orgID);
          patch.push({
            op: "replace",
            path: `/includedContexts/${orgIndex}/values`,
            value: orgList,
          });
        }
      } else {
        // no org targeting in target
        if (isIncludedOrg) {
          patch.push({
            op: "add",
            path: "/includedContexts/-",
            value: {
              values: [orgID],
              contextKind: "organization",
            },
          });
        }
      }

      const env = TargetingGroups.getTargetEnv(ctx);
      const updatedTarget = await ctx.params?.featureFlags?.patchTargetingGroup({
        project: "core",
        environment: env,
        key,
        patch: { patch },
      });

      return ApiResponse.ok(updatedTarget);
    } catch (error) {
      ctx.logger.error(`Failed to retrieve target ${key}`, { error });
      return ApiResponse.serverError(error);
    }
  }
}
