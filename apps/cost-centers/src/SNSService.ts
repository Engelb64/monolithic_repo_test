import type { SNSEvent } from "aws-lambda";
import _ from "lodash";

import {
  FeatureTogglesV2,
  Utils,
  type IContext,
  type IDependencies,
  type IIntergrationInfo,
  type IUser,
  type Lambda,
} from "@core/common";
import { MicroService } from "@core/service";

import { Mongo } from "./mongo";

export class SNSService extends MicroService {
  constructor(packageJSON: unknown, params: IDependencies) {
    super(packageJSON);
    this.params = params;
  }

  async createUserToggles(orgID: string, ctx: IContext): Promise<void> {
    ctx.user.toggles = await FeatureTogglesV2.getForOrg(orgID, ctx);
    ctx.user.hasToggle = (toggleName: string): boolean => {
      return _.includes(ctx.user.toggles, toggleName);
    };
  }

  async invoke(SNSEvent: SNSEvent, lambdaContext: Lambda.ILambdaContext) {
    const ctx = this.createCIDContext(lambdaContext);
    const isRedirected = await Utils.redirectEvent(ctx, SNSEvent);
    if (isRedirected) {
      return;
    }

    const messageID = SNSEvent.Records[0]?.Sns?.MessageId;
    if (messageID) {
      ctx.logger.set("requestid", messageID);
    }
    ctx.requestID = messageID;
    try {
      ctx.logger.verbose("Recieved Event", { SNSEvent });

      ctx.params = this.params;
      ctx.user = {
        ID: "COST_CENTERS_SERVICE",
        loginID: "cost-centers-service@centerid.com",
      } as IUser;

      const requestMeta = this.getRequestMeta(SNSEvent);
      ctx.logger.set({ requestmeta: requestMeta });
      ctx.calledBy = requestMeta.calledBy;

      const [record] = SNSEvent.Records;
      if (!record) {
        ctx.logger.error("No records found in SNS event.");

        return;
      }

      const {
        Sns: { Message: rawMessage },
      } = record;

      const message = JSON.parse(rawMessage);

      ctx.logger.verbose("Extracted message", { message });

      const eventType = SNSService.matchingEvent(message);
      const orgID: string = message.key;
      await this.createUserToggles(orgID, ctx);

      if (eventType) {
        ctx.logger.verbose(`Relevant EventBus event arrived ${eventType}.`);

        await SNSService.handleEvent(message, eventType, ctx);
      } else {
        ctx.logger.verbose("Event did not match", { SNSEvent });
      }
    } catch (error) {
      ctx.logger.error("Something went wrong while processing the SNS Event", { error });

      throw error;
    }
  }

  static async handleEvent(event, eventType: string, ctx: IContext): Promise<void> {
    try {
      switch (eventType.toLowerCase()) {
        case "user:create":
        case "user:update":
          await this.handleUserEventInMongo(event, ctx);
          break;
        case "costcenter:updateintegrationinfo":
          await this.handleCostCenterEventInMongo(event, ctx);
          break;

        default:
          ctx.logger.warn(`Could not find a relevant function for event, ${eventType}`);
          break;
      }
    } catch (error) {
      // Eating error so that SNS doesn't retry.
      ctx.logger.error("An error occured while responding to the SNS event.", { error });
    }
  }

  static async handleUserEventInMongo(event: { data: IUser }, ctx: IContext) {
    try {
      const { data } = event;
      if (data.costCenters) {
        ctx.logger.verbose("Mongo Updating costcenters for user", { data });

        const costCenterIDs = data.costCenters.map((costCenter) => costCenter.ID);

        await Mongo.updateCostCentersForSpender(ctx, {
          orgID: data.orgID,
          userID: data.ID,
          costCenterIDs,
          isDryRun: false,
        });
      } else {
        ctx.logger.verbose("Mongo User does not need to be updated", { data });
      }
    } catch (error) {
      ctx.logger.error("Mongo error in user event handling", { error });
    }
  }

  static async handleCostCenterEventInMongo(
    event: { data: { ID: string; integrationInfo: IIntergrationInfo; orgID: string } },
    ctx: IContext,
  ) {
    try {
      const { data } = event;

      if (data.ID && data.orgID && Object.hasOwnProperty.call(data, "integrationInfo")) {
        ctx.logger.verbose("Mongo Updating costcenter", { data });
        await Mongo.updateCostCenterIntegrationInfo(ctx, {
          orgID: data.orgID,
          costCenterID: data.ID,
          integrationInfo: data.integrationInfo,
        });
      } else {
        ctx.logger.verbose("Mongo costcenter - no data for update", { data });
      }
    } catch (error) {
      ctx.logger.error("Mongo error in costCenter event handling", { error });
    }
  }

  static matchingEvent(event: { entityType: string; eventType: string }): string | null {
    // If the event is any of these services or actions, then we are interested in it.
    const subscriptions: Record<string, string[]> = {
      user: ["create", "update"],
      costcenter: ["updateintegrationinfo"],
    };

    const eventTypes = subscriptions[event.entityType.toLowerCase()];

    if (!eventTypes) {
      return null;
    }

    return eventTypes.includes(event.eventType.toLowerCase())
      ? `${event.entityType}:${event.eventType}`
      : null;
  }
}
