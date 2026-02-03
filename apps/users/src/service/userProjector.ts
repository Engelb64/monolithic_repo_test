import { applyPatch } from "fast-json-patch";
import _ from "lodash";

import {
  UserAdapter,
  UserReimbursementPolicies,
  type IContext,
  type IDwollaIntegration,
  type IUser,
  type IUserEventData,
} from "@core/common";
import type { SpotnanaIntegrationInfo } from "@core/common/src/interfaces/User";
import { EventProjector, type IDBEventItem } from "@core/dynamodb";

import { UserUtilities } from "./utils";
import type { IUserPatchEventData } from "./utils/types";

export class UserProjector extends EventProjector<Partial<IUser>> {
  public updateCommand;

  constructor(context: IContext) {
    super();
    this.ctx = context;
    this.on("user", "create", this.createUser);
    this.on("user", "update", this.updateUser);
    this.on("user", "patch", this.patchUser);
    this.on("user", "delete", this.deleteUser);
    this.on("user", "setEmailStatus", this.setEmailStatus);
    this.on("card", "addCard", this.addCard);
    this.on("card", "replaceLostOrStolenCard", this.addCard);
    this.on("user", "cardOrderingStatus", this.updateUser);
    this.on("user", "addDeviceToken", this.addDeviceToken);
    this.on("user", "removeDeviceToken", this.removeDeviceToken);
    this.on("user", "addFundingSource", this.addFundingSource);
    this.on("user", "removeFundingSource", this.removeFundingSource);
    this.on("user", "updateIntegrationInfo", this.updateIntegrationInfo);
    this.on("costcenter", "addUser", this.addUserToCostCenter);
    this.on("costcenter", "removeUser", this.removeUserFromCostCenter);
    this.on("costcenter", "rename", this.renameCostCenterName);
    this.on("rule", "create", this.projectRule);
    this.on("rule", "update", this.projectRule);
  }

  setEmailStatus = (event: Partial<IUser>) => {
    if (this.projection) {
      this.projection.emailStatus = event.emailStatus;
      this.updateCommand = {
        key: this.projection.ID,
        data: {
          emailStatus: event.emailStatus,
        },
      };
    }
  };

  addCard = (event: { ID: string }) => {
    const cards = (this.projection.cards || []) as string[];
    if (_.includes(cards, event.ID)) {
      this.updateCommand = null;
      this.ctx.logger.verbose(
        `user already has cardID ${event.ID} in the list. No need to add.`,
        cards,
      );
    } else {
      cards.push(event.ID);
      this.updateCommand = {
        append: "cards",
        key: this.projection.ID,
        data: {
          cards: [event.ID],
        },
      };
    }

    this.projection.cards = cards;
  };

  patchUser = (event: IUserPatchEventData) => {
    // apply in place, with validation, and prevent modifications to __proto__
    applyPatch(this.projection, event.patch, true, true, true);
  };

  createUser = async (event: IUserEventData) => {
    const user = structuredClone(event);
    user.cards = [];
    user.costCenters = user.costCenters || [];

    delete user.spotnanaPersonaType;
    delete user.creatorID;
    delete user.office;
    delete user.tmcDefaultApproverId;

    if (user.defaultApprover?.ID) {
      const approverID = user.defaultApprover.ID;
      const snapshot = await UserUtilities.getUserSnapshot(approverID, this.ctx);
      const approver = UserAdapter.transformUser(snapshot);
      user.defaultApprover = {
        ...user.defaultApprover,
        name: approver ? `${approver.firstName} ${approver.lastName}` : "",
      };
    }

    await Promise.allSettled(
      (user.defaultApproverSchedule ?? []).map(async (item) => {
        if (item.defaultApproverID) {
          const approverID = item.defaultApproverID;
          const snapshot = await UserUtilities.getUserSnapshot(approverID, this.ctx);
          const approver = UserAdapter.transformUser(snapshot);
          item.defaultApprover = {
            ID: approverID,
            name: approver ? `${approver.firstName} ${approver.lastName}` : "",
          };
        } else {
          delete item.defaultApprover;
        }
      }),
    );

    this.projection = user;
  };

  updateUser = async (event: IUserEventData) => {
    //Project the event.
    // ignore persisted changes
    if (event.changes) {
      delete event.changes;
    }

    // simple merge will not allow for removal of array values (like roles)
    _.mergeWith(this.projection, event, (objValue, srcValue, key) => {
      if (key === "cards") {
        return _.uniq([...objValue, ...srcValue]);
      }
      if (key === "defaultApproverSchedule") {
        return srcValue ?? objValue; // replace if new value is given
      }
      return [
        "roles",
        "costCenters",
        "delegateOf",
        "travelArrangerOf",
        "travelArrangerOfInfo",
        "travelPolicies",
        "loginRestricted",
      ].includes(key)
        ? srcValue // replace
        : undefined; // default merge
    });

    if (event.defaultApprover?.ID) {
      const approverID = event.defaultApprover.ID;
      const snapshot = await UserUtilities.getUserSnapshot(approverID, this.ctx);
      const approver = UserAdapter.transformUser(snapshot);
      this.projection.defaultApprover = {
        ...this.projection.defaultApprover,
        ID: approverID,
        name: approver ? `${approver.firstName} ${approver.lastName}` : "",
      };
    }

    if (event.defaultApproverSchedule) {
      await Promise.allSettled(
        (this.projection.defaultApproverSchedule ?? []).map(async (item) => {
          if (item.defaultApproverID) {
            const approverID = item.defaultApproverID;
            const snapshot = await UserUtilities.getUserSnapshot(approverID, this.ctx);
            const approver = UserAdapter.transformUser(snapshot);
            item.defaultApprover = {
              ID: approverID,
              name: approver ? `${approver.firstName} ${approver.lastName}` : "",
            };
          } else {
            delete item.defaultApprover;
          }
        }),
      );
    }

    const reimbursementPolicy = event.reimbursementPolicy?.toLowerCase() as
      | UserReimbursementPolicies
      | undefined;

    if (reimbursementPolicy) {
      switch (reimbursementPolicy) {
        case UserReimbursementPolicies.Indirect:
          this.projection.reimbursementPolicy = reimbursementPolicy;
          break;
        default:
          delete this.projection.reimbursementPolicy;
          break;
      }
    }

    if (event.ID && event.cardOrdering?.status) {
      this.updateCommand = {
        key: event.ID,
        data: {
          cardOrdering: {
            status: event.cardOrdering.status,
            cardApprovalRequestID: event.cardOrdering.cardApprovalRequestID,
          },
        },
      };
    } else if (event.ID && _.isNull(event.cardOrdering)) {
      this.updateCommand = {
        key: event.ID,
        data: {
          cardOrdering: null,
        },
      };
    }

    if (event.spotnanaPersonaType) {
      const { integrationInfo } = this.projection;
      if (integrationInfo) {
        const { spotnana } = integrationInfo;
        if (spotnana) {
          this.projection.integrationInfo = {
            ...integrationInfo,
            spotnana: {
              ...spotnana,
              persona: event.spotnanaPersonaType as SpotnanaIntegrationInfo["persona"],
            },
          };
        }
      }
    }

    delete this.projection["syncDefaultApproverId"];
    delete this.projection.office;
    delete this.projection["spotnanaPersonaType"];
    delete this.projection["costCentersDifference"];
  };

  deleteUser = () => {
    const user = this.projection;
    user.archived = true;
    if (
      this.ctx.user.hasToggle("web.ui.reimbursements.userpolicy") &&
      user.integrationInfo?.dwolla
    ) {
      user.reimbursementPolicy = UserReimbursementPolicies.Indirect;
    }

    this.projection = user;
  };

  addDeviceToken = (event) => {
    const user = this.projection;
    if (_.isEqual(event.platform, "ios")) {
      if (user.pushDeviceTokens) {
        if (user.pushDeviceTokens.ios) {
          const currentTokens = user.pushDeviceTokens.ios;
          currentTokens.push(event.platformARN);
          user.pushDeviceTokens.ios = _.uniq(currentTokens);
        } else {
          user.pushDeviceTokens.ios = [event.platformARN];
        }
      } else {
        user.pushDeviceTokens = {
          ios: [event.platformARN],
        };
      }
    } else if (_.isEqual(event.platform, "android")) {
      if (user.pushDeviceTokens) {
        if (user.pushDeviceTokens.android) {
          const currentTokens = user.pushDeviceTokens.android;
          currentTokens.push(event.platformARN);
          user.pushDeviceTokens.android = _.uniq(currentTokens);
        } else {
          user.pushDeviceTokens.android = [event.platformARN];
        }
      } else {
        user.pushDeviceTokens = {
          android: [event.platformARN],
        };
      }
    }
  };

  removeDeviceToken = (event) => {
    const user = this.projection;
    if (user.pushDeviceTokens) {
      if (_.isEqual(event.platform, "ios")) {
        if (user.pushDeviceTokens.ios) {
          _.remove(user.pushDeviceTokens.ios, (platformARN: any) => {
            return platformARN === event.platformARN;
          });

          //remove the property if empty
          if (_.isEmpty(user.pushDeviceTokens.ios)) {
            delete user.pushDeviceTokens.ios;

            if (_.isEmpty(user.pushDeviceTokens.android)) {
              delete user.pushDeviceTokens;
            }
          }
        }
      } else if (_.isEqual(event.platform, "android") && user.pushDeviceTokens.android) {
        _.remove(user.pushDeviceTokens.android, (platformARN: any) => {
          return platformARN === event.platformARN;
        });
        //remove the property if empty
        if (_.isEmpty(user.pushDeviceTokens.android)) {
          delete user.pushDeviceTokens.android;

          if (_.isEmpty(user.pushDeviceTokens.ios)) {
            delete user.pushDeviceTokens;
          }
        }
      }
    }
  };

  addUserToCostCenter = (event) => {
    // Check if costCenters property does not exists in the projection then add it
    if (!this.projection.costCenters) this.projection.costCenters = [];

    // Check if user already has cost center added
    const filteredCostCenters = _.filter(this.projection.costCenters, function (costCenter) {
      return costCenter.ID == event.costCenterID;
    });
    if (!filteredCostCenters || filteredCostCenters.length == 0) {
      this.updateCommand = {
        append: "costCenters",
        key: this.projection.ID,
        data: {
          costCenters: [{ ID: event.costCenterID, name: event.costCenterName }],
        },
      };
    } else {
      this.updateCommand = null;
      this.ctx.logger.verbose("Cost center is already present in user's costCenters list.", event);
    }
  };

  removeUserFromCostCenter = (event) => {
    if (this.projection.costCenters) {
      const { costCenters } = this.projection;

      const filteredCostCenters = _.filter(costCenters, function (costCenter) {
        return costCenter.ID != event.costCenterID;
      });

      this.projection.costCenters = filteredCostCenters;
    }
  };

  addFundingSource = (event) => {
    const user = this.projection;
    if (user.integrationInfo?.dwolla) {
      const dwollaInfo: IDwollaIntegration = user.integrationInfo.dwolla as IDwollaIntegration;

      if (
        dwollaInfo &&
        dwollaInfo.fundingSources.findIndex((f) => f.id === event.fundingSource.id) === -1
      ) {
        dwollaInfo.fundingSources.push(event.fundingSource);
      }
    }
  };

  removeFundingSource = (event) => {
    const user = this.projection;
    if (user.integrationInfo?.dwolla) {
      const dwollaInfo: IDwollaIntegration = user.integrationInfo.dwolla as IDwollaIntegration;

      if (dwollaInfo) {
        const { id } = event.fundingSource;
        dwollaInfo.fundingSources = dwollaInfo.fundingSources.filter((fs) => fs.id !== id);
      }
    }
  };

  // This has to remain until all orgs are migrated to "release-effective-approver" feature.
  // Currently "release-effective-approver" is not compatible with HR Connect,
  // so two features need to become compatible first
  projectRule = async (event) => {
    if (event.type === "expenses.approval.setApprover.default") {
      const actions = event.evaluation?.actions?.filter(
        (x) => x.operator === "setApproverToSpecificUser",
      );

      const isEffectiveDefaultApproverEnabled = await this.ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: this.projection.orgID! },
        },
        "release-effective-approver",
      );

      if (isEffectiveDefaultApproverEnabled) return;

      if (actions && actions.length === 1 && actions[0].approver?.ID) {
        const approverID = actions[0].approver.ID;
        const snapshot = await UserUtilities.getUserSnapshot(approverID, this.ctx);
        const approver = UserAdapter.transformUser(snapshot);
        this.projection.defaultApprover = {
          ID: approverID,
          name: approver ? `${approver.firstName} ${approver.lastName}` : "",
          ruleID: event.ID,
        };
      } else if (actions && actions.length <= 1) {
        this.projection.defaultApprover = {
          ruleID: event.ID,
        };
      }
    }
  };

  renameCostCenterName = (event) => {
    const isNameUpdate = typeof event.name === "string";
    if (!isNameUpdate) {
      return;
    }

    const costCenters = this.projection?.costCenters;
    const defaultCostCenter = this.projection?.defaultCostCenter;
    const insightsViewerOfCostCenters = this.projection?.insightsViewerOf?.["costCenters"];
    const updatedCostCenter = costCenters?.find((cc) => cc.ID === event.ID);
    const insightsViewerOfCostCenter = insightsViewerOfCostCenters?.find(
      (cc) => cc.ID === event.ID,
    );

    if (updatedCostCenter) {
      updatedCostCenter.name = event.name;
    }

    if (insightsViewerOfCostCenter) {
      insightsViewerOfCostCenter.name = event.name;
    }

    if (defaultCostCenter && defaultCostCenter.ID === event.ID) {
      defaultCostCenter.name = event.name;
    }
  };

  updateIntegrationInfo = (event) => {
    const { integrationInfo } = event;
    if (!this.projection.integrationInfo) {
      this.projection.integrationInfo = {};
    }

    _.mergeWith(
      this.projection.integrationInfo,
      integrationInfo,
      (_objValue, srcValue) => srcValue,
    );
  };

  // entityTypes of events that can be used by this projector
  static readonly EntityTypes: string[] = ["user", "card", "costCenter", "rule"];

  public static getUserIDFromEvent(
    ctx: IContext,
    event: IDBEventItem & { ID?: string },
    entityType?: string,
  ) {
    let userID: string | undefined;

    try {
      switch (entityType) {
        case "card":
          userID = event.data.cardholderID;
          break;
        case "costcenter":
          userID = event.data?.userID;
          break;
        case "rule":
          switch (event.data.type) {
            case "expenses.approval.setApprover.default":
              if (event.data.isDeleted) break;

              userID = event.data.evaluation?.conditions
                ?.filter((x) => x.property === "userID" && x.operator === "eq")
                ?.at(0)?.value;
              break;
          }
          break;
        case "user":
          userID = event.data.ID;
          break;
      }
    } catch (error) {
      ctx.logger.error(`Error getting user ID from event ${event?.ID || event?.key}`, { error });
    }
    return userID;
  }

  public static filterEventsByUserID(ctx: IContext, events: IDBEventItem[], userID: string) {
    return (
      events?.filter((event) => {
        const entityType = event.entityType?.toLowerCase();
        const eventType = event.eventType.toLowerCase();
        // cost center updates don't contain a user ID, but they might be relevant (rename) so we need to keep them
        if (entityType === "costcenter" && eventType === "rename") return true;

        return UserProjector.getUserIDFromEvent(ctx, event, entityType) === userID;
      }) ?? []
    );
  }
}
