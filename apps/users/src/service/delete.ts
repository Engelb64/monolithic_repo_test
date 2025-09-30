import { ApiResponse, RoleCode, type Api, type IContext } from "@core/common";

import AuthProviderUserManagementServiceFactory from "./authProviderUtils/userManagement";
import { UserUtilities } from "./utils";

type IRequest = Api.IRequest;

export default class DeleteUser {
  /*
   *  Policies service expects this service will one day exist and will produce events whose data field contains a field called "ID"
   *  which is the user's ID.
   *
   *  data: {
   *    ID: "id-of-the-deleted-user"
   *  }
   *
   *  Policy expects to hear about this event through an ARN that looks like:
   *  "arn:aws:sns:${AWS::Region}:${AWS::AccountId}:eventbus-user-delete-${DBEnv}"
   */

  static async deleteUser(request: IRequest, ctx: IContext): Promise<ApiResponse> {
    try {
      const { pathParams, queryParams } = request;
      const userID = pathParams?.userID;
      if (!userID) {
        ctx.logger.error("DELETE requires userID");
        throw ApiResponse.invalidRequest("userID required to delete the user.");
      }

      let { orgID } = ctx.user;
      if (ctx.user.hasRole(RoleCode.CR)) {
        if (queryParams?.orgid) {
          orgID = queryParams.orgid;
        } else throw ApiResponse.invalidRequest("CR must provide the query param orgid.");
      }

      if (
        !ctx.callerHasAdminAccess() &&
        (ctx.user.hasRole(RoleCode.TM) || ctx.user.hasRole(RoleCode.travelArranger))
      ) {
        const canChange = await UserUtilities.hasUserTravelPermissionToChangeGuestTraveler(
          ctx.user,
          userID,
          ctx,
        );

        if (!canChange) {
          throw ApiResponse.forbidden("Authorized user can't deactivate employees");
        }
      }

      const response = await UserUtilities.getUserProjection(ctx, {
        orgID,
        userID,
      });

      const projection = response.user;
      if (!projection) throw ApiResponse.notFound();

      const opPermitted = await UserUtilities.editAllowedByConstraints(ctx, { user: projection });
      if (!opPermitted) {
        return ApiResponse.forbidden();
      }

      if (UserUtilities.isSupportUser(projection)) {
        throw ApiResponse.invalidRequest("Can not delete Support User");
      }

      const authProviderUserManagement = await AuthProviderUserManagementServiceFactory.create(ctx);

      await authProviderUserManagement.disableUser({
        email: projection.loginID,
        orgID,
        orgUserID: userID,
      });

      await UserUtilities.addDeleteEvent(ctx, orgID, userID);
    } catch (err) {
      ctx.logger.error("Failed to delete user.", { error: err });
      // @ts-expect-error TS18046
      if (err.statusCode) throw err;
      throw ApiResponse.serverError(err);
    }

    // Return response with card processing info for dynamic frontend messaging
    // The existing card cleanup system will handle cards via events
    const response = ApiResponse.noContent();
    
    // Add header to indicate card processing will happen asynchronously
    // This allows the frontend to show appropriate messaging
    response.headers = {
      ...response.headers,
      'X-Card-Processing-Result': JSON.stringify({
        closedCount: 0, 
        adminLockedCount: 0, 
        processingMode: 'async'
      })
    };
    
    return response;
}
