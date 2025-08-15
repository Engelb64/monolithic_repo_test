import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { SQSEvent } from "aws-lambda";

import { CardFormat, CardProcessorEventTypes, ICard } from "@core/cards-sdk";
import {
  ApiResponse,
  CardReissuanceEmailFields,
  CIDError,
  EmailStatus,
  IUser,
  Time,
} from "@core/common";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import {
  AppLogger,
  CardsService,
  ContextDto,
  OrganizationsService,
  SQSClientService,
  UsersService,
} from "@core/nestjs-shared";
import { Conditions, IEvaluation } from "@core/rule-builder";

import {
  CARDS_PROCESSOR_QUEUE,
  createReminders,
  EMAIL_PROCESSOR_QUEUE,
  emailSupport,
  EnrichedReissuance,
  getTimeRange,
  IReminderNotification,
  IReminderTypeConfig,
  NOTIFICATIONS_PROCESSOR_QUEUE,
  ReminderContent,
  ReminderType,
  SendEmailReminderInput,
} from "../../consts";
import {
  ForcedReissuanceData,
  ReissuanceData,
  RenewalStatus,
} from "../reissuance/dto/reissuance.dto";
import { ReissuanceService } from "../reissuance/reissuance.service";

@Injectable()
export class CommunicationsService {
  private readonly CS_EMAILS_BUCKET: string;
  // eslint-disable-next-line max-params
  constructor(
    private readonly logger: AppLogger,
    private readonly cardsService: CardsService,
    @Inject("FEATURE_FLAGS")
    private readonly featureFlags: () => LaunchDarklyClient,
    private readonly reissuanceService: ReissuanceService,
    private readonly sqsClient: SQSClientService,
    private readonly organizationsService: OrganizationsService,
    private readonly usersService: UsersService,
    private readonly configService: ConfigService,
  ) {
    this.CS_EMAILS_BUCKET = this.configService.get<string>("CS_EMAILS_BUCKET")!;
  }

  async forceRun(ctx: ContextDto, data: ForcedReissuanceData): Promise<ApiResponse> {
    let entity: EnrichedReissuance;
    try {
      entity = await this.enrichEntity(ctx, data);
    } catch (error) {
      this.logger.error(ctx, "Error enriching entity", {
        error: CIDError.exposeErrorProperties(error),
      });
      return ApiResponse.serverError();
    }

    if (data.monthsBeforeExpiry) entity.daysBeforeExpiry = data.monthsBeforeExpiry * 30;

    if (entity.daysBeforeExpiry === 0) {
      await this.handleReissuanceCompletion(ctx, entity);
    }
    const remindersConfig = await this.getReminderConfig(entity);
    if (!remindersConfig) {
      this.logger.error(ctx, "No reminders config found", { entity });
      ApiResponse.serverError("No reminders config found");
    }
    const formedReminders = createReminders({
      config: remindersConfig,
      CS_EMAILS_BUCKET: this.CS_EMAILS_BUCKET,
    });
    const reminderToSend: ReminderType[] = formedReminders.filter(
      (reminder) => reminder.id === data.forcedReminder,
    );
    if (reminderToSend?.length === 0) {
      this.logger.error(ctx, "No reminder found", { data });
      return ApiResponse.notFound("No reminder found");
    }
    this.logger.verbose(ctx, "Sending reminder", { reminderToSend, entity });
    const reminder = reminderToSend[0]!;
    if (reminder.type !== "email" && reminder.type !== "pushNotification") {
      this.logger.error(ctx, "Invalid reminder type", { reminder });
      return ApiResponse.serverError("Invalid reminder type");
    }
    const content = await reminder.content(entity);
    // verify data.receipients are in the org
    if (data.receipients) {
      data.receipients.forEach((userID) => {
        if (!entity.userMap[userID]) {
          this.logger.error(ctx, "User not found in org", { userID });
          return ApiResponse.invalidParameter("receipients");
        }
      });
    }
    let recipients: IUser[] = [];
    recipients = data.receipients
      ? await this.usersService.getBatchUsers_private(ctx, {
          userIDs: data.receipients,
          orgID: entity.orgID,
        })
      : reminder.receipients(entity);
    this.logger.verbose(ctx, "Content to send", { content, recipients });
    await this.send({ ctx, content, reminder, recipients, entity });
    return ApiResponse.noContent();
  }

  async run(ctx: ContextDto, data: ReissuanceData): Promise<ApiResponse> {
    let entity: EnrichedReissuance;
    try {
      entity = await this.enrichEntity(ctx, data);
    } catch (error) {
      this.logger.error(ctx, "Error enriching entity", {
        error: CIDError.exposeErrorProperties(error),
      });
      return ApiResponse.serverError();
    }
    if (entity.daysBeforeExpiry === 0) {
      await this.handleReissuanceCompletion(ctx, entity);
    }
    const remindersToSend: ReminderType[] = await this.getReminderToSend(ctx, entity);
    this.logger.verbose(ctx, "remindersToSend", { remindersToSend });
    await this.execute({ ctx, reminders: remindersToSend, entity });
    return ApiResponse.noContent();
  }

  async enrichEntity(ctx: ContextDto, entity: ReissuanceData): Promise<EnrichedReissuance> {
    const today = Time.parseDate(Time.now())?.startOf("day");

    const msBeforeExpiry = Time.parseDateTime(entity.expirationDate)!.diff(today!).milliseconds;
    const daysBeforeExpiry = Math.floor(msBeforeExpiry / (1000 * 60 * 60 * 24));
    let cards, users, org;
    try {
      const [allUsers, allCards, organization] = await Promise.all([
        this.usersService.getAll(ctx, { orgid: entity.orgID }),
        this.cardsService.get(ctx, {
          orgid: entity.orgID,
          status: ["open", "inactive", "issuedinactive", "fraudblocked"],
          limit: -1,
        }),
        this.organizationsService.get(ctx, entity.orgID),
      ]);
      cards = allCards;
      users = allUsers;
      org = organization;
      if (allCards?.length === 0) {
        this.handleAPIError({ ctx, orgID: entity.orgID, type: "cards", items: { allCards } });
      }
      if (allUsers?.length === 0) {
        this.handleAPIError({ ctx, orgID: entity.orgID, type: "users", items: { allUsers } });
      }
      if (!org) {
        this.handleAPIError({ ctx, orgID: entity.orgID, type: "organization", items: { org } });
      }
    } catch (error) {
      this.logger.error(ctx, "Error getting users or cards or org", {
        error: CIDError.exposeErrorProperties(error),
      });
    }
    const [usersByRole, userMap] = this.createUsersMap(users);
    const cardsMapByFormat = this.createCardsMapByFormat(cards);
    const usersWithPhysicalCards = cardsMapByFormat.physical.map(
      (card) => userMap[card.cardholderID!],
    );
    const usersWithVirtualCards = cardsMapByFormat.virtual.map(
      (card) => userMap[card.cardholderID!],
    );
    const usersWithUnverifiedAddress = usersWithPhysicalCards.filter(
      (user) => !user?.billingAddress?.isVerified,
    );

    const data = {
      ...entity,
      daysBeforeExpiry,
      userMap,
      usersByRole,
      cardsMapByFormat,
      hasActiveCards: cards?.length > 0,
      expirationDate: entity.expirationDate,
      hasUsersWithUnverifiedAddress: usersWithUnverifiedAddress?.length > 0,
      hasUsersWithVirtualCards: cardsMapByFormat?.virtual?.length > 0,
      usersWithUnverifiedAddress: usersWithUnverifiedAddress ?? [],
      accountCode: entity.programID,
      usersWithVirtualCards,
      userMapWithCards: cardsMapByFormat.allCardsByUserID,
      orgName: org.name,
    };
    const emailFields = this.getEmailFields(data);
    return { ...data, emailFields };
  }

  async handleSQSEvent(ctx: ContextDto, event: SQSEvent): Promise<ApiResponse> {
    for (const record of event.Records) {
      this.logger.verbose(ctx, "Processing SQS event", { event });
      const message = JSON.parse(record.body);

      const { orgID, programID, force } = message;
      if (!orgID) {
        this.logger.error(ctx, "Missing orgID in message", { message });
        return ApiResponse.invalidParameter("orgID");
      }
      const releaseCardReissuanceEnabled = await this.featureFlags().getFlagValue(
        {
          organization: { key: orgID },
        },
        "release-card-reissuance-backend",
      );
      if (!releaseCardReissuanceEnabled) {
        this.logger.verbose(ctx, "Card reissuance is not enabled for this organization", {
          orgID,
        });
        return ApiResponse.ok("Card reissuance is not enabled for this organization");
      }
      // @ts-expect-error TS2339
      ctx.user = {
        ID: "CARDS-REISSUANCE-SERVICE",
        loginID: "cards-reissuance-service@centerid.com",
        roles: ["CR"],
        orgID,
      };

      if (!programID) {
        this.logger.error(ctx, "No active reissuances found for org", { orgID });
        return ApiResponse.notFound("No active reissuances found for org");
      }

      if (force) {
        await this.forceRun(ctx, message);
      }
      if (message) await this.run(ctx, message);
    }
    return ApiResponse.noContent();
  }

  async getReminderConfig(entity: EnrichedReissuance): Promise<IReminderTypeConfig> {
    const config = await this.featureFlags().getFlagValue(
      {
        organization: { key: entity.orgID },
      },
      "configure-card-reissuance-timeline",
    );

    if (!config) {
      throw new Error("Unable to load automation tolerances config. Value is undefined.");
    }
    return config;
  }

  async getReminderToSend(ctx: ContextDto, entity: EnrichedReissuance): Promise<ReminderType[]> {
    const remindersToSend: ReminderType[] = [];
    const remindersConfig = await this.getReminderConfig(entity);
    if (!remindersConfig) {
      this.logger.error(ctx, "No reminders config found", { entity });
      ApiResponse.serverError("No reminders config found");
    }
    const formedReminders = createReminders({
      config: remindersConfig,
      CS_EMAILS_BUCKET: this.CS_EMAILS_BUCKET,
    });
    for (const reminder of formedReminders) {
      const conditions: IEvaluation = {
        conditions: reminder.conditions,
        if: reminder.if,
      };
      if (Conditions.match(entity, conditions)) {
        remindersToSend.push(reminder);
      }
    }
    return remindersToSend;
  }

  async updateCardReissuanceEntity({
    ctx,
    entity,
    reminder,
  }: {
    ctx: ContextDto;
    entity: EnrichedReissuance;
    reminder: ReminderType;
  }): Promise<void> {
    const { programID, renewalStatus, isActive, expirationYYMM, remindersSent } = entity;
    this.logger.verbose(ctx, "Updating card reissuance entity", {
      programID,
      renewalStatus,
      isActive,
      expirationYYMM,
      reminder,
    });
    await this.reissuanceService.updateEntity(ctx, programID, {
      renewalStatus,
      isActive,
      expirationYYMM,
      remindersSent: { ...remindersSent, [reminder.id]: "true" },
    });
  }

  async execute({
    ctx,
    reminders,
    entity,
  }: {
    ctx: ContextDto;
    entity: EnrichedReissuance;
    reminders: ReminderType[];
  }): Promise<void> {
    // Update happens before we start sending reminders; this is to prevent sending reminders multiple times, but this could mean that if one email or PN fails, we won't retry from the beginning
    this.logger.verbose(ctx, "Sending reminders", { reminders, entity });
    for (const reminder of reminders) {
      await this.updateCardReissuanceEntity({ ctx, reminder, entity });
      const content = await reminder.content(entity);
      const recipients = reminder.receipients(entity);
      this.logger.verbose(ctx, "Content to send", { content, recipients });
      await this.send({ ctx, content, reminder, recipients, entity });
    }
  }

  async send({
    ctx,
    content,
    reminder,
    recipients,
    entity,
  }: {
    content: ReminderContent;
    ctx: ContextDto;
    entity: EnrichedReissuance;
    recipients: IUser[];
    reminder: ReminderType;
  }) {
    try {
      if (reminder.type === "email") {
        await this.sendEmail({ ctx, content: content as SendEmailReminderInput, recipients });
      } else if (reminder.type === "pushNotification") {
        await this.sendPushNotificationToUsers({
          ctx,
          content: content as IReminderNotification,
          recipients,
          entity,
          reminder,
        });
      }
    } catch (err) {
      this.logger.error(ctx, "Error sending reminder", {
        reminder,
        err: CIDError.exposeErrorProperties(err),
      });
    }
  }

  async sendEmail({
    ctx,
    content,
    recipients,
  }: {
    content: SendEmailReminderInput;
    ctx: ContextDto;
    recipients: IUser[];
  }) {
    const undeliverableEmails: string[] = [];
    for (const recipient of recipients) {
      if (recipient.emailStatus === EmailStatus.undeliverable) {
        undeliverableEmails.push(recipient.emailAddress);
      } else {
        const emailContent = {
          ...content,
          fields: {
            ...content.fields,
            userFirstName: recipient.firstName,
            userID: recipient.ID,
            orgID: recipient.orgID,
          },
          emails: [recipient.emailAddress],
        };
        this.logger.info(ctx, "?? Email content", { emailContent });
        try {
          const response = await this.sqsClient.send(
            { Message: emailContent as object },
            EMAIL_PROCESSOR_QUEUE,
          );
          this.logger.verbose(ctx, "Email sent to recipient", {
            recipient: recipient.emailAddress,
            response,
          });
        } catch (err) {
          this.logger.error(ctx, "Error sending email to recipient", {
            recipient,
            err: CIDError.exposeErrorProperties(err),
          });
        }
      }
    }
    if (undeliverableEmails?.length)
      this.logger.info(ctx, "Undeliverable emails", { undeliverableEmails });
  }

  async sendPushNotificationToUsers({
    ctx,
    content,
    recipients,
    reminder,
    entity,
  }: {
    content: IReminderNotification;
    ctx: ContextDto;
    entity: EnrichedReissuance;
    recipients: IUser[];
    reminder: ReminderType;
  }) {
    for (const recipient of recipients) {
      this.logger.info(ctx, "content, recipient at loop", { recipient, content });
      const { ID, fullName, emailAddress, firstName, lastName, loginID, pushDeviceTokens, orgID } =
        recipient;
      let notificationContent = {
        notification: {
          ...content,
          meta: content?.meta
            ? content?.meta({ entity, user: recipient, card: undefined })
            : () => ({}),
        },
        userID: ID,
        recipient: {
          ID,
          fullName,
          emailAddress,
          firstName,
          lastName,
          loginID,
          orgID,
          pushDeviceTokens,
        },
      };
      if (reminder.dedupRecipients) {
        await this.sendPushNotification({ ctx, recipient, notificationContent });
      } else {
        if (reminder.duplicateBy === "virtualCards") {
          const { userMapWithCards } = entity;
          const userCards = userMapWithCards[ID];
          if (userCards && userCards?.length > 1) {
            for (const card of userCards!) {
              this.logger.info(ctx, "Sending push notification for each card", {
                userCards,
                card,
                recipient,
              });
              if (card.cardFormat === CardFormat.virtual) {
                notificationContent = {
                  ...notificationContent,
                  notification: {
                    ...notificationContent.notification,
                    meta: content?.meta
                      ? content?.meta({ entity, user: recipient, card })
                      : () => ({}),
                  },
                };
                await this.sendPushNotification({ ctx, recipient, notificationContent });
              }
            }
            // unduped emails are not supported in physical cards yet
          }
        }
      }
    }
  }

  async sendPushNotification({
    ctx,
    recipient,
    notificationContent,
  }: {
    ctx: ContextDto;
    notificationContent: object;
    recipient: IUser;
  }) {
    try {
      const response = await this.sqsClient.send(
        { Message: notificationContent },
        NOTIFICATIONS_PROCESSOR_QUEUE,
      );
      this.logger.verbose(ctx, "Push notification sent to recipient", {
        notificationContent,
        recipient: recipient.ID,
        response,
      });
    } catch (err) {
      this.logger.error(ctx, "Error sending push notification to recipient", {
        recipient,
        err: CIDError.exposeErrorProperties(err),
      });
    }
  }

  createUsersMap(users: IUser[]): [Record<string, string[]>, Record<string, IUser>] {
    if (!Array.isArray(users)) throw new Error("No users found");

    const rolesMap: Record<string, string[]> = {};
    const userMap: Record<string, IUser> = {};
    users.forEach((user: IUser) => {
      userMap[user.ID] = user;
      user.roles.forEach((roleCode) => {
        if (!rolesMap[roleCode]) {
          rolesMap[roleCode] = [];
        } else if (roleCode && rolesMap[roleCode]) {
          rolesMap[roleCode].push(user.ID);
        }
      });
    });
    return [rolesMap, userMap];
  }

  createCardsMapByFormat(cards: ICard[]): {
    allCardsByUserID: Record<string, ICard[]>;
    physical: ICard[];
    virtual: ICard[];
  } {
    const cardsMap: {
      allCardsByUserID: Record<string, ICard[]>;
      physical: ICard[];
      virtual: ICard[];
    } = { physical: [], virtual: [], allCardsByUserID: {} };
    cards.forEach((card) => {
      if (card.cardFormat === CardFormat.physical) {
        cardsMap.physical.push(card);
      } else if (card.cardFormat === CardFormat.virtual) {
        cardsMap.virtual.push(card);
      }
      if (!cardsMap.allCardsByUserID[card.cardholderID!]) {
        cardsMap.allCardsByUserID[card.cardholderID!] = [];
      }
      if (cardsMap.allCardsByUserID[card.cardholderID!]) {
        cardsMap.allCardsByUserID[card.cardholderID!]?.push(card);
      }
    });
    return cardsMap;
  }

  getEmailFields({
    expirationDate,
    centralAddress,
    accountCode,
    orgName,
  }: EnrichedReissuance): Record<CardReissuanceEmailFields, string> {
    let endDay = Time.parseDateTime(expirationDate);
    if (!endDay || !endDay.isValid) {
      throw new Error(`Invalid expiration date: ${expirationDate}`);
    }
    endDay = endDay.startOf("day");
    const timeRangeForVCRenewal = { plus: 3, minus: 3 }; // days
    let shippingAddressOrganizationHTML = centralAddress?.address1
      ? `<br /><span key={"address1"}>${centralAddress["address1"] ?? "Placeholder"}</span>`
      : "";
    if (centralAddress?.address2) {
      shippingAddressOrganizationHTML += `<br /><span key={"address2"}>${
        centralAddress["address2"] ?? "Placeholder"
      }</span>`;
    }
    if (centralAddress?.city && centralAddress?.state && centralAddress?.postalCode) {
      shippingAddressOrganizationHTML += `<br /><span key={"city-state-zip"}>${
        centralAddress["city"] ?? "Placeholder"
      }, ${centralAddress["state"] ?? "Placeholder"} ${
        centralAddress["postalCode"] ?? "Placeholder"
      }, ${centralAddress["country"] ?? "Placeholder"}</span><br />`;
    }
    return {
      dateForSettingShippingPreference: endDay.minus({ days: 120 }).toFormat("MMMM dd, yyyy"), // 120 days before expiry
      dateForVerifyingShippingAddresses: endDay.minus({ days: 80 }).toFormat("MMMM dd, yyyy"), // 80 days before expiry
      dateForClosingCardsToPreventRenewal: endDay.minus({ days: 75 }).toFormat("MMMM dd, yyyy"), // 75 days before
      timeFrameForReceivingPhysicalCards: "30 days", // The email is sent 60 days before expiry; ETA of cards is 30 days before expiry
      // VC renewal is not a set date. It happens 2 - 3 days before or after the 60-day mark.
      timeFrameForReceivingVirtualCards: getTimeRange({
        from: 150,
        expected: 60,
        ...timeRangeForVCRenewal,
      }), // The email is sent on  150th day / EMAIL_SET_SHIPPING_PREFERENCE_SELECTION
      timeFrameForReceivingVirtualCardsFromReminder: getTimeRange({
        from: 135,
        expected: 60,
        ...timeRangeForVCRenewal,
      }), // The email is sent on the 135th day / EMAIL_SET_SHIPPING_PREFERENCE_REMINDER
      dateExpiration: endDay.toFormat("MMMM dd, yyyy"),
      shippingAddressOrganization: shippingAddressOrganizationHTML ?? "",
      emailSupport,
      userFirstName: "", // to be replaced in CommunicationsService.sendEmail
      orgName,
      accountCode,
    };
  }

  async handleReissuanceCompletion(
    ctx: ContextDto,
    entity: EnrichedReissuance,
  ): Promise<ApiResponse> {
    this.logger.info(ctx, "No days before expiry", { entity });
    const { accountCode, programID, isActive, expirationYYMM, orgID } = entity;
    try {
      if (Number.isNaN(Number(expirationYYMM))) {
        throw new Error(`expirationYYMM ${expirationYYMM} is not a number`);
      }
      const newExpirationYYMM = Number(expirationYYMM) + 400;
      await this.reissuanceService.updateEntity(ctx, programID, {
        renewalStatus: RenewalStatus.completed,
        isActive,
        expirationYYMM: newExpirationYYMM.toString(),
        previousExpirationYYMM: expirationYYMM,
      });

      try {
        await this.organizationsService.updateCardProgramExpiry({
          ctx,
          orgId: orgID,
          instanceID: programID,
          expirationYYMM: newExpirationYYMM.toString(),
        });
      } catch (err) {
        this.logger.error(ctx, "Error updating cardProgram expiry in organization", {
          err: CIDError.exposeErrorProperties(err),
        });
      }

      try {
        await this.sqsClient.send(
          {
            Message: {
              cardProgramInstanceID: accountCode,
              eventType: CardProcessorEventTypes.cardReissuanceCompleted,
              expirationYYMM: newExpirationYYMM.toString(),
              previousExpirationYYMM: expirationYYMM,
              orgID,
            } as object,
          },
          CARDS_PROCESSOR_QUEUE,
        );
      } catch (err) {
        this.logger.error(ctx, "Error informing cards service to update expiry", {
          err: CIDError.exposeErrorProperties(err),
        });
      }
    } catch (err) {
      this.logger.error(ctx, "Error updating reissuance entity", {
        err: CIDError.exposeErrorProperties(err),
      });
    }

    return ApiResponse.ok("Reissuance completed");
  }

  handleAPIError({
    ctx,
    orgID,
    type,
    items,
  }: {
    ctx: ContextDto;
    items: unknown;
    orgID: string;
    type: string;
  }): void {
    const text = `Error in getting ${type} for org ${orgID}`;
    this.logger.error(ctx, text, { [type]: items });
    throw new Error(text);
  }
}
