import { backOff } from "exponential-backoff";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import pLimit from "p-limit";

import { CIDError, Utils, type IContext } from "@core/common";
import { type SyncUserRolesRequest } from "@core/entitlements-sdk";

import { createContext } from "./context";
import type { ScriptInput } from "./types";
import { getUsersToProcess } from "./users";

export const syncRoleUserPreviews = async (
  scriptInput: ScriptInput,
  ctx: IContext,
  docClient: DynamoDBDocumentClient,
) => {
  ctx.logger.info("Syncing role user previews", { scriptInput });

  const syncUsersLimit = pLimit(scriptInput.parallelism);

  for await (const usersBatch of getUsersToProcess(scriptInput, ctx, docClient)) {
    ctx.logger.info(`Got batch of ${usersBatch.length} users to sync`);

    const promises = usersBatch.map((userRecord) =>
      syncUsersLimit(async () => {
        try {
          ctx.logger.info(`Syncing user ${userRecord.key}`);

          await backOff(async () => {
            // Create a separate context to silence the logger so that retries don't log the same error multiple times
            const requestCtx = createContext(scriptInput, true);

            const request = Utils.getLambdaApiRequest(
              "entitlements",
              3,
              0,
              "POST",
              "/v3.0/users/{userID}/syncroles",
              requestCtx,
              { httpOptions: { timeout: 60_000 } },
            );

            request.pathParams = {
              userID: userRecord.key,
            };

            request.body = {
              id: userRecord.key,
              orgId: userRecord.orgID,
              roles: userRecord.roles,
              firstName: userRecord.firstName,
              lastName: userRecord.lastName,
              archived: userRecord.archived,
              avatarBackgroundColor: userRecord.avatarBackgroundColor,
            } as SyncUserRolesRequest;

            await request.send();

            ctx.logger.info(`Synced user ${userRecord.key}`);
          });
        } catch (error) {
          ctx.logger.error(`Error syncing user ${userRecord.key}`, {
            error: CIDError.exposeErrorProperties(error),
          });
        }
      }),
    );

    await Promise.allSettled(promises);
  }
};
