import { validate, type Operation } from "fast-json-patch";
import _ from "lodash";

import {
  ApiResponse,
  RoleCode,
  UserReimbursementPolicies,
  Utils,
  type Api,
  type IContext,
  type IEntityReference,
  type IUser,
} from "@core/common";
import { Validators } from "@core/service";

import { UserUtilities } from "./utils";

type PatchInput = {
  current: IUser;
  operations: Operation[];
  orgID: string;
  userID: string;
};

export class PatchUser {
  /*
		WARNING when editing - Do NOT attempt to log the raw request object
		It may contain raw user submitted passwords!
	*/
  static async handleRequest(request: Api.IRequest, ctx: IContext) {
    try {
      const { pathParams, requestBody } = request;

      // body required
      if (!requestBody) {
        ctx.logger.error("PATCH contains no or empty body");
        return ApiResponse.invalidRequest("No body provided");
      }

      let operations: Operation[];
      let userID: string | undefined;
      if (_.isArray(requestBody)) {
        if (requestBody.length < 1) {
          ctx.logger.error("PATCH contains empty body");
          return ApiResponse.invalidRequest("empty body provided");
        }
        userID = pathParams?.userID;
        if (!userID) {
          ctx.logger.error("PATCH requires userID");
          return ApiResponse.invalidRequest("userID required with operations array");
        }
        operations = requestBody;
      } else {
        if (!_.isObjectLike(requestBody)) {
          ctx.logger.error("PATCH contains empty body");
          return ApiResponse.invalidRequest("No body provided");
        }

        // me endpoint accepts a single record
        userID = ctx.user.ID;
        operations = [requestBody];
      }

      const orgID = UserUtilities.getSafeOrgID(request, ctx);

      // get the current projection
      const { user } = await UserUtilities.getUserProjection(ctx, {
        orgID,
        userID,
      });

      if (!user) {
        return ApiResponse.notFound();
      }

      const opPermitted = await UserUtilities.editAllowedByConstraints(ctx, { user });
      if (!opPermitted) {
        throw ApiResponse.forbidden();
      }

      // request should be in form of RFC-6902
      const patchResponse = await PatchUser.patch(ctx, {
        orgID,
        userID,
        operations,
        current: user,
      });

      return patchResponse;
    } catch (err) {
      // @ts-expect-error TS18046
      if (!err.isApiResponse) {
        ctx.logger.error("exception in patch", { error: err });
        throw ApiResponse.serverError(err);
      }
      throw err;
    }
  }

  /**
   *
   * @param ctx
   * @param orgID
   * @param userID
   * @param operations array of RFC-6902 operations
   */
  static async patch(
    ctx: IContext,
    { orgID, userID, operations, current }: PatchInput,
  ): Promise<ApiResponse> {
    const hasChangePhone = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
        user: { key: ctx.user.ID, email: ctx.user.emailAddress },
      },
      "release-manage-phone-numbers",
    );

    const isTA: boolean = ctx.user.hasRole(RoleCode.travelArranger);
    const isTM: boolean = ctx.user.hasRole(RoleCode.TM);
    const isCurrentUser: boolean = ctx.user.ID == current.ID;
    const isUsersAdmin = ctx.callerHasAdminAccess("users");
    let cachedCostCentersList: IEntityReference[] | null = null;
    // if TA has FM role he will update the user as FM
    let canTravelUserUpdateThisUser = false;

    if (!isUsersAdmin && (isTA || isTM)) {
      canTravelUserUpdateThisUser =
        await UserUtilities.hasUserTravelPermissionToChangeGuestTraveler(ctx.user, userID, ctx);
    }

    for (const op of operations) {
      ctx.logger.verbose("Patch considering operation", op);
      if (op.op != "add" && op.op != "replace" && op.op != "remove") {
        throw ApiResponse.invalidParameter(`operation: ${op.op} not supported`);
      }

      switch (op.path) {
        case "/avatarBackgroundColor":
          {
            if (!isCurrentUser) {
              throw ApiResponse.forbidden();
            }
            if (op.op != "remove") {
              const candidate = op.value.trim();
              const colorRegex = /^#(?:[0-9a-fA-F]{3}){1,2}$/;

              if (!colorRegex.test(candidate)) {
                throw ApiResponse.invalidParameter("avatarBackgroundColor");
              }
            }
          }
          break;

        case "/billingAddress":
          {
            if (!isUsersAdmin && !canTravelUserUpdateThisUser) {
              // only FM and CR can change billing address
              throw ApiResponse.forbidden();
            }

            if (op.op != "remove") {
              try {
                await new Validators.AddressValidator().validate(op.value);
              } catch (error) {
                ctx.logger.error("rejecting invalid address update", { error });
                throw error;
              }
            }

            // persist the operation to be applied by the projector
          }
          break;

        case "/phone":
          {
            if (!hasChangePhone && current?.phone) {
              throw ApiResponse.forbidden();
            }
            // FM or any user can change their own phone number
            if (!isUsersAdmin && !isCurrentUser) {
              throw ApiResponse.forbidden();
            }

            if (op.op != "remove") {
              const result = UserUtilities.validatePhone(op.value);
              if (!result.success) {
                throw ApiResponse.invalidRequest(result.error);
              }

              op.value = result.phone;
            }
          }
          break;

        case "/emailStatus":
          {
            // Only CR/FM/TM/travelArranger (if this user is in scope travelArranger) can change users' email status
            if (!isUsersAdmin && !canTravelUserUpdateThisUser) {
              throw ApiResponse.forbidden();
            }

            if (op.op === "remove") {
              throw ApiResponse.invalidParameter("emailStatus cannot be removed");
            }

            if (op.value === "deliverable" || op.value === "unknown") {
              try {
                const request = Utils.getLambdaServiceRequest(
                  "utils",
                  3,
                  0,
                  "DELETE",
                  "/v3.0/emails/suppressed/{email}",
                  ctx,
                );

                request.pathParams = {
                  email: current.emailAddress,
                };

                request.queryParams = {
                  orgid: orgID,
                };

                await request.send();
              } catch (err) {
                // @ts-expect-error TS18046
                if (err.statusCode !== 404) {
                  ctx.logger.warn(
                    `Unable to remove ${current.loginID} address from suppression list.`,
                    { error: err },
                  );
                }
              }
            }

            // CV3-20630 handle older user objects with no `emailStatus` field
            if (!current.emailStatus) {
              // allow the 'replace' operation to succeed
              op.op = "add";
            }
          }
          break;

        case "/undeliverableReason":
          {
            // Only CR and FM and travelArranger (if this user is in scope traverArranger) can change reason an email has been flagged as undeliverable
            if (!isUsersAdmin && !canTravelUserUpdateThisUser) {
              throw ApiResponse.forbidden();
            }

            if (op.op === "remove") {
              throw ApiResponse.invalidParameter("undeliverableReason cannot be removed");
            }
          }
          break;

        case "/expenseHubConfiguredFields":
          {
            if (!_.isArray(op["value"])) {
              throw ApiResponse.invalidParameter("invalid params");
            }
          }
          break;

        case "/firstName":
        case "/lastName":
          {
            // FM or any user can change their own name
            if (!isUsersAdmin && !isCurrentUser) {
              throw ApiResponse.forbidden();
            }

            if (op.op !== "replace") {
              throw ApiResponse.forbidden("Can only replace name");
            }

            UserUtilities.validateName(ctx, op.value, op.path === "/lastName");
          }
          break;

        case "/roles":
          {
            // only FM can change roles
            if (!isUsersAdmin) {
              throw ApiResponse.forbidden();
            }

            if (op.op !== "replace") {
              throw ApiResponse.invalidRequest("Can only replace roles");
            }

            UserUtilities.validateRoles(ctx, op.value);
          }
          break;

        case "/delegateOf":
          {
            // only FM can assign user as a delegate
            if (!isUsersAdmin) {
              throw ApiResponse.forbidden();
            }

            if (op.op !== "remove") {
              const newRoles = operations.find((item) => item.path === "/roles");
              let hasDelegateRole = current.roles.includes(RoleCode.expenseDelegate);

              if (newRoles && newRoles.op === "replace" && newRoles.value?.length) {
                hasDelegateRole = newRoles.value.includes("expenseDelegate");
              }

              if (!hasDelegateRole) {
                throw ApiResponse.invalidRequest(
                  "Cannot update delegateOf property of a user that does not have expenseDelegate role.",
                );
              }

              const delegateOf = Array.isArray(op.value) ? op.value : [op.value];
              const delegateReferences = await UserUtilities.getUsersReferences(ctx, {
                orgID,
                usersOf: delegateOf,
              });

              if (delegateReferences.length != delegateOf.length) {
                // There must have been an ID in delegateOf that wasn't a user ID in the org...
                const userIDs = _.map(delegateReferences, (d) => d.ID);
                const missingUserIDs = _.difference(delegateOf, userIDs);

                throw ApiResponse.invalidRequest(
                  `Cannot update delegatesOf, ${JSON.stringify(
                    missingUserIDs,
                  )} users do not exist in the org.`,
                );
              }

              op.value = delegateReferences;
            }
          }
          break;

        case "/costCenters":
          {
            // only FM and travelArranger (if this user is in scope traverArranger) can assign user to a cost center
            if (!isUsersAdmin && !canTravelUserUpdateThisUser) {
              throw ApiResponse.forbidden();
            }

            if (op.op !== "replace") {
              throw ApiResponse.invalidRequest("Can only replace cost centers");
            }

            let defaultCostCenterID = current.defaultCostCenter?.ID;
            const defaultCostCenterOp = operations.find(
              (item) => item.path === "/defaultCostCenter",
            );

            if (defaultCostCenterOp && defaultCostCenterOp.op === "replace") {
              defaultCostCenterID = defaultCostCenterOp.value?.ID || defaultCostCenterOp.value;

              const canUpdateCostCenter = await UserUtilities.editAllowedByConstraints(ctx, {
                user: { ...current, defaultCostCenterID },
              });

              if (!canUpdateCostCenter) {
                return ApiResponse.forbidden();
              }
            }

            if (defaultCostCenterID && !op.value.includes(defaultCostCenterID)) {
              throw ApiResponse.invalidRequest(
                `Cannot remove defaultCostCenter (${defaultCostCenterID}) from users costCenters list`,
              );
            }

            if (!cachedCostCentersList) {
              cachedCostCentersList = await UserUtilities.getCostCentersByIDs(ctx, {
                orgID: ctx.user.orgID,
                costCenterIDs: op.value,
                mapper: (item) => ({ ID: item.ID, name: item.name }),
              });
            }

            op.value = cachedCostCentersList;
          }
          break;

        case "/defaultCostCenter":
          {
            // only FM and travelArranger (if this user is in scope traverArranger) can change default cost center
            if (!isUsersAdmin && !canTravelUserUpdateThisUser) {
              throw ApiResponse.forbidden();
            }

            if (op.op !== "replace") {
              throw ApiResponse.invalidRequest("Can only replace default cost center");
            }

            const defaultCostCenterID = op.value;
            const costCentersOp = operations.find((item) => item.path === "/costCenters");
            let defaultCostCenter = current.costCenters?.find(
              (cc) => cc.ID === defaultCostCenterID,
            );

            if (costCentersOp && costCentersOp.op === "replace" && costCentersOp.value?.length) {
              if (!cachedCostCentersList) {
                cachedCostCentersList = await UserUtilities.getCostCentersByIDs(ctx, {
                  orgID: ctx.user.orgID,
                  costCenterIDs: costCentersOp.value,
                  mapper: (item) => ({ ID: item.ID, name: item.name }),
                });
              }

              defaultCostCenter = cachedCostCentersList.find((cc) => cc.ID === defaultCostCenterID);
            }

            if (!defaultCostCenter) {
              throw ApiResponse.invalidRequest(
                "Can not set default cost center that user does not belong to",
              );
            }

            op.value = defaultCostCenter;
          }
          break;

        case "/reimbursementPolicy": {
          if (!isUsersAdmin && !canTravelUserUpdateThisUser) {
            throw ApiResponse.forbidden();
          }
          if (!["add", "remove"].includes(op.op)) {
            throw ApiResponse.invalidRequest("Can only add or remove reimbursementPolicy");
          }
          if (op.op === "add") {
            const normalizedValue = op.value?.toLowerCase() as UserReimbursementPolicies;
            switch (normalizedValue) {
              case UserReimbursementPolicies.Direct:
              case UserReimbursementPolicies.Indirect:
                op.value = normalizedValue;
                break;
              default:
                throw ApiResponse.invalidRequest(
                  'reimbursementPolicy must either "Direct" or "Indirect',
                );
            }
          }
          break;
        }

        case "/billingAddress/timestamp":
        case "/billingAddress/isVerified":
        case "/billingAddress/isChanged":
        case "/defaultApprover": {
          if (!isUsersAdmin) {
            throw ApiResponse.forbidden();
          }
          break;
        }

        default: {
          // DO NOT REMOVE NEXT LINE!
          // PREVENTS USERS FROM MODIFYING SECURITY SENSITIVE ATTRIBUTES
          throw ApiResponse.invalidRequest(`Unsupported path "${op.path}"`);
        }
      }
    }

    // ensure the patch would succeed
    const validationError = validate(operations, current);
    if (validationError) {
      throw ApiResponse.invalidParameter(validationError.message);
    }

    // at this point we trust the operation(s) so we persist them
    return await UserUtilities.addPatchEvent(ctx, {
      orgID,
      userID,
      operations,
    });
  }
}
