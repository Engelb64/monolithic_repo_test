import * as _ from "lodash";

import type { IOrganization, TMCName } from "@core/center-sdk";
import { CIDError, type IContext } from "@core/common";
import {
  BaseTMC,
  NotificationPreferencePerTypeNotificationTypeEnum,
  type NotificationEmailPreference,
  type User as TMCUser,
  type TravelPreferences,
} from "@core/tmcs";

import { TMCOrganizations } from "./TMCOrganizations";
import type { TMCEmailPreferences } from "./Types";

export class TMCTraveler {
  static async get(userID: string, userOrg: IOrganization, ctx: IContext): Promise<TMCUser> {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(userOrg);
    if (!orgTMCName) {
      throw new Error("orgTMCName does not exist");
    }
    const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName as TMCName, userOrg);

    const result = await tmcClient.getTraveler(userID).catch((err) => {
      ctx.logger.error("Get tmcTraveler error", err);
      throw new CIDError("Get tmcTraveler error", { cause: err });
    });

    const identityDocs = result.identityDocs ?? [];
    const resultDocs = {};

    if (identityDocs?.length) {
      identityDocs.forEach((doc) => {
        for (const key in doc) {
          if (!_.isNull(doc[key])) {
            resultDocs[key] = doc[key];
          }
        }
      });
    }

    _.set(result, "identityDocs", resultDocs);
    return result;
  }

  static async getTravelPreferences(
    ctx: IContext,
    userID: string,
    userOrg: IOrganization,
  ): Promise<TravelPreferences> {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(userOrg);
    if (!orgTMCName) {
      throw new Error("orgTMCName does not exist");
    }
    const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName as TMCName, userOrg);

    return await tmcClient.getTravelPreferences(userID).catch((err) => {
      ctx.logger.error("Get tmcTraveler error", err);
      throw new CIDError("Get tmcTraveler error", { cause: err });
    });
  }

  static put({
    userID,
    userOrg,
    tmcTraveler,
    ctx,
  }: {
    ctx: IContext;
    tmcTraveler: TMCUser;
    userID: string;
    userOrg: IOrganization;
  }): Promise<void> {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(userOrg);
    if (!orgTMCName) {
      throw new Error("orgTMCName does not exist");
    }
    const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName as TMCName, userOrg);
    return tmcClient.updateTraveler(userID, tmcTraveler);
  }

  static putTravelPreferences({
    ctx,
    userID,
    userOrg,
    travelPreferences,
  }: {
    ctx: IContext;
    travelPreferences: TravelPreferences;
    userID: string;
    userOrg: IOrganization;
  }): Promise<void> {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(userOrg);
    if (!orgTMCName) {
      throw new Error("orgTMCName does not exist");
    }
    const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName as TMCName, userOrg);
    return tmcClient.updateTravelPreferences(userID, travelPreferences);
  }

  static async getEmailPreferences(
    ctx: IContext,
    userID: string,
    userOrg: IOrganization,
  ): Promise<TMCEmailPreferences> {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(userOrg);
    if (!orgTMCName) {
      throw new Error("orgTMCName does not exist");
    }
    const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName as TMCName, userOrg);

    try {
      const emailPreference = await tmcClient.getNotificationPreferences(userID);
      const preferences = emailPreference?.preferences || [];

      const notificationEmailsPreference = preferences.find(
        (note) =>
          note.notificationType ===
          NotificationPreferencePerTypeNotificationTypeEnum.FLIGHT_NOTIFICATION,
      );
      const confirmationEmailsPreference = preferences.find(
        (note) =>
          note.notificationType ===
          NotificationPreferencePerTypeNotificationTypeEnum.BOOKING_NOTIFICATION,
      );

      return {
        confirmationEmailsPreference: confirmationEmailsPreference?.emailPreference || {},
        notificationEmailsPreference: notificationEmailsPreference?.emailPreference || {},
      };
    } catch (err) {
      ctx.logger.error("Get email preferences error", err);
      throw new CIDError("Get email preferences error", { cause: err });
    }
  }

  // FIXME: this does not actually return void. At the moment, it's returning spotnana's API object, but I believe should be TMCEmailPreferences
  static async updateEmailPreferences({
    ctx,
    userID,
    userOrg,
    body,
  }: {
    body: TMCEmailPreferences;
    ctx: IContext;
    userID: string;
    userOrg: IOrganization;
  }): Promise<void> {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(userOrg);
    if (!orgTMCName) {
      throw new Error("orgTMCName does not exist");
    }
    const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName as TMCName, userOrg);
    const dataToUpdate: {
      preferences: {
        emailPreference: NotificationEmailPreference;
        notificationType: NotificationPreferencePerTypeNotificationTypeEnum;
      }[];
    } = {
      preferences: [],
    };
    dataToUpdate.preferences.push(
      {
        notificationType: NotificationPreferencePerTypeNotificationTypeEnum.BOOKING_NOTIFICATION,
        emailPreference: body.confirmationEmailsPreference,
      },
      {
        notificationType: NotificationPreferencePerTypeNotificationTypeEnum.FLIGHT_NOTIFICATION,
        emailPreference: body.notificationEmailsPreference,
      },
    );
    return await tmcClient.updateUserNotificationPreferences(userID, dataToUpdate);
  }

  static async getLoyaltyPrograms(ctx: IContext, userID: string, userOrg: IOrganization) {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(userOrg);
    if (!orgTMCName) {
      throw new Error("orgTMCName does not exist");
    }

    const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName as TMCName, userOrg);
    try {
      return await tmcClient.getLoyaltyPrograms(userID);
    } catch (err) {
      ctx.logger.error("Get user loyalty programs error", err);
      throw new CIDError("Get user loyalty programs error", { cause: err });
    }
  }

  static async updateLoyaltyPrograms({
    ctx,
    userID,
    userOrg,
    body,
  }: {
    body;
    ctx: IContext;
    userID: string;
    userOrg: IOrganization;
  }) {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(userOrg);
    if (!orgTMCName) {
      throw new Error("orgTMCName does not exist");
    }
    const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName as TMCName, userOrg);
    try {
      return await tmcClient.updateLoyaltyPrograms(userID, body);
    } catch (err) {
      ctx.logger.error("Update user loyalty programs error", err);
      throw new CIDError("Update user loyalty programs error", { cause: err });
    }
  }

  static getTMCTokenExchange(ctx: IContext, userOrg: IOrganization, accessToken: string) {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(userOrg);
    if (!orgTMCName) {
      throw new Error("orgTMCName does not exist");
    }
    const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName as TMCName, userOrg);
    return tmcClient.getTMCTokenExchange(accessToken);
  }
}
