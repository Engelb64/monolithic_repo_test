import { Inject, Injectable } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { ConditionsOrFilters } from "dynamodb-toolbox/dist/cjs/classes/Entity/types";

import { CardProgramReissuanceScenarios } from "@core/cards-sdk";
import { Card } from "@core/center-sdk";
import { ApiResponse, CardReissuanceReminders, CIDError, Utils } from "@core/common";
import { HRISUtilsPure } from "@core/common/src/classes/HRISUtils";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { MetricsService } from "@core/metric-events/src/server/gateways/nestjs";
import {
  AppLogger,
  CardsService,
  ContextDto,
  OrganizationsService,
  SQSClientService,
  UsersService,
} from "@core/nestjs-shared";
import { ComdataAPINest } from "@core/processor-client";

import {
  CARD_REISSUANCE_COMMUNICATIONS,
  CARD_REISSUANCE_CREATOR,
  remindersTestSchedule,
} from "../../consts";
import {
  ForcedReissuanceData,
  ReissuanceDto,
  RenewalStatus,
  TriggerTestDto,
  UpdatableReissuanceDto,
  UpdatableReissuanceShippingPreference,
} from "./dto/reissuance.dto";
import { ShippingPreference } from "./dto/shipping-preference.dto";
import { ICardReissuanceSchema, ReissuanceRepository } from "./reissuance.repository";

@Injectable()
export class ReissuanceService {
  // eslint-disable-next-line max-params
  constructor(
    private readonly reissuanceRepository: ReissuanceRepository,
    private readonly logger: AppLogger,
    private readonly sqsClient: SQSClientService,
    private readonly organizationsService: OrganizationsService,
    private readonly cardsService: CardsService,
    private readonly metricsService: MetricsService,

    @Inject("FEATURE_FLAGS")
    private readonly featureFlags: () => LaunchDarklyClient,

    @Inject("COMDATA_API")
    private readonly comdataAPI: (ctx: ContextDto) => ComdataAPINest,
    private readonly usersService: UsersService,
  ) {}

  async getStatus(): Promise<ApiResponse> {
    return new Promise((resolve) => {
      resolve(ApiResponse.notImplemented());
    });
  }

  async prepareNewEntity(
    ctx: ContextDto,
    {
      cardProgramID,
      orgID,
    }: {
      cardProgramID: string;
      orgID: string;
    },
  ) {
    const [accountCode, customerID] = cardProgramID.split("|");

    const response = await this.comdataAPI(ctx).customerIdListing([], [customerID!], 0);
    const { records } = response;
    if (records.CustIdListingRecords?.length === 0) {
      this.logger.verbose(ctx, "no records found for customer", { accountCode, customerID });
      throw ApiResponse.notFound();
    }
    const [customerRecord] = records.CustIdListingRecords || [];
    if (!customerRecord?.customerIdCardExpirationDate) {
      this.logger.verbose(ctx, "no expiration date found for customer", {
        accountCode,
        customerID,
      });
      throw ApiResponse.notFound("no expiration date found for customer");
    }

    return {
      expirationYYMM: customerRecord.customerIdCardExpirationDate,
      isActive: true,
      programID: cardProgramID,
      renewalStatus: RenewalStatus.none,
      orgID,
    };
  }

  async addEntity(ctx: ContextDto, reissuance: ReissuanceDto): Promise<void> {
    const createReissuanceParams = this.formatReissuanceParams(ctx, reissuance);
    if (
      ctx.service?.includes(CARD_REISSUANCE_CREATOR) ||
      ctx.user.roles.includes("CR") ||
      (ctx.user.roles.includes("FM") && ctx.user.orgID === createReissuanceParams.orgID)
    ) {
      await this.reissuanceRepository.entity.put(createReissuanceParams);
    } else {
      throw new Error("User doesn't have permission to add a program");
    }
  }

  async deleteEntity(ctx: ContextDto, programID: string): Promise<void> {
    this.checkOrgIDforCR(ctx);
    const { orgID } = ctx.user;
    const deleteParams = {
      PK: `ORGID#${orgID}`,
      SK: `PROGRAMID#${programID}`,
    };
    await this.reissuanceRepository.entity.delete(deleteParams);
  }

  async updateEntity(
    ctx: ContextDto,
    programID: string,
    updates: UpdatableReissuanceDto & { forcePreferenceReset?: boolean },
  ): Promise<void> {
    this.checkOrgIDforCR(ctx);
    const reissuanceDTO = { ...updates, programID, orgID: ctx.user.orgID };
    const reissuanceChanges = this.formatReissuanceParams(ctx, reissuanceDTO);
    if (
      ctx.user.roles.includes("CR") ||
      (ctx.user.roles.includes("FM") && ctx.user.orgID === reissuanceChanges.orgID)
    ) {
      const existingReisuanceItems = await this.reissuanceRepository.table.query<
        ICardReissuanceSchema & { modifiedAt: string }
      >(reissuanceChanges.PK, {
        beginsWith: reissuanceChanges.SK,
      });
      if (
        !existingReisuanceItems ||
        existingReisuanceItems.Items?.length !== 1 ||
        !existingReisuanceItems.Items[0]
      ) {
        throw new Error("Entity not found");
      }
      const [existingReisuance] = existingReisuanceItems.Items;
      existingReisuance.modifiedAt = new Date().toISOString();
      this.logger.verbose(ctx, "updating entity", { reissuanceChanges, existingReisuance });
      const existingRemindersSent = structuredClone(existingReisuance.remindersSent);
      const changedRemindersSent = structuredClone(reissuanceChanges.remindersSent);
      delete reissuanceChanges.remindersSent; // prevent overwriting remindersSent

      const updatedEntity = {
        ...existingReisuance,
        ...reissuanceChanges,
        remindersSent: {
          ...existingRemindersSent,
          ...changedRemindersSent,
        },
      };
      if (updatedEntity.shippingPreference) {
        updatedEntity.shippingPreference.completedBy = [
          ...(existingReisuance.shippingPreference?.completedBy ?? []),
          ctx.user.ID,
        ];
      }
      if (updates.forcePreferenceReset) {
        updatedEntity.shippingPreference = undefined;
      }

      await this.reissuanceRepository.entity.put(updatedEntity);
    } else {
      throw new Error("User doesn't have permission to update a program");
    }
  }

  async updateShippingPreference(
    ctx: ContextDto,
    programID: string,
    data: UpdatableReissuanceShippingPreference,
  ) {
    this.checkOrgIDforCR(ctx);
    const { orgID, ID: userID } = ctx.user;
    const PK = `ORGID#${orgID}`;
    const SK = `PROGRAMID#${programID}`;
    const response = await this.reissuanceRepository.table.query<ICardReissuanceSchema>(PK, {
      beginsWith: SK,
    });
    const [reissuance] = response.Items ?? [];
    if (!reissuance) {
      throw new Error("Entity not found");
    }
    let completedBy = [userID];
    if (reissuance.shippingPreference?.completedBy) {
      completedBy = [...reissuance.shippingPreference.completedBy, userID];
    }

    reissuance.shippingPreference = {
      lastUpdated: new Date().toISOString(),
      preference: data.shippingPreference.preference,
      completedBy,
    };
    if (data.centralAddress) {
      reissuance.centralAddress = structuredClone(data.centralAddress);
    }

    const { ID: userId } = ctx.user;

    let hasHRConnect = false;

    try {
      const hasHRIS = await this.featureFlags().getFlagValue(
        {
          organization: { key: orgID },
        },
        "release-hr-connect",
      );

      if (hasHRIS && ctx.accessToken) {
        const hrConnectClient = new HRISUtilsPure();
        const employee = await hrConnectClient.getEmployee(userId, ctx.accessToken);
        hasHRConnect = !!employee;
      }
    } catch (err) {
      this.logger.error(ctx, "Failed to get employee from HR Connect", { error: err });
      hasHRConnect = false;
    }

    try {
      this.metricsService.cardRenewalPreferencesEdited(userId, {
        "shipping preference":
          data.shippingPreference.preference === ShippingPreference.central
            ? "mail to central address"
            : "mail to cardholders",
        "address verification method":
          data.shippingPreference.preference === ShippingPreference.individual_verified
            ? "spender"
            : "none",
        "hr connect unlink": hasHRConnect,
      });
    } catch (err) {
      this.logger.error(ctx, "Failed to send metric for card renewal preferences edited", {
        error: err,
      });
    }

    try {
      await this.reissuanceRepository.entity.put(reissuance);
    } catch (err) {
      this.logger.info(ctx, "Error updating shipping preference", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  async getEntitiesByOrg(ctx: ContextDto, programID = "") {
    this.checkOrgIDforCR(ctx);
    const { orgID } = ctx.user;
    const PK = `ORGID#${orgID}`;
    const skPrefix = `PROGRAMID#${programID}`;
    const response = await this.reissuanceRepository.table.query<ICardReissuanceSchema>(PK, {
      beginsWith: skPrefix,
    });
    const data = response.Items?.map((i) => this.formatResponse(i));
    return data ?? [];
  }

  async getAllEntitiesByDateRange(
    ctx: ContextDto,
    {
      startdate,
      enddate,
      status,
    }: { enddate?: string; startdate?: string; status?: RenewalStatus },
  ): Promise<ReissuanceDto[]> {
    // query the dynamodb table and stop until there's no lastEvaluatedKey
    this.logger.verbose(ctx, "getAllEntities", { startdate, enddate, status });
    let filters: ConditionsOrFilters | undefined = undefined;
    if (startdate && enddate) filters = { attr: "expirationDate", between: [startdate, enddate] };
    try {
      const data = await this.reissuanceRepository.table.scan<ICardReissuanceSchema>({
        index: "GSI1",
        filters,
      });
      this.logger.verbose(ctx, "getEntitiesByDateRange", { data });
      const response = data.Items?.map((i) => this.formatResponse(i));
      return response ?? [];
    } catch (err) {
      this.logger.error(ctx, "Error fetching card programs data", {
        err: CIDError.exposeErrorProperties(err),
      });
      throw new Error("Error fetching card programs data");
    }
  }

  async getEntitiesByDate(ctx: ContextDto, date) {
    if (ctx.user.roles.includes("CR") || ctx.user.roles.includes("FM")) {
      const GSI1PK = `EXPIRATION#${date}`;
      const response = await this.reissuanceRepository.table.query<ICardReissuanceSchema>(GSI1PK, {
        index: "GSI1",
      });
      let data = response.Items?.map((i) => this.formatResponse(i));

      if (ctx.user.roles.includes("FM")) {
        data = data?.filter((item) => item.orgID === ctx.user.orgID);
      }

      return data ?? [];
    } else {
      throw new Error("User doesn't have permission to get a program");
    }
  }

  private formatResponse(item: ICardReissuanceSchema): ReissuanceDto {
    const plain = {
      programID: item.programID,
      renewalStatus: item.renewalStatus,
      expirationYYMM: item.expirationYYMM,
      expirationDate: item.expirationDate,
      isActive: item.isActive,
      orgID: item.orgID,
      shippingPreference: item.shippingPreference,
      centralAddress: item.centralAddress,
    };
    return plainToInstance(ReissuanceDto, plain);
  }

  private formatReissuanceParams(
    ctx: ContextDto,
    reissuance: ReissuanceDto,
  ): ICardReissuanceSchema {
    const {
      centralAddress,
      expirationYYMM,
      isActive,
      programID,
      renewalStatus,
      shippingPreference,
      orgID,
      remindersSent,
    } = reissuance;
    const expirationDate = this.formatExpirationDate(expirationYYMM);

    const reissuanceParams: ICardReissuanceSchema = {
      PK: `ORGID#${orgID}`,
      SK: `PROGRAMID#${programID}`,
      "GSI1-PK": `EXPIRATION#${expirationDate}`,
      "GSI1-SK": `ORGID#${orgID}#PROGRAMID#${programID}`,
      expirationYYMM,
      expirationDate,
      isActive,
      programID,
      renewalStatus,
      orgID,
      ...(centralAddress && {
        centralAddress: {
          address1: centralAddress.address1,
          city: centralAddress.city,
          country: centralAddress.country,
          postalCode: centralAddress.postalCode,
          state: centralAddress.state,
          address: centralAddress.address,
          address2: centralAddress.address2,
          address3: centralAddress.address3,
        },
      }),
      ...(shippingPreference && {
        shippingPreference: {
          lastUpdated: new Date().toISOString(),
          preference: shippingPreference.preference,
          completedBy: [ctx.user.ID],
        },
      }),
    };
    if (remindersSent) {
      reissuanceParams.remindersSent = remindersSent;
    }
    return reissuanceParams;
  }

  formatExpirationDate(expiration: string): string {
    const [year, month] = [
      Number.parseInt(expiration.slice(0, 2), 10),
      Number.parseInt(expiration.slice(2), 10),
    ];
    const fullYear = year < 100 ? 2000 + year : year;
    const date = new Date(fullYear, month, 0);

    return date.toISOString().split("T")[0] ?? "";
  }

  private checkOrgIDforCR(ctx: ContextDto) {
    if (ctx.user.roles.includes("CR") && !Utils.isUUID(ctx.user.orgID)) {
      throw new Error("orgid query parameter is required for CR user");
    }
  }

  async triggerTest(ctx: ContextDto, body: TriggerTestDto) {
    const {
      includeReminders,
      reminder,
      monthsBeforeExpiry,
      orgID,
      userIDs,
      scenario,
      programID,
      resetSelection,
    } = body;
    this.logger.verbose(ctx, "triggerTest", {
      reminder,
      monthsBeforeExpiry,
      orgID,
      userIDs,
    });
    // @ts-expect-error TS2339
    ctx.user = {
      ID: "CARDS-REISSUANCE-SERVICE",
      loginID: "cards-reissuance-service@centerid.com",
      roles: ["CR"],
      orgID,
    };
    if (!orgID) {
      throw new Error("orgID is required");
    }
    if (monthsBeforeExpiry && scenario) {
      throw new Error("Only one value should be provided: monthsBeforeExpiry or scenario");
    }
    if (!userIDs) {
      throw new Error("userIDs are required");
    }

    const cardReissuanceData = await this.getEntitiesByOrg(ctx, programID);
    if (!cardReissuanceData[0]) {
      throw new Error("No card reissuance data found for org");
    }
    const [reissuanceData] = cardReissuanceData;

    const [expirationYYMM, previousExpirationYYMM] = Card.getNewExpiry({
      scenario,
      monthsToExpiry: monthsBeforeExpiry,
    });
    if (expirationYYMM) {
      this.logger.verbose(ctx, "Updating card reissuance management data");
      try {
        await this.updateEntity(ctx, reissuanceData.programID, {
          expirationYYMM,
          renewalStatus: RenewalStatus.prep,
          isActive: true,
          previousExpirationYYMM,
        });
      } catch (error) {
        this.logger.error(ctx, "Error updating card reissuance data", {
          error: CIDError.exposeErrorProperties(error),
        });
        return ApiResponse.serverError("Error updating card reissuance manager data");
      }
      this.logger.verbose(ctx, "Updating organization's expiry data");

      try {
        await this.organizationsService.updateCardProgramExpiry({
          ctx,
          orgId: orgID,
          instanceID: reissuanceData.programID,
          expirationYYMM,
        });
      } catch (err) {
        this.logger.error(ctx, "Error updating cardProgram expiry in organization", {
          err: CIDError.exposeErrorProperties(err),
        });
      }
      this.logger.verbose(ctx, "Updating card's expiry data for users", {
        userIDs,
      });

      let cardReferenceIDs: string[] = [];
      try {
        const allCards = await this.cardsService.get(ctx, {
          orgid: orgID,
          status: ["open", "inactive", "issuedinactive", "fraudblocked"],
          limit: -1,
        });

        cardReferenceIDs = allCards
          .filter((item) => userIDs?.includes(item.cardholderID))
          .map((item) => item.cardReferenceID);
      } catch (err) {
        this.logger.error(ctx, "Error getting cards for the org", {
          err: CIDError.exposeErrorProperties(err),
        });
      }

      // for all cards of the user
      for (const cardReferenceID of cardReferenceIDs) {
        try {
          // don't send calculated expirationYYMM to force recalculation to handle VC reissuance,
          // as it is updated earlier than the org and card-management entities
          await this.cardsService.updateExpiryCard(ctx, {
            orgid: orgID,
            cardReferenceID,
            monthsBeforeExpiry,
            scenario,
          });
        } catch (err) {
          this.logger.error(ctx, "Error updating cardProgram expiry in organization", {
            err: CIDError.exposeErrorProperties(err),
          });
        }
      }
    }

    if (includeReminders && monthsBeforeExpiry) {
      const remindersList = this.findReminders(ctx, {
        reissuanceData,
        monthsBeforeExpiry,
        overrideReminder: reminder,
      });
      if (remindersList?.length === 0) {
        this.logger.info(ctx, "No reminders found for the given scenario", {
          monthsBeforeExpiry,
          expirationYYMM,
        });
      }

      const updatedReissuanceData = await this.getEntitiesByOrg(ctx, programID);
      if (!updatedReissuanceData[0]) {
        throw new Error("No card reissuance data found for org");
      }
      const [newReissuanceData] = updatedReissuanceData;

      await this.sendReminders(ctx, {
        reissuanceData: newReissuanceData,
        remindersList,
        monthsBeforeExpiry,
        orgID,
        userIDs,
      });
    }

    if (resetSelection) {
      this.logger.verbose(ctx, "Resetting data");
      try {
        await this.updateEntity(ctx, reissuanceData.programID, {
          expirationYYMM,
          renewalStatus: RenewalStatus.prep,
          isActive: true,
          forcePreferenceReset: true,
        });
      } catch (error) {
        this.logger.error(ctx, "Error resetting shipping preference selection", {
          error: CIDError.exposeErrorProperties(error),
        });
        return ApiResponse.serverError("Error resetting shipping preference selection");
      }

      for (const userID of userIDs ?? []) {
        try {
          // don't send calculated expirationYYMM to force recalculation to handle VC reissuance,
          // as it is updated earlier than the org and card-management entities
          await this.usersService.patchUser(ctx, {
            userID,
            orgID,
            data: [
              {
                op: "replace",
                path: "/billingAddress/isChanged",
                value: false,
              },
              {
                op: "replace",
                path: "/billingAddress/isVerified",
                value: false,
              },
              {
                op: "replace",
                path: "/billingAddress/timestamp",
                value: new Date().toISOString(),
              },
            ],
          });
        } catch (err) {
          this.logger.error(ctx, "Error resetting user selection for reissuance", {
            err: CIDError.exposeErrorProperties(err),
          });
        }
      }
    }

    return ApiResponse.ok({ overrideReminder: reminder, monthsBeforeExpiry, orgID, userIDs });
  }

  private findReminders(
    ctx: ContextDto,
    {
      reissuanceData,
      monthsBeforeExpiry,
      overrideReminder,
    }: {
      monthsBeforeExpiry: number;
      overrideReminder: string | undefined;
      reissuanceData: ReissuanceDto;
    },
  ) {
    if (overrideReminder) return [overrideReminder];
    const {
      EMAIL_SHIPPING_CONFIRMATION_CENTRAL,
      EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_VERIFIED,
      EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_UNVERIFIED,
    } = CardReissuanceReminders;
    const reminders: string[] = remindersTestSchedule[monthsBeforeExpiry] ?? [];
    if (monthsBeforeExpiry === CardProgramReissuanceScenarios.approachingNewExpiration) {
      const shippingPreference = reissuanceData.shippingPreference?.preference;
      switch (shippingPreference) {
        case ShippingPreference.central:
          reminders.push(EMAIL_SHIPPING_CONFIRMATION_CENTRAL);
          break;
        case ShippingPreference.individual_verified:
          reminders.push(EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_VERIFIED);
          break;
        case ShippingPreference.individual_unverified:
          reminders.push(EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_UNVERIFIED);
          break;
        default:
          this.logger.error(
            ctx,
            `Forcing scenario month ${monthsBeforeExpiry} but shipping preference is not set`,
            { reissuanceData },
          );
      }
    }

    return reminders;
  }

  private async sendReminders(
    ctx: ContextDto,
    {
      reissuanceData,
      remindersList,
      monthsBeforeExpiry,
      orgID,
      userIDs,
    }: {
      monthsBeforeExpiry: number;
      orgID: string;
      reissuanceData: ReissuanceDto;
      remindersList: string[];
      userIDs: string[];
    },
  ) {
    for (const reminder of remindersList) {
      try {
        const message: ForcedReissuanceData = {
          ...reissuanceData,
          forcedReminder: reminder,
          monthsBeforeExpiry,
          orgID,
          receipients: userIDs,
          force: true,
        };
        await this.sqsClient.send(message, CARD_REISSUANCE_COMMUNICATIONS);
      } catch (error) {
        this.logger.error(ctx, "Error sending message for reminder", {
          error: CIDError.exposeErrorProperties(error),
        });
        return ApiResponse.serverError("Error in sending message to SQS");
      }
    }
  }
}
