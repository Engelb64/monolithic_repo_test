import _ from "lodash";
import moment from "moment";

import { BookingType, Organizations, TMCName, type IOrganization } from "@core/center-sdk";
import {
  ApiResponse,
  CIDError,
  UserAdapter,
  Utils,
  type IApiResponse,
  type IContext,
} from "@core/common";
import { toMongoUUID } from "@core/mongo";
import type { ICondition } from "@core/rule-builder";
import { BaseTMC, PolicyMapper, type ExtendedPolicy, type SpotnanaTMC } from "@core/tmcs";

import { MongoTravelPolicy } from "./MongoTravelPolicy";
import { MongoTravelPolicyRuleGroup } from "./MongoTravelPolicyRuleGroup";
import Policies from "./Policies";
import {
  TravelPolicyOperations,
  TravelPolicyRuleType,
  type ITravelPolicy,
  type ITravelPolicyRuleGroup,
  type TMCSpotnanaOrgTravelPoliciesSyncSQSErrorDLQMsg,
} from "./Types";

export class TMCTravelPolicies {
  static async processTravelPoliciesSync(ctx: IContext, body): Promise<IApiResponse> {
    const { orgID, tmcName, org: orgInput } = body;
    let org = orgInput;
    ctx.logger.verbose("Contents body:", { tmcName, orgID, org });

    // set ctx orgID so everything works properly
    ctx.user.orgID = orgID;

    // SQS pathway should provide org data since a call to the organizations service enqueues this message.
    // However, manual API request doesn't need to send org data
    if (_.isEmpty(org)) {
      ctx.logger.verbose(`Org data is not provided. Getting: ${orgID}.`);
      try {
        org = await Organizations.getOrganization(orgID, ctx, true);
      } catch (err) {
        const errMsg = `Error in getting org data: ${orgID}`;
        ctx.logger.error(errMsg, { error: err });
        await ctx.params?.TMCOrgTravelPoliciesSyncDLQClient.send(errMsg, orgID);
        return ApiResponse.serviceUnavailable(errMsg);
      }
    }

    // Each TMC will have its own process
    switch (tmcName) {
      case TMCName.spotnana:
        return await TMCTravelPolicies.syncSpotnanaTravelPolicies(ctx, orgID, org);
      default:
        throw new Error(`Attempt to sync org trips for unrecognized TMC: ${tmcName}`);
    }
  }

  static async patchTravelPolicies({
    ctx,
    orgID,
    policyID,
    operation,
  }: {
    ctx: IContext;
    operation: TravelPolicyOperations;
    orgID: string;
    policyID: string;
  }) {
    try {
      const tmcName = TMCName.spotnana;

      const org = await Organizations.getOrganization(orgID, ctx, true);
      const TMCClient = BaseTMC.createTMCClient(ctx, tmcName, org);
      const travelPolicy = new MongoTravelPolicy(ctx);
      const tmcOrgID = org.partnerFields?.[TMCClient.tmcName]?.orgID;
      if (!tmcOrgID) return ApiResponse.invalidRequest(`Org ${orgID} doesn't have integration`);

      switch (operation) {
        case TravelPolicyOperations.Add:
        case TravelPolicyOperations.Update: {
          const policy = (await Policies.getPolicyById(
            tmcOrgID,
            policyID,
            TMCClient,
          )) as ExtendedPolicy;
          const mappedPolicy: ITravelPolicy = new PolicyMapper().mapPolicy(ctx, policy, tmcName);
          const spotnanaUserIds: string[] = [];
          const spotnanaCCIds: string[] = [];
          const centerCCIds = {};
          const centerUserIds = {};

          const userCond = this.getPolicyCondition("userID", mappedPolicy.conditions);
          const ccCond = this.getPolicyCondition("costCenterID", mappedPolicy.conditions);
          if (userCond) {
            spotnanaUserIds.push(...(userCond.value as string[]));
          }
          if (ccCond) {
            spotnanaCCIds.push(...(ccCond.value as string[]));
          }

          if (spotnanaCCIds?.length) {
            try {
              const request = Utils.getLambdaServiceRequest(
                "costcenters",
                3,
                0,
                "POST",
                "/v3.0/tmc/private",
                ctx,
              );
              request.queryParams = { orgid: orgID, tmc: tmcName };
              request.body = { ids: _.uniq(spotnanaCCIds) };
              const response = await request.send();
              if (response?.length) {
                response.forEach((item) => {
                  centerCCIds[item.integrationInfo[tmcName]?.externalID] = item.ID;
                });
              }
            } catch (err) {
              ctx.logger.error(
                `Failed getting cost centers of travel policies for org ${orgID} from ${tmcName} since`,
                { error: err },
              );
            }
          }

          if (spotnanaUserIds?.length) {
            try {
              const request = Utils.getLambdaServiceRequest(
                "users",
                3,
                0,
                "POST",
                "/v3.0/tmc/private",
                ctx,
              );
              request.queryParams = { orgid: orgID, tmc: tmcName };
              request.body = { ids: _.uniq(spotnanaUserIds) };
              let response = await request.send();
              if (response?.length) {
                response = UserAdapter.transformUsers(response);
                response.forEach((item) => {
                  centerUserIds[item?.integrationInfo[tmcName]?.externalID] = item.key;
                });
              }
            } catch (err) {
              ctx.logger.error(
                `Failed getting users of travel policies for org ${orgID} from ${tmcName} since`,
                {
                  error: err,
                },
              );
            }
          }
          await TMCTravelPolicies.deleteAllTravelSources(ctx, orgID, mappedPolicy.ID);
          this.mutatePolicy(mappedPolicy, centerCCIds, centerUserIds);
          const vehicleRentalPolicyGroup = await TMCTravelPolicies.insertTravelRules({
            ctx,
            rules: mappedPolicy.rules?.find((el) => el.type === "carPolicyRules")?.rules,
            name: "Car rental policy",
            type: TravelPolicyRuleType.vehicleRental,
            tmcType: tmcName,
            orgID,
            policyID: mappedPolicy.ID,
          });
          const hotelPolicyGroup = await TMCTravelPolicies.insertTravelRules({
            ctx,
            rules: mappedPolicy.rules?.find((el) => el.type === "hotelPolicyRules")?.rules,
            name: "Hotel policy",
            type: TravelPolicyRuleType.hotel,
            tmcType: tmcName,
            orgID,
            policyID: mappedPolicy.ID,
          });
          const airPolicyGroup = await TMCTravelPolicies.insertTravelRules({
            ctx,
            rules: mappedPolicy.rules?.find((el) => el.type === "airPolicyRules")?.rules,
            name: "Airfare policy",
            type: TravelPolicyRuleType.airfare,
            tmcType: tmcName,
            orgID,
            policyID: mappedPolicy.ID,
          });

          await TMCTravelPolicies.upsertTravelPolicy({
            ctx,
            policy: mappedPolicy,
            sourceIDs: [
              {
                sourceName: BookingType.airfare,
                sourceID: {
                  ID: toMongoUUID(airPolicyGroup.ID),
                  orgID: toMongoUUID(orgID),
                },
              },
              {
                sourceName: BookingType.hotel,
                sourceID: {
                  ID: toMongoUUID(hotelPolicyGroup.ID),
                  orgID: toMongoUUID(orgID),
                },
              },
              {
                sourceName: BookingType.vehicleRental,
                sourceID: {
                  ID: toMongoUUID(vehicleRentalPolicyGroup.ID),
                  orgID: toMongoUUID(orgID),
                },
              },
            ],
            orgID,
          });
          break;
        }

        case TravelPolicyOperations.Remove: {
          await TMCTravelPolicies.deleteAllTravelSources(ctx, orgID, policyID);
          await travelPolicy.delete(policyID);
          break;
        }
        default: {
          return ApiResponse.invalidRequest(`${operation} is not valid operation`);
        }
      }
      return ApiResponse.noContent();
    } catch (err) {
      const errMsg = `Error in patch travel policies: ${orgID}`;
      ctx.logger.error(errMsg, { error: err });
      return ApiResponse.serviceUnavailable(errMsg);
    }
  }

  static async deleteAllTravelSources(
    ctx: IContext,
    orgID: string,
    policyID: string,
  ): Promise<void> {
    const travelPolicyGroup = new MongoTravelPolicyRuleGroup(ctx);
    await travelPolicyGroup.deleteMany({
      policyID: toMongoUUID(policyID),
      "_id.orgID": toMongoUUID(orgID),
    });
  }

  static getPolicyCondition(prop: string, conditions?: ICondition[]) {
    return conditions?.find((con) => con?.property === prop && (con?.value as string[])?.length);
  }

  static transformCondition(condition: ICondition, hashMap: object) {
    return (condition.value as string[])
      .map((val) => {
        return hashMap[val];
      })
      .filter(Boolean);
  }

  static mutatePolicy(policy: ITravelPolicy, centerCCIds: object, centerUserIds: object) {
    const ccCond = this.getPolicyCondition("costCenterID", policy.conditions);
    const userCond = this.getPolicyCondition("userID", policy.conditions);
    if (ccCond) {
      ccCond.value = this.transformCondition(ccCond, centerCCIds);
    }

    if (userCond) {
      userCond.value = this.transformCondition(userCond, centerUserIds);
    }
  }

  static async syncSpotnanaTravelPolicies(ctx: IContext, orgID: string, org: IOrganization) {
    const tmcName = TMCName.spotnana;

    let TMCClient: SpotnanaTMC;
    try {
      TMCClient = BaseTMC.createTMCClient(ctx, tmcName, org);
    } catch (err) {
      ctx.logger.error(`Error in creating a TMC client: ${tmcName}`, { error: err });
    }

    // @ts-expect-error TS2454
    if (org && TMCClient) {
      try {
        ctx.logger.info("fetching travel policies from client");
        const policies = await Policies.getAllOrganizationPolicies(org, tmcName, ctx);
        if (policies?.length) {
          const skipUpdatePolicies = [];
          const travelPolicy = new MongoTravelPolicy(ctx);
          const [allPolicyDetails, existingOrgPolicies] = await Promise.all([
            Policies.getAllOrgPoliciesDetails({
              tmc: tmcName,
              organization: org,
              policyIds: policies.map((item) => item.ID),
              ctx,
            }),
            travelPolicy.getAll(),
          ]);

          for (const item of allPolicyDetails) {
            // @ts-expect-error TS2339
            const mongoPolicy = existingOrgPolicies.find((el) => el.ID === item.id);

            if (
              mongoPolicy &&
              // @ts-expect-error TS2339
              !moment(item?.updatedAt?.iso8601).diff(moment(mongoPolicy.updatedDateTime), "seconds")
            ) {
              // @ts-expect-error TS2345
              skipUpdatePolicies.push(item.id);
            }
          }

          const tmcPolicies = allPolicyDetails.filter(
            // @ts-expect-error TS2345
            (item) => !skipUpdatePolicies.includes(item.id),
          );

          const deleteUpsertEntity = {
            policiesToDelete: [],
            policiesToUpsert: tmcPolicies.map((item) => {
              return new PolicyMapper().mapPolicy(ctx, item, tmcName);
            }),
          };

          const filteredPolicies = existingOrgPolicies.filter(
            // @ts-expect-error TS2345
            (item) => !skipUpdatePolicies.includes(item.ID),
          );

          for (const existingPolicy of filteredPolicies) {
            const foundMappedPolicy = deleteUpsertEntity.policiesToUpsert.find(
              (mappedPol) => mappedPol.ID === existingPolicy.ID,
            );

            if (!foundMappedPolicy) {
              // @ts-expect-error TS2345
              deleteUpsertEntity.policiesToDelete.push(existingPolicy);
            }
          }

          for (const item of deleteUpsertEntity.policiesToDelete) {
            // @ts-expect-error TS2339
            await TMCTravelPolicies.deleteAllTravelSources(ctx, orgID, item.ID);
            // @ts-expect-error TS2339
            await travelPolicy.delete(item.ID);
          }
          const spotnanaUserIds: string[] = [];
          const spotnanaCCIds: string[] = [];
          deleteUpsertEntity.policiesToUpsert.forEach((pol) => {
            const userCond = this.getPolicyCondition("userID", pol.conditions);
            const ccCond = this.getPolicyCondition("costCenterID", pol.conditions);
            if (userCond) {
              spotnanaUserIds.push(...(userCond.value as string[]));
            }
            if (ccCond) {
              spotnanaCCIds.push(...(ccCond.value as string[]));
            }
          });

          const centerCCIds = {};
          const centerUserIds = {};

          if (spotnanaCCIds?.length) {
            try {
              const request = Utils.getLambdaServiceRequest(
                "costcenters",
                3,
                0,
                "POST",
                "/v3.0/tmc/private",
                ctx,
              );
              request.queryParams = { orgid: orgID, tmc: tmcName };
              request.body = { ids: _.uniq(spotnanaCCIds) };
              const response = await request.send();
              if (response?.length) {
                response.forEach((item) => {
                  centerCCIds[item.integrationInfo[tmcName]?.externalID] = item.ID;
                });
              }
            } catch (err) {
              ctx.logger.error(
                `Failed getting cost centers of travel policies for org ${orgID} from ${tmcName} since`,
                { error: err },
              );
            }
          }

          if (spotnanaUserIds?.length) {
            try {
              const request = Utils.getLambdaServiceRequest(
                "users",
                3,
                0,
                "POST",
                "/v3.0/tmc/private",
                ctx,
              );
              request.queryParams = { orgid: orgID, tmc: tmcName };
              request.body = { ids: _.uniq(spotnanaUserIds) };
              let response = await request.send();
              if (response?.length) {
                response = UserAdapter.transformUsers(response);
                response.forEach((item) => {
                  centerUserIds[item?.integrationInfo[tmcName]?.externalID] = item.key;
                });
              }
            } catch (err) {
              ctx.logger.error(
                `Failed getting users of travel policies for org ${orgID} from ${tmcName} since`,
                {
                  error: err,
                },
              );
            }
          }

          for (const item of deleteUpsertEntity.policiesToUpsert) {
            await TMCTravelPolicies.deleteAllTravelSources(ctx, orgID, item.ID);
            this.mutatePolicy(item, centerCCIds, centerUserIds);
            const vehicleRentalPolicyGroup = await TMCTravelPolicies.insertTravelRules({
              ctx,
              rules: item.rules.find((el) => el.type === "carPolicyRules")?.rules,
              name: "Car rental policy",
              type: TravelPolicyRuleType.vehicleRental,
              tmcType: tmcName,
              orgID,
              policyID: item.ID,
            });
            const hotelPolicyGroup = await TMCTravelPolicies.insertTravelRules({
              ctx,
              rules: item.rules.find((el) => el.type === "hotelPolicyRules")?.rules,
              name: "Hotel policy",
              type: TravelPolicyRuleType.hotel,
              tmcType: tmcName,
              orgID,
              policyID: item.ID,
            });
            const airPolicyGroup = await TMCTravelPolicies.insertTravelRules({
              ctx,
              rules: item.rules.find((el) => el.type === "airPolicyRules")?.rules,
              name: "Airfare policy",
              type: TravelPolicyRuleType.airfare,
              tmcType: tmcName,
              orgID,
              policyID: item.ID,
            });

            await TMCTravelPolicies.upsertTravelPolicy({
              ctx,
              policy: item,
              sourceIDs: [
                {
                  sourceName: BookingType.airfare,
                  sourceID: {
                    ID: toMongoUUID(airPolicyGroup.ID),
                    orgID: toMongoUUID(orgID),
                  },
                },
                {
                  sourceName: BookingType.hotel,
                  sourceID: {
                    ID: toMongoUUID(hotelPolicyGroup.ID),
                    orgID: toMongoUUID(orgID),
                  },
                },
                {
                  sourceName: BookingType.vehicleRental,
                  sourceID: {
                    ID: toMongoUUID(vehicleRentalPolicyGroup.ID),
                    orgID: toMongoUUID(orgID),
                  },
                },
              ],
              orgID,
            });
          }
        }
      } catch (err) {
        const error = new CIDError(
          `Spotnana API error in getting list of travel policies for org ${orgID} from ${tmcName} since`,
          { cause: err, details: { orgID, tmcName } },
        );
        ctx.logger.error(error.message, { error });
        const orgTravelPoliciesSyncErrMsg: TMCSpotnanaOrgTravelPoliciesSyncSQSErrorDLQMsg = {
          error,
          orgID,
          externalOrgID: org.partnerFields?.spotnana?.orgID,
        };
        await ctx.params?.TMCOrgTravelPoliciesSyncDLQClient.send(
          orgTravelPoliciesSyncErrMsg,
          org.ID,
        );
      }
    }

    ctx.logger.verbose(`Finished syncing travel policies for ${orgID}`);
    // always report success so no one else attempt to process
    return ApiResponse.noContent();
  }

  static async insertTravelRules({
    ctx,
    rules,
    name,
    type,
    tmcType,
    orgID,
    policyID,
  }: {
    ctx: IContext;
    name: string;
    orgID: string;
    policyID: string;
    rules;
    tmcType: TMCName;
    type: TravelPolicyRuleType;
  }): Promise<ITravelPolicyRuleGroup> {
    const travelPolicyGroup = new MongoTravelPolicyRuleGroup(ctx);
    const insertObj: ITravelPolicyRuleGroup = {
      ID: Utils.newID(),
      orgID,
      policyID,
      name,
      type,
      tmcType,
      rules,
    };

    return await travelPolicyGroup.upsert(insertObj);
  }

  static async upsertTravelPolicy({
    ctx,
    policy,
    sourceIDs,
    orgID,
  }: {
    ctx: IContext;
    orgID: string;
    policy: ITravelPolicy;
    sourceIDs;
  }): Promise<ITravelPolicy> {
    const travelPolicy = new MongoTravelPolicy(ctx);
    const upsertObj: ITravelPolicy = {
      ID: policy.ID,
      orgID,
      name: policy.name,
      type: policy.type,
      tmcType: policy.tmcType,
      conditions: policy.conditions,
      updatedDateTime: policy.updatedDateTime,
      sourceIDs,
    };

    return await travelPolicy.upsert(upsertObj);
  }
}
