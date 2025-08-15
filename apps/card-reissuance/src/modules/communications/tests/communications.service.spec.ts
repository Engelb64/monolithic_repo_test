import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { SQSEvent } from "aws-lambda";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiResponse, CardReissuanceReminders as R, RoleCode, Time } from "@core/common";
import { fake } from "@core/fake-data";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import {
  AppLogger,
  CardsService,
  OrganizationsService,
  SQSClientService,
  UsersService,
} from "@core/nestjs-shared";

import {
  emailSupport,
  EnrichedReissuance,
  IReminderTypeConfig,
  ReminderType,
} from "../../../consts";
import timeline from "../../../consts/timeline.json";
import { ReissuanceData, RenewalStatus } from "../../reissuance/dto/reissuance.dto";
import { ShippingPreference } from "../../reissuance/dto/shipping-preference.dto";
import { ReissuanceService } from "../../reissuance/reissuance.service";
import { fakeAddress } from "../../reissuance/tests/reissuance.service.spec";
import { CommunicationsService } from "../communications.service";

const enrichedEntity: EnrichedReissuance = {
  expirationDate: "2024-11-30",
  expirationYYMM: "2911",
  isActive: false,
  orgID: "ad9c29fa-aab7-4dba-9b46-70c2ebda142c",
  programID: "TEST-AC-ad9c29fa|TEST-CI-ad9c29fa",
  remindersSent: {},
  renewalStatus: RenewalStatus.none,
  cardsMapByFormat: { physical: [], virtual: [] },
  daysBeforeExpiry: 150,
  hasActiveCards: false,
  userMap: {},
  usersByRole: {},
  hasUsersWithUnverifiedAddress: false,
  hasUsersWithVirtualCards: false,
  usersWithUnverifiedAddress: [],
  accountCode: "TEST-AC-ad9c29fa",
  orgName: "Test Org",
  userMapWithCards: {},
};

describe("CommunicationsService", () => {
  let communicationService: CommunicationsService;
  let logger: AppLogger;
  let cardsService: CardsService;
  let usersService: UsersService;
  let organizationsService: OrganizationsService;
  let reissuanceService: ReissuanceService;
  let sqsClient: SQSClientService;
  let featureFlags: LaunchDarklyClient;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        {
          provide: AppLogger,
          useValue: {
            verbose: vi.fn(),
            error: vi.fn(),
          },
        },
        {
          provide: UsersService,
          useValue: {
            getAll: vi.fn().mockResolvedValue([]),
          },
        },
        {
          provide: CardsService,
          useValue: {
            get: vi.fn().mockResolvedValue([]),
          },
        },
        {
          provide: OrganizationsService,
          useValue: {
            get: vi.fn().mockResolvedValue([]),
          },
        },
        {
          provide: ReissuanceService,
          useValue: {
            updateEntity: vi.fn(),
          },
        },
        {
          provide: SQSClientService,
          useValue: {
            send: vi.fn(),
          },
        },
        {
          provide: "FEATURE_FLAGS",
          useValue: () => ({
            getFlagValue: vi.fn().mockResolvedValue({}),
          }),
        },
        CommunicationsService,
        {
          provide: ConfigService,
          useValue: {
            get: () => "http://localhost:3000/pipe.json",
          },
        },
      ],
    }).compile();

    communicationService = moduleRef.get<CommunicationsService>(CommunicationsService);
    logger = moduleRef.get<AppLogger>(AppLogger);
    cardsService = moduleRef.get<CardsService>(CardsService);
    usersService = moduleRef.get<UsersService>(UsersService);
    organizationsService = moduleRef.get<OrganizationsService>(OrganizationsService);
    reissuanceService = moduleRef.get<ReissuanceService>(ReissuanceService);
    sqsClient = moduleRef.get<SQSClientService>(SQSClientService);
    featureFlags = moduleRef.get("FEATURE_FLAGS")();
    vi.spyOn(communicationService, "getReminderConfig").mockResolvedValue(
      timeline as unknown as IReminderTypeConfig,
    );
  });

  it("should be defined", () => {
    expect(communicationService).toBeDefined();
    expect(logger).toBeDefined();
    expect(cardsService).toBeDefined();
    expect(organizationsService).toBeDefined();
    expect(usersService).toBeDefined();
    expect(reissuanceService).toBeDefined();
    expect(sqsClient).toBeDefined();
    expect(featureFlags).toBeDefined();
  });
  describe("run", () => {
    it("should enrich entity and execute reminders", async () => {
      const ctx = {} as any;
      const data = { orgID: "org1" } as ReissuanceData;
      const remindersToSend = [] as ReminderType[];

      vi.spyOn(communicationService, "enrichEntity").mockResolvedValue(enrichedEntity);
      vi.spyOn(communicationService, "getReminderToSend").mockResolvedValue(remindersToSend);
      const enrichEntityFunc = vi.spyOn(communicationService, "enrichEntity");
      const getReminderToSendFunc = vi.spyOn(communicationService, "getReminderToSend");
      const executeSpy = vi.spyOn(communicationService, "execute").mockResolvedValue();

      const response = await communicationService.run(ctx, data);

      expect(enrichEntityFunc).toHaveBeenCalledWith(ctx, data);
      expect(getReminderToSendFunc).toHaveBeenCalledWith(ctx, enrichedEntity);
      expect(executeSpy).toHaveBeenCalledWith({
        ctx,
        reminders: remindersToSend,
        entity: enrichedEntity,
      });
      expect(response).toEqual(ApiResponse.noContent());
    });
  });

  describe("enrichEntity", () => {
    it("should enrich entity with users and cards", async () => {
      const mockDate = "2024-10-31T00:00:00Z";
      vi.spyOn(Time, "now").mockReturnValue(mockDate);
      const ctx = {} as any;
      const res = await communicationService.enrichEntity(ctx, enrichedEntity);

      expect(res).toHaveProperty("daysBeforeExpiry", 30);
      expect(res).toHaveProperty("userMap");
      expect(res).toHaveProperty("usersByRole");
      expect(res).toHaveProperty("cardsMapByFormat");
      expect(res).toHaveProperty("hasActiveCards", false);
      expect(res).toHaveProperty("expirationDate", enrichedEntity.expirationDate);
    });
  });

  describe("handleSQSEvent", () => {
    it("should process SQS event and run reissuance", async () => {
      const ctx = {} as any;
      const event = {
        Records: [
          {
            body: JSON.stringify({ orgID: "org1", programID: "prog1" }),
          },
        ],
      } as SQSEvent;

      const runSpy = vi
        .spyOn(communicationService, "run")
        .mockResolvedValue(ApiResponse.noContent());

      const response = await communicationService.handleSQSEvent(ctx, event);

      expect(runSpy).toHaveBeenCalled();
      expect(response).toEqual(ApiResponse.noContent());
    });

    it("should return invalid parameter if orgID is missing", async () => {
      const ctx = {} as any;
      const event = {
        Records: [
          {
            body: JSON.stringify({ programID: "prog1" }),
          },
        ],
      } as SQSEvent;

      const response = await communicationService.handleSQSEvent(ctx, event);

      expect(response).toEqual(ApiResponse.invalidParameter("orgID"));
    });

    it("should return not found if programID is missing", async () => {
      const ctx = {} as any;
      const event = {
        Records: [
          {
            body: JSON.stringify({ orgID: "org1" }),
          },
        ],
      } as SQSEvent;

      // mock on this.featureFlags().getFlagValue
      vi.spyOn(featureFlags, "getFlagValue").mockResolvedValue(true);
      const response = await communicationService.handleSQSEvent(ctx, event);

      expect(response).toEqual(ApiResponse.notFound("No active reissuances found for org"));
    });
  });

  describe("getReminderToSend", () => {
    it("should return appropiate reminders", async () => {
      const ctx = {} as any;
      const entity = { ...enrichedEntity, daysBeforeExpiry: 150, hasActiveCards: true };
      vi.spyOn(communicationService, "getReminderConfig").mockResolvedValue(
        timeline as unknown as IReminderTypeConfig,
      );

      const result = await communicationService.getReminderToSend(ctx, entity);
      const reminder = result[0]!.id;
      expect(reminder).toEqual(R.EMAIL_SET_SHIPPING_PREFERENCE_SELECTION);
    });
    it("should return  email-set-shipping-preference-reminder", async () => {
      const ctx = {} as any;
      const entity = {
        ...enrichedEntity,
        daysBeforeExpiry: 135,
        hasActiveCards: true,
        shippingPreference: {},
      };

      const result = await communicationService.getReminderToSend(
        ctx,
        entity as EnrichedReissuance,
      );
      const reminder = result[0]!.id;
      expect(reminder).toEqual(R.EMAIL_SET_SHIPPING_PREFERENCE_REMINDER);
    });
    it("should not return  email-set-shipping-preference-reminder reminder if pref has been set", async () => {
      const ctx = {} as any;
      const entity = {
        ...enrichedEntity,
        daysBeforeExpiry: 135,
        hasActiveCards: true,
        shippingPreference: { preference: ShippingPreference.central },
      };

      const result = await communicationService.getReminderToSend(
        ctx,
        entity as EnrichedReissuance,
      );
      expect(result.length).toEqual(0);
    });
  });

  describe("getReminderToSend > email-set-shipping-preference scenarios", () => {
    it("should return the email-set-shipping-preference-selection reminder", async () => {
      const ctx = {} as any;
      const entity = { ...enrichedEntity, daysBeforeExpiry: 150, hasActiveCards: true };

      const result = await communicationService.getReminderToSend(ctx, entity);
      const reminder = result[0]!.id;
      expect(reminder).toEqual(R.EMAIL_SET_SHIPPING_PREFERENCE_SELECTION);
    });
    it("should return  email-set-shipping-preference-reminder", async () => {
      const ctx = {} as any;
      const entity = {
        ...enrichedEntity,
        daysBeforeExpiry: 135,
        hasActiveCards: true,
        shippingPreference: {},
      };

      const result = await communicationService.getReminderToSend(
        ctx,
        entity as EnrichedReissuance,
      );
      const reminder = result[0]!.id;
      expect(reminder).toEqual(R.EMAIL_SET_SHIPPING_PREFERENCE_REMINDER);
    });
    it("should not return  email-set-shipping-preference-reminder reminder if pref has been set", async () => {
      const ctx = {} as any;
      const entity = {
        ...enrichedEntity,
        daysBeforeExpiry: 135,
        hasActiveCards: true,
        shippingPreference: { preference: ShippingPreference.central },
      };

      const result = await communicationService.getReminderToSend(
        ctx,
        entity as EnrichedReissuance,
      );
      expect(result.length).toEqual(0);
    });
  });

  describe("getReminderToSend > shippingMethodConfirmationEmails email-shipping-confirmation scenarios", () => {
    it("should return email-shipping-confirmation-central", async () => {
      const ctx = {} as any;
      const entity = {
        ...enrichedEntity,
        daysBeforeExpiry: 120,
        hasActiveCards: true,
        shippingPreference: { preference: ShippingPreference.central },
      };

      const result = await communicationService.getReminderToSend(
        ctx,
        entity as EnrichedReissuance,
      );
      const reminder = result[0]!.id;
      expect(reminder).toEqual(R.EMAIL_SHIPPING_CONFIRMATION_CENTRAL);
    });
    it("should return email-shipping-confirmation-all-verified for FM and push-approaching-new-expiration-spender for spenders", async () => {
      const ctx = {} as any;
      const entity = {
        ...enrichedEntity,
        daysBeforeExpiry: 120,
        hasActiveCards: true,
        shippingPreference: { preference: ShippingPreference.individual_verified },
      };

      const result = await communicationService.getReminderToSend(
        ctx,
        entity as EnrichedReissuance,
      );
      expect(result.length).toEqual(2);
      const [rem1, rem2] = result;
      expect(rem1?.id).toEqual(R.EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_VERIFIED);
      expect(rem2?.id).toEqual(R.PUSH_APPROACHING_NEW_EXPIRATION_SPENDER);
    });
    it("should return email-shipping-confirmation-some-verified", async () => {
      const ctx = {} as any;
      const entity = {
        ...enrichedEntity,
        daysBeforeExpiry: 120,
        hasActiveCards: true,
        shippingPreference: { preference: ShippingPreference.individual_unverified },
      };

      const result = await communicationService.getReminderToSend(
        ctx,
        entity as EnrichedReissuance,
      );
      const reminder = result[0]!.id;
      expect(reminder).toEqual(R.EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_UNVERIFIED);
    });

    describe("getEmailFields", () => {
      it("should return correct email fields with given entity data", () => {
        const entity = {
          ...enrichedEntity,
          expirationDate: "2028-03-31", // intentionally a leap year
          centralAddress: fakeAddress,
          usersWithUnverifiedAddress: [
            fake.users.user({
              id: "fm-user-id",
              orgID: enrichedEntity.orgID,
              roles: [RoleCode.FM],
            }),
          ],
          orgName: "Test Org",
          accountCode: "TEST-AC-ad9c29fa",
        };

        const result = communicationService.getEmailFields(entity);

        expect(result).toHaveProperty("dateForSettingShippingPreference", "December 02, 2027");
        expect(result).toHaveProperty("dateForVerifyingShippingAddresses", "January 11, 2028");
        expect(result).toHaveProperty("dateForClosingCardsToPreventRenewal", "January 16, 2028");
        expect(result).toHaveProperty("dateExpiration", "March 31, 2028");
        expect(result).toHaveProperty("timeFrameForReceivingPhysicalCards", "30 days");
        expect(result).toHaveProperty("timeFrameForReceivingVirtualCards", "87 to 93 days");
        expect(result).toHaveProperty(
          "timeFrameForReceivingVirtualCardsFromReminder",
          "72 to 78 days",
        );
        expect(result).toHaveProperty(
          "shippingAddressOrganization",
          '<br /><span key={"address1"}>123 Main St</span><br /><span key={"city-state-zip"}>New York, NY 12345, USA</span><br />',
        );
        expect(result).toHaveProperty("emailSupport", emailSupport);
        expect(result).toHaveProperty("userFirstName", "");
      });
    });
  });

  /// TODO FIX THESE TESTS
  // describe("sendEmail", () => {
  //   it("should send email to recipients", async () => {
  //     const ctx = {} as any;
  //     const content = {} as SendEmailReminderInput;
  //     const recipients = [{ emailAddress: "test@example.com" }] as IUser[];

  //     await communicationService.sendEmail({ ctx, content, recipients });

  //     expect(sqsClient.send).toHaveBeenCalled();
  //   });

  //   it("should log error if sending email fails", async () => {
  //     const ctx = {} as any;
  //     const content = {} as SendEmailReminderInput;
  //     const recipients = [{ emailAddress: "test@example.com" }] as IUser[];
  //     // vi.spyOn(sqsClient, "send").mockRejectedValue(new Error("Error sending email"));

  //     // await communicationService.sendEmail({ ctx, content, recipients });

  //     // expect(logger.error).toHaveBeenCalled();
  //     vi.spyOn(sqsClient, "send").mockImplementation(() => {
  //       throw new Error("Error sending email");
  //     });

  //     await communicationService.sendEmail({ ctx, content, recipients });

  //     expect(logger.error).toHaveBeenCalled();
  //   });
  // });

  // describe("sendPushNotification", () => {
  //   it("should send push notification to recipients", async () => {
  //     const ctx = {} as any;
  //     const content = {} as INotification;
  //     const recipients = [{ ID: "user1" }] as IUser[];

  //     await communicationService.sendPushNotification({ ctx, content, recipients });

  //     expect(sqsClient.send).toHaveBeenCalled();
  //   });

  //   it("should log error if sending push notification fails", async () => {
  //     const ctx = {} as any;
  //     const content = {} as INotification;
  //     const recipients = [{ ID: "user1" }] as IUser[];
  //     vi.spyOn(sqsClient, "send").mockRejectedValue(new Error("Error sending push notification"));

  //     await communicationService.sendPushNotification({ ctx, content, recipients });

  //     expect(logger.error).toHaveBeenCalled();
  //   });
  // });
});
