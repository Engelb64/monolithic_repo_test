import { ApiResponse, RoleCode, type Api, type IContext, type IUserWithData } from "@core/common";
import { SanctionStatus } from "@core/common/src/interfaces/User";
import { getDBClient } from "@core/dynamodb";
import type { TargetingGroup } from "@core/feature-flags/src/server/ports/targetingGroups";
import { RequestValidator } from "@core/service/src/classes/Validators";

import swagger from "./swagger.json";
import { TargetingGroups, type PatchOperation } from "./targetingGroups";

type UserSanctionStatus = Pick<IUserWithData, "ID" | "emailAddress" | "sanctionStatus">;

export class UserSanctionLock {
  private static async updateUserSegment({
    ctx,
    inclusionCriteria,
    key,
    users,
  }: {
    ctx: IContext;
    inclusionCriteria: (user: UserSanctionStatus) => boolean;
    key: TargetingGroup;
    users: UserSanctionStatus[];
  }) {
    try {
      const target = await TargetingGroups.get({ ctx, key });
      if (!target) {
        throw ApiResponse.notFound(`Cannot find target group '${key}'`);
      }

      ctx.logger.info("Targeting group", { target });

      const includedUsers = new Set(target.included ?? []);
      for (const user of users) {
        includedUsers[inclusionCriteria(user) ? "add" : "delete"](user.ID);
      }

      const patch: PatchOperation[] = [
        {
          op: "replace",
          path: "/included",
          value: [...includedUsers],
        },
      ];

      const environment = TargetingGroups.getTargetEnv(ctx);

      await ctx.params?.featureFlags?.patchTargetingGroup({
        project: "core",
        environment,
        key,
        patch: { patch },
      });
    } catch (error) {
      if (ApiResponse.isApiResponse(error)) throw error;
      ctx.logger.error(`Failed to update target group '${key}'`, { error });
      throw ApiResponse.serverError(error);
    }
  }

  static async applyStatus(request: Api.IRequest, ctx: IContext) {
    if (!ctx.user.hasRole(RoleCode.CR)) {
      return ApiResponse.forbidden();
    }

    const validator = new RequestValidator(swagger.definitions, "UserSanctionStatusList");
    await validator.validate(request.requestBody);

    const users = request.requestBody as UserSanctionStatus[] | undefined;

    if (!users || !Array.isArray(users)) {
      return ApiResponse.requestBodyRequired();
    }

    ctx.logger.info("Updating sanction status for users:", { users });

    await UserSanctionLock.updateUserSegment({
      ctx,
      key: "user-sanction-lock-enabled",
      inclusionCriteria: ({ sanctionStatus }) => sanctionStatus === SanctionStatus.Rejected,
      users,
    });

    await UserSanctionLock.updateUserSegment({
      ctx,
      key: "user-sanction-pending-verification",
      inclusionCriteria: ({ sanctionStatus }) =>
        sanctionStatus !== SanctionStatus.Rejected && sanctionStatus !== SanctionStatus.Screened,
      users,
    });

    await UserSanctionLock.updateUserSegment({
      ctx,
      key: "user-sanction-info-requested",
      inclusionCriteria: ({ sanctionStatus }) =>
        sanctionStatus == SanctionStatus.IncrementalInfoRequested ||
        sanctionStatus === SanctionStatus.IncrementalInfoCollected,
      users,
    });

    const dbClient = getDBClient(ctx);

    for (const user of users) {
      const usersTableName = "UsersMapping";

      // TODO: update this if we need to update user records based on emailAddress
      const userRecord = await dbClient.get<IUserWithData>(usersTableName, {
        key: user.ID,
      });

      userRecord.sanctionStatus = user.sanctionStatus;
      // TODO: can we leverage functionality attached to loginRestricted state?
      // user.loginRestricted = status !== UserSanctionLockStatus.cleared;

      await dbClient.write({
        tableName: usersTableName,
        itemToPut: userRecord,
      });
    }

    return ApiResponse.noContent();
  }
}
