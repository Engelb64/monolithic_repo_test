import path from "path";
import { getValueByPointer, type Operation } from "fast-json-patch";
import * as _ from "lodash";

import { Organizations, User, Users as UserService } from "@core/center-sdk";
import {
  ApiResponse,
  FeatureTogglesV2,
  RoleCode,
  Utils,
  type Api,
  type IClientVersions,
  type IContext,
  type IScopedFeatureToggle,
  type IToggleClientVersions,
  type IUser,
} from "@core/common";
import { getEventStore } from "@core/dynamodb";

export type BulkToggleRequest = {
  organizations: {
    ID: string;
    name?: string;
    toggles?: Record<string, boolean>;
  }[];
  toggles: Record<string, boolean>;
};

export class Toggles {
  static key = "feature-toggles";

  static getNamesOfTogglesToFlip(requestBody: BulkToggleRequest): Set<string> {
    const results = new Set<string>();

    // Add the common toggles to the set.
    const keys = Object.keys(requestBody.toggles);
    keys.forEach((toggleName) => {
      results.add(toggleName);
    });

    //Add the org-specific toggles to the set.
    const orgs = requestBody.organizations;
    orgs.forEach((org) => {
      if (org.toggles) {
        const orgToggles = Object.keys(org.toggles);
        orgToggles.forEach((orgToggle) => {
          results.add(orgToggle);
        });
      }
    });

    return results;
  }

  static getInvalidToggles(
    allToggles: IScopedFeatureToggle[],
    togglesToVerify: Set<string>,
  ): Set<string> {
    const invalidToggles = new Set<string>();

    const namesOfAllToggles = new Set(
      allToggles.map((toggle) => {
        return toggle.name;
      }),
    );

    togglesToVerify.forEach((toggleName) => {
      if (!namesOfAllToggles.has(toggleName)) invalidToggles.add(toggleName);
    });

    return invalidToggles;
  }

  static splitTogglesByOperation(toggles: Record<string, boolean>): {
    togglesToDisable: string[];
    togglesToEnable: string[];
  } {
    const togglesToDisable: string[] = [];
    const togglesToEnable: string[] = [];

    const toggleNames = Object.keys(toggles);
    toggleNames.forEach((toggleName) => {
      const enable = toggles[toggleName]!;
      if (enable) togglesToEnable.push(toggleName);
      else togglesToDisable.push(toggleName);
    });

    return {
      togglesToEnable,
      togglesToDisable,
    };
  }

  static async bulkToggle(request: Api.IRequest, ctx: IContext) {
    const requestBody = request.requestBody as BulkToggleRequest;

    if (!requestBody.organizations) return ApiResponse.invalidRequest("Missing organizations.");
    const orgs = requestBody.organizations;
    const commonToggles = requestBody.toggles;

    // Build a response body that indicates if all toggles for each org were flipped successfully.
    // The caller can then use this response to determine if the endpoint should be called again.
    // For now we will assume all have failed to update, and change the status to success as we make updates.
    // If all updates succeed, we'll update the status property at the end.
    const response: {
      invalidToggles: string[];
      organizations: Record<string, boolean>;
      status: string;
    } = {
      status: "One or more updates failed.",
      invalidToggles: [],
      organizations: {},
    };
    for (const org of orgs) {
      response.organizations[org.ID] = false;
    }

    // Make sure all toggles specified in the request are valid before doing any further processing.
    const allToggles: IScopedFeatureToggle[] = await FeatureTogglesV2.getGlobal(ctx);
    const namesOfTogglesToFlip = Toggles.getNamesOfTogglesToFlip(requestBody);
    const invalidToggles = Toggles.getInvalidToggles(allToggles, namesOfTogglesToFlip);
    if (invalidToggles.size > 0) {
      response.status = "One or more toggles are invalid. Check the invalidToggles property.";
      response.invalidToggles = [...invalidToggles];
      return ApiResponse.ok(response);
    }
    ctx.logger.info("All feature toggles are valid.");

    // Start flipping the toggles for each organization.
    for (const org of orgs) {
      const togglesToFlip = org.toggles ?? commonToggles;
      const { togglesToDisable, togglesToEnable } = Toggles.splitTogglesByOperation(togglesToFlip);

      try {
        if (togglesToEnable.length > 0)
          await FeatureTogglesV2.enableToggles(togglesToEnable, org.ID, ctx);
        if (togglesToDisable.length > 0)
          await FeatureTogglesV2.disableToggles(togglesToDisable, org.ID, ctx);

        response.organizations[org.ID] = true;
      } catch (err) {
        ctx.logger.error(`Unexpected error flipping toggles for org ${org.ID}.`, {
          err,
          togglesToDisable,
          togglesToEnable,
        });

        // We would normally return a 500, but we don't emit server errors. However, we want to return the list of
        // orgs that were updated, and those that weren't, along with some message indicating what to do.
        // It isn't appropriate to return a 206 Partial, since we didn't request a range of data, but did partially
        // update data from the request. So we will always return a 200 OK along with a response body that includes
        // the final status, as well as a map of organizations and a boolean indicating if all toggles were flipped
        // as indicated or not.
        break;
      }
    }

    response.status = "Success";
    return ApiResponse.ok(response);
  }

  static async deleteToggleForOrg(request: Api.IRequest, ctx: IContext) {
    const toggleID = request.pathParams?.toggleID;
    const orgID = request.pathParams?.orgID;

    if (!toggleID) {
      return ApiResponse.invalidParameter("toggleID");
    }

    if (!orgID) {
      return ApiResponse.invalidParameter("orgID");
    }

    const patch: Operation[] = [
      { op: "remove", path: "/" + toggleID + "/" + "orgs" + "/" + orgID },
    ];

    ctx.logger.verbose(`Deleting toggle override for org: ${orgID}`, { patch });

    try {
      return await Toggles.patchToggles(ctx, patch);
    } catch (error) {
      ctx.logger.error("Failed to patch toggles", { error });
      throw error;
    }
  }

  static async deleteToggleGlobally(request: Api.IRequest, ctx: IContext) {
    const toggleID = request.pathParams?.toggleID;
    if (!toggleID) {
      return ApiResponse.invalidParameter("toggleID");
    }

    const patch: Operation[] = [{ op: "remove", path: "/" + toggleID }];

    ctx.logger.verbose(`Deleting toggle global toggle ${toggleID}`, { patch });

    try {
      return await Toggles.patchToggles(ctx, patch);
    } catch (error) {
      ctx.logger.error("Failed to patch toggles", { error });
      throw error;
    }
  }

  static async deleteToggleForUser(request: Api.IRequest, ctx: IContext) {
    const toggleID = request.pathParams?.toggleID;
    const orgID = request.pathParams?.orgID;
    const userID = request.pathParams?.userID;

    if (!toggleID) {
      return ApiResponse.invalidParameter("toggleID");
    }

    if (!orgID) {
      return ApiResponse.invalidParameter("orgID");
    }

    if (!userID) {
      return ApiResponse.invalidParameter("userID");
    }

    const patch: Operation[] = [
      {
        op: "remove",
        path: "/" + toggleID + "/" + "orgs" + "/" + orgID + "/" + "users" + "/" + userID,
      },
    ];

    ctx.logger.verbose(`Deleting toggle override for user: ${userID}`, { patch });

    try {
      return await Toggles.patchToggles(ctx, patch);
    } catch (error) {
      ctx.logger.error("Failed to patch toggles", { error });
      throw error;
    }
  }

  static async evaluateTogglesForOrg(request: Api.IRequest, ctx: IContext) {
    const orgID = request.pathParams?.orgID;
    const getComplete = Utils.asBool(request.queryParams?.complete);
    if (!orgID) {
      return ApiResponse.invalidParameter("orgID");
    }

    // prevent FM from accessing data for other orgs
    if (ctx.user.hasRole(RoleCode.CR)) {
      ctx.logger.info("Endpoint invoked by CR...");
    } else {
      const callersOrgID = ctx.user.orgID;
      if (callersOrgID != orgID) {
        ctx.logger.warn(`attempt to retrieve toggles from another org ${callersOrgID}`);
        return ApiResponse.forbidden();
      }
    }

    try {
      const toggles = await (getComplete
        ? FeatureTogglesV2.getCompleteForOrg(orgID, ctx)
        : FeatureTogglesV2.getForOrg(orgID, ctx));

      return ApiResponse.ok(toggles.sort());
    } catch (error) {
      ctx.logger.error(`failed to retrieve toggles for org ${orgID}`, { error });
      return ApiResponse.serverError(error);
    }
  }

  static async getAllAvailableToggles(request: Api.IRequest, ctx: IContext) {
    const allToggles: IScopedFeatureToggle[] = await FeatureTogglesV2.getGlobal(ctx);
    const toggles = {};
    _.sortBy(allToggles, (t) => {
      return t.name;
    }).forEach((toggle: IScopedFeatureToggle) => {
      toggles[toggle.name] = {};
      toggles[toggle.name].enabled = toggle.enabled ? true : false;
      if (toggle.minClientVersions) {
        toggles[toggle.name].minClientVersions = toggle.minClientVersions;
      }
    });
    return ApiResponse.ok(toggles);
  }

  static async getOrgsByToggle(request: Api.IRequest, ctx: IContext) {
    const toggleID = request.pathParams?.toggleID;
    if (!toggleID) {
      throw ApiResponse.invalidRequest('"toggleID" param is required');
    }
    const status = request.pathParams?.status?.toLocaleLowerCase();
    if (status !== "enabled" && status !== "disabled") {
      throw ApiResponse.invalidRequest('"status" param must be either "enabled" or "disabled"');
    }

    const orgs: string[] = await FeatureTogglesV2.getOrgsByToggle(
      ctx,
      toggleID,
      status === "enabled",
    );

    return ApiResponse.ok({
      orgs,
      toggleID,
      enabled: status === "enabled",
    });
  }

  static async evaluateTogglesForUser(request: Api.IRequest, ctx: IContext) {
    const orgID = request.pathParams?.orgID;
    const userID = request.pathParams?.userID;
    const getComplete = Utils.asBool(request.queryParams?.complete);

    if (!orgID || !userID) {
      return ApiResponse.invalidParameter("orgID or userID");
    }

    // prevent FM from accessing data for other orgs
    if (ctx.user.hasRole(RoleCode.CR)) {
      ctx.logger.info("Endpoint invoked by CR...");
    } else {
      const callersOrgID = ctx.user.orgID;
      if (callersOrgID != orgID) {
        ctx.logger.warn(`attempt to retrieve toggles from another org ${callersOrgID}`);
        return ApiResponse.forbidden();
      }
    }

    try {
      const userData = await Toggles.getUser(ctx, userID);
      if (!userData || userData.orgID !== orgID) {
        return ApiResponse.notFound(`Cannot find user ${userID} of organization ${orgID}.`);
      }

      const user = new User(userData);
      const toggles = getComplete
        ? await FeatureTogglesV2.getCompleteForUser(user, ctx)
        : await FeatureTogglesV2.getForUser(user, ctx);

      return ApiResponse.ok(toggles);
    } catch (error) {
      // @ts-expect-error this needs to be looked at
      if (error.statusCode === 404) {
        return ApiResponse.notFound(`Cannot find user ${userID} of organization ${orgID}.`);
      }

      ctx.logger.error(`failed to retrieve toggles for user ${userID}`, { error });
      return ApiResponse.serverError(error);
    }
  }

  static async updateToggleClientVersions(request: Api.IRequest, ctx: IContext) {
    const toggleID = request.pathParams?.toggleID;
    if (!toggleID) {
      return ApiResponse.parameterRequired("toggleID");
    }
    let value: IClientVersions;
    const body = request.requestBody;
    if (body) {
      value = body.versions;
    } else {
      return ApiResponse.parameterRequired("versions");
    }

    try {
      return await Toggles.patchClientVersions(toggleID, value, ctx);
    } catch (error) {
      ctx.logger.error("failed to patch client versions", { error });
      return ApiResponse.serverError(error);
    }
  }

  static async deleteToggleClientVersions(request: Api.IRequest, ctx: IContext) {
    const toggleID = request.pathParams?.toggleID;
    if (!toggleID) {
      return ApiResponse.parameterRequired("toggleID");
    }

    const clientID = request.pathParams?.clientID;
    if (!clientID) {
      return ApiResponse.parameterRequired("clientID");
    }

    ctx.logger.verbose(
      `Deleting minimum client version from ${toggleID} and client version`,
      toggleID,
      clientID,
    );

    try {
      await Toggles.deleteClientVersions(toggleID, clientID, ctx);
      return ApiResponse.noContent();
    } catch (error) {
      ctx.logger.error("Failed to delete minimum client version from toggle", { error });
      return ApiResponse.serverError(error);
    }
  }

  static async evaluateTogglesForAll(request: Api.IRequest, ctx: IContext) {
    // global list is available to everyone

    try {
      const globalToggles = await FeatureTogglesV2.getGlobal(ctx);
      // we need to strip out the disabled ones
      const allToggles: IScopedFeatureToggle[] = globalToggles;
      const enabledToggles: IScopedFeatureToggle[] = _.filter(allToggles, (candidate) => {
        return candidate.enabled && candidate.enabled === true;
      });
      const response: string[] = _.map(enabledToggles, (toggle) => {
        return toggle.name;
      });
      return ApiResponse.ok(response.sort());
    } catch (error) {
      ctx.logger.error("failed to retrieve toggles", { error });
      return ApiResponse.serverError(error);
    }
  }

  static async enableToggle(request: Api.IRequest, ctx: IContext) {
    const orgID = request.pathParams?.orgID;
    const userID = request.pathParams?.userID;
    const toggleID = request.pathParams?.toggleID;
    let value: boolean | null = null;
    const enabled = request.requestBody?.enabled;
    if (enabled === undefined) {
      return ApiResponse.parameterRequired("enabled");
    } else {
      value = Utils.asBool(request.requestBody?.enabled);
    }

    let patchPath: string;
    const changeType = value ? "enabled" : "disabled";
    if (toggleID && orgID && userID) {
      ctx.logger.verbose(
        `call to ${changeType} toggle ${toggleID} for user ${userID} in org ${orgID}`,
      );
      patchPath = path.join("/", toggleID, "orgs", orgID, "users", userID, "enabled");
    } else if (toggleID && orgID) {
      ctx.logger.verbose(`call to ${changeType} toggle ${toggleID} for org ${orgID}`);
      patchPath = path.join("/", toggleID, "orgs", orgID, "enabled");
    } else if (toggleID) {
      ctx.logger.verbose(`call to ${changeType} toggle ${toggleID} for all orgs`);
      patchPath = path.join("/", toggleID, "enabled");
    } else {
      return ApiResponse.serverError();
    }

    const patch: Operation[] = [{ op: "add", path: patchPath, value }];
    try {
      return await Toggles.patchToggles(ctx, patch);
    } catch (error) {
      ctx.logger.error("Failed to patch toggles", { error });
      throw error;
    }
  }

  static async patchClientVersions(
    toggleID: string,
    versions: IClientVersions,
    ctx: IContext,
  ): Promise<ApiResponse> {
    const db = getEventStore(ctx);
    const event = db.createEvent("toggle-client-version", "ID", { patch: versions });
    await db.writeEvent(event, ctx);

    const entityID = "global";

    try {
      const toggleVersions: IToggleClientVersions = {};
      toggleVersions[toggleID] = versions;
      await FeatureTogglesV2.setToggleClientVersions(toggleID, entityID, toggleVersions, ctx);
    } catch (error) {
      ctx.logger.error("Error occurred at setToggleClientVersions", { error });
      return ApiResponse.serverError(error);
    }

    return ApiResponse.noContent();
  }

  static async deleteClientVersions(
    toggleID: string,
    client: string,
    ctx: IContext,
  ): Promise<ApiResponse> {
    const db = getEventStore(ctx);
    const event = db.createEvent("toggle-client-version-delete", "ID", { patch: client });
    await db.writeEvent(event, ctx);

    const entityID = "global";
    const toggleVersions: IToggleClientVersions = {};

    // [] accounts for toggles with dots in name
    _.set(toggleVersions, [String(toggleID)], {});

    // Actually deleting the version
    // @ts-expect-error this needs to be looked at
    toggleVersions[toggleID][client] = null;

    try {
      await FeatureTogglesV2.deleteToggleClientVersions(toggleID, entityID, toggleVersions, ctx);
    } catch (error) {
      ctx.logger.error("Error occurred at setToggleClientVersions", { error });
      return ApiResponse.serverError(error);
    }

    return ApiResponse.noContent();
  }

  static buildPaths(toggles: object, patches: Operation[]) {
    const buildPath = (patch: Operation) => {
      let segments = patch.path.split("/");
      segments = _.compact(segments);
      if (segments.length > 1) {
        segments.pop(); // discard the last segment as it is a value
        let segment = segments.shift();
        let currentPath = `/${segment}`;

        // traverse existing segments
        const originalToggles = toggles; // toggles changes inside these loops
        while (segment && getValueByPointer(originalToggles, currentPath)) {
          // eslint-disable-next-line no-param-reassign
          toggles = toggles[segment];
          segment = segments.shift();
          if (segment) currentPath = `${currentPath}/${segment}`;
        }

        // add missing ones
        while (segment && !getValueByPointer(originalToggles, currentPath)) {
          toggles[segment] = {};
          // eslint-disable-next-line no-param-reassign
          toggles = toggles[segment];
          segment = segments.shift();
          if (segment) currentPath = `${currentPath}/${segment}`;
        }
      }
    };

    for (const patch of patches) {
      buildPath(patch);
    }
  }

  static async getUser(ctx: IContext, userID: string): Promise<IUser> {
    try {
      ctx.logger.verbose(`retrieving user ${userID}`);
      const user = await UserService.getByID_private(userID, ctx);
      if (user) return user;
      throw new Error("user API returned null user");
    } catch (error) {
      ctx.logger.error(`failed to retrieve user ${userID}`, { error });
      throw error;
    }
  }

  static async patchToggles(ctx: IContext, operations: Operation[], entityID?: string) {
    try {
      const db = getEventStore(ctx);
      const data: any = { patch: entityID || operations };
      if (entityID) {
        data.operations = operations;
      }
      const event = db.createEvent("toggle", "ID", data);
      await db.writeEvent(event, ctx);

      try {
        await Promise.all(
          operations.map((operation: Operation) => {
            const { op, path: opPath, value } = operation as any;
            const action =
              op === "remove" ? "deleteToggles" : value ? "enableToggles" : "disableToggles";
            const [toggleID, orgID, userID] = opPath
              .split("/")
              // filter out empty and reserved terms
              .filter(
                (part) => !!part && part !== "orgs" && part !== "users" && part !== "enabled",
              );
            const ID = userID || orgID || "global";

            return FeatureTogglesV2[action](toggleID, ID, ctx);
          }),
        );
        return ApiResponse.noContent();
      } catch (error) {
        ctx.logger.error("Error occurred at patchEvent", { error });
        return ApiResponse.serverError(error);
      }
    } catch (err) {
      return ApiResponse.serverError(err);
    }
  }

  static async safeSwitchGlobalToggle(request: Api.IRequest, ctx: IContext) {
    // switch global toggle
    // but all enabled orgs should stay enabled
    // all disabled orgs should stay disabled
    try {
      const toggleID = request.pathParams?.toggleID;
      const globalToggles: IScopedFeatureToggle[] = await FeatureTogglesV2.getGlobal(ctx);
      const currentToggleGlobal = globalToggles.find((item) => item.name === toggleID);
      if (!currentToggleGlobal) {
        return ApiResponse.invalidParameter("toggleID");
      }
      const newToggleValue = !currentToggleGlobal?.enabled;

      let patchPath: string;
      const changeType = newToggleValue ? "enabled" : "disabled";
      if (toggleID) {
        ctx.logger.verbose(`call to ${changeType} toggle ${toggleID} for all orgs`);
        patchPath = path.join("/", toggleID, "enabled");
      } else {
        return ApiResponse.invalidParameter("toggleID");
      }

      const patch: Operation[] = [{ op: "add", path: patchPath, value: newToggleValue }];

      const allOrgs = (await Organizations.getOrganizationsPrivate(ctx, {
        limit: -1,
        skip: 0,
        returnOnlyIDs: true,
      })) as string[];

      const enabledOrgs: string[] = await FeatureTogglesV2.getOrgsByToggle(ctx, toggleID, true);

      const disabledOrgs: string[] = await FeatureTogglesV2.getOrgsByToggle(ctx, toggleID, false);

      const unmodifiedOrgs = allOrgs.filter(
        (id) => !enabledOrgs.includes(id) && !disabledOrgs.includes(id),
      );
      if (newToggleValue) {
        unmodifiedOrgs.forEach((org) => {
          patchPath = `/${toggleID}/orgs/${org}/enabled`;
          patch.push({ op: "add", path: patchPath, value: false });
        });

        enabledOrgs.forEach((org) => {
          patchPath = `/${toggleID}/orgs/${org}`;
          patch.push({ op: "remove", path: patchPath });
        });
      } else {
        unmodifiedOrgs.forEach((org) => {
          patchPath = `/${toggleID}/orgs/${org}/enabled`;
          patch.push({ op: "add", path: patchPath, value: true });
        });

        disabledOrgs.forEach((org) => {
          patchPath = `/${toggleID}/orgs/${org}`;
          patch.push({ op: "remove", path: patchPath });
        });
      }
      return await Toggles.patchToggles(ctx, patch, toggleID);
    } catch (error) {
      ctx.logger.error("failed to patch toggles", { error });
      throw error;
    }
  }
}
