import { createHmac } from "crypto";
import type { Lambda as LambdaSDK } from "aws-sdk";
import { subDays } from "date-fns";
import * as dwolla from "dwolla-v2";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from "vitest";
import * as winston from "winston";

import { Organizations, ReimbursementEventType, type IDwollaFields } from "@core/center-sdk";
import {
  Time,
  Utils,
  type IContext,
  type IEventContext,
  type IRequest,
  type Lambda,
  type SecretsUtils,
} from "@core/common";
import { MongoInstance } from "@core/mongo";
import { QueueType } from "@core/sqs";
import { Expect, LocalDynamoDBHelper, Mocks, MockSQSClient } from "@core/test-utils";

import { API } from "../api";
import { Dwolla } from "../dwolla";
import { DwollaEventHandler } from "../dwollaEventHandler";
import { MongoDwollaTransfer, MongoNotification } from "../MongoDwollaTransfer";
import { SNSPublisher } from "../SNSPublisher";
import { DwollaEvent, EmailNotificationType, type IDwollaTransfer, type IHalLinks } from "../types";
import { Users } from "../users";
import { MockDwollaClient, mockEventData, mockUsers } from "./mocks";
import {
  createUser,
  mockArbitraryTransferForUser,
  mockCenterOrg,
  mockCenterUserDetails,
  mockDwollaFields,
  mockDwollaIntegration,
  MockServiceRequest,
  setOrgIsDirectReimbursable,
} from "./utils";

describe(
  "Dwolla Tests",
  {
    sequential: true,
    // Occasional random data creates failures
    retry: 1,
  },
  () => {
    // let api: API;
    let ctx: IContext;

    let userDetailsStub: MockInstance;
    let getOrganizationStub: MockInstance;
    let loggerErrorSpy: MockInstance;

    let apiKey: string;
    let apiSecret: string;
    let webhookSignSecret: string;

    let mongo: MongoDwollaTransfer;

    const dynamoHelper = new LocalDynamoDBHelper("dwolla");

    let fundingSourceId = "62a65622-f5ac-4990-8f09-8ad862662c02";
    let uvcId = "0dd68a09-37c1-429b-a6a0-c149538f154c";
    const _baseUrl = "https://api-sandbox.dwolla.com";

    const _links: IHalLinks = {
      resource: {
        href: _baseUrl + `${_baseUrl}/funding-sources/${fundingSourceId}`,
      },
      customer: {
        href: _baseUrl + `${_baseUrl}/customer/${uvcId}`,
      },
    };

    beforeAll(() => {
      let dwollaClient: (options: {
        key: string;
        secret: string;
        environment?: "production" | "sandbox";
      }) => dwolla.Client;
      if (process.env["TSID_DWOLLA_KEY"]) {
        console.log("Using Dwolla sandbox client...");
        apiKey = process.env.TSID_DWOLLA_KEY!;
        apiSecret = process.env.TSID_DWOLLA_SECRET!;
        if (!(apiKey && apiSecret)) {
          throw new Error(
            "Missing environment variables TSID_DWOLLA_KEY or TSID_DWOLLA_SECRET. Please set these values from your Dwolla sandbox account.",
          );
        }
        dwollaClient = (p) => new dwolla.Client(p);
      } else {
        dwollaClient = (p) => new MockDwollaClient(p) as unknown as dwolla.Client;
        apiKey = "master";
        apiSecret = "s3cr3t";
        webhookSignSecret = "w3bh00k";
      }

      ctx = Mocks.getMockContext({
        service: "dwolla-tests",
        useLogger: true,
        params: {
          dbClient: dynamoHelper.DBClientFactory(),
          SecretsUtils: {
            get: <T>(_ctx: IContext, key: string) => {
              switch (key) {
                case "dev-dwolla-api":
                  return Promise.resolve({
                    apiKey,
                    apiSecret,
                    environment: "sandbox",
                    webhookSignSecret,
                  } as T);

                default:
                  throw new Error("No such secrets");
              }
            },
          } as unknown as SecretsUtils,
          DwollaClient: dwollaClient,
          DwollaTransferClient: new MockSQSClient({
            type: QueueType.DwollaTransfer,
            name: "dwolla-transfer",
          }),
          LambdaServiceRequest: MockServiceRequest,
          // @ts-expect-error TS2322  stub will be added in beforeEach()
          SNS: Mocks.SNS,
          IsUnitTest: true,
        },
        mockConfigs: {
          "mongodb.json": {
            privateEndpoint: "mongodb://localhost:27017",
          },
        },
      });
      Expect.exists(ctx.params);

      // log to files, instead of stdout
      const logger = ctx.logger as unknown as winston.Winston;
      logger.clear();
      logger.add(winston.transports.File, {
        filename: "unit-dwolla-test.logs.json",
      });

      mongo = new MongoDwollaTransfer(ctx);
    });

    afterAll(async () => {
      await dynamoHelper.Cleanup();
      await MongoInstance.close();
    });

    beforeEach(() => {
      // keep track of orgID so we can reset it between tests
      const { orgID } = ctx.user;

      loggerErrorSpy = vi.spyOn(ctx.logger, "error");

      return async () => {
        await mongo.deleteAllTransfers();
        vi.restoreAllMocks();

        // Erase any left-over SQS queued records
        (ctx.params!.DwollaTransferClient as MockSQSClient).queuedRecords = [];

        // tests will occasionally alter the orgID, which should get reverted after each test.
        ctx.user.orgID = orgID;
      };
    });

    describe("prepareTransfers", () => {
      let expenseFinderStub: MockInstance;
      let mockServiceRequest: Lambda.ILambdaServiceRequest;
      let mockRequestRequestParams: {
        forFn: string;
        forMethod: string;
        forPath: string;
        params: Record<string, string>;
      }[] = [];
      let request: IRequest;

      beforeEach(() => {
        userDetailsStub = vi.spyOn(Users, "getUserDetails").mockResolvedValue(mockUsers[0]!);
        getOrganizationStub = vi.spyOn(Organizations, "getOrganization");

        request = {
          headers: { "content-type": "application/json" },
          httpMethod: "POST",
          resourcePath: "",
          pathParams: { orgId: ctx.user.orgID },
          resourceURI: "",
          context: {} as IEventContext,
        };

        // Setup service request stub
        mockServiceRequest = {
          send: () => Promise.resolve(),

          // satisfy ILambdaServiceRequest
          // @ts-expect-error TS2322
          lambdaFunctionName: null,
          pathParams: {},
          queryParams: {},
          resourcePath: "",
          // @ts-expect-error TS2322
          ctx: null,
          // @ts-expect-error TS2322
          httpMethod: null,
          validMethods: [],
          headers: { "content-type": "application/json" },
        };

        // by default, the expense finder will return nothing. Tests that rely on expenses should
        // redefine the value it resolves to.
        expenseFinderStub = vi.fn().mockResolvedValue({ data: [] });

        vi.spyOn(Utils, "getLambdaServiceRequest").mockImplementation(
          (
            shortName: string,
            majorVersion: number,
            minorVersion: number,
            httpMethod: string,
            requestURI: string,
            _ctx: IContext,
            _options?: LambdaSDK.ClientConfiguration,
            // eslint-disable-next-line max-params
          ): Lambda.ILambdaServiceRequest => {
            // See https://github.com/vitest-dev/vitest/issues/756
            // Can't (yet) do something like we used to with sinon's withArgs or jest-when:
            // .withArgs("expenses", 3, 0, "GET", "/v3.0/reimbursement/{orgID}", match.any)
            if (
              shortName == "expenses" &&
              majorVersion == 3 &&
              minorVersion == 0 &&
              httpMethod == "GET" &&
              requestURI == "/v3.0/reimbursement/{orgID}"
            ) {
              // the expense finder service request
              return {
                ...mockServiceRequest,
                // @ts-expect-error TS2322
                send: expenseFinderStub,
                set queryParams(params: Record<string, string>) {
                  mockRequestRequestParams.push({
                    forPath: "/v3.0/reimbursement/{orgID}",
                    forFn: "expenses",
                    forMethod: "GET",
                    params,
                  });
                },

                get queryParams() {
                  return mockRequestRequestParams.at(-1) as unknown as Record<string, string>;
                },
              };
            }
            return mockServiceRequest; // for any other service request
          },
        );
        return () => {
          mockRequestRequestParams = [];
        };
      });

      it("should return a transfer summary and a 200 status when there are no expenses", async () => {
        const res = await API.prepareTransfers(request, ctx);

        expect(res.statusCode, "the service should return 200").to.equal(200);
        expect(res.body.batchID).to.be.a("string");
        expect(res.body.orgID).to.equal(ctx.user.orgID);
        expect(res.body.totalTransfers).to.equal(0);

        expect(loggerErrorSpy, "logger.error should not have been called").not.toHaveBeenCalled();
      });

      it("should return a transfer summary and a 200 status based on the expenses it finds", async () => {
        // create simple expense finder response for two users
        const userOne = mockCenterUserDetails(ctx.user.orgID);
        const userTwo = mockCenterUserDetails(ctx.user.orgID);
        const dwollaFields = mockDwollaFields(true, true, { isDailyScheduleAllowed: true });
        const org = mockCenterOrg(dwollaFields);
        getOrganizationStub.mockResolvedValue(org);

        const expenseFinderResponse = {
          data: [
            {
              userID: userOne.ID,
              orgID: ctx.user.orgID,
              expenses: [
                { ID: Utils.newID(), amount: 113 },
                { ID: Utils.newID(), amount: 333 },
              ],
            },
            {
              userID: userTwo.ID,
              orgID: ctx.user.orgID,
              expenses: [{ ID: Utils.newID(), amount: 100 }],
            },
          ],
        };

        // setup test-specific stubs
        userDetailsStub.mockImplementation((orgID, userID) => {
          if (orgID == ctx.user.orgID) {
            if (userID == userOne.ID) {
              return Promise.resolve(userOne);
            }
            if (userID == userTwo.ID) {
              return Promise.resolve(userTwo);
            }
          }
          return Promise.reject(new Error("Unexpected test request to userDetailsStub"));
        });
        expenseFinderStub.mockResolvedValue(expenseFinderResponse);

        const res = await API.prepareTransfers(request, ctx);

        expect(loggerErrorSpy, "logger.error should not have been called").not.toHaveBeenCalled();
        expect(res.body.batchID).to.be.a("string");
        expect(res.body.orgID).to.equal(ctx.user.orgID);
        expect(res.body.totalTransfers).to.equal(2);
      });

      it("should break up large transfers when many expenses exceed the transfer limit", async () => {
        const user = mockCenterUserDetails(ctx.user.orgID);
        const dwollaFields = mockDwollaFields(true, true, { isDailyScheduleAllowed: true });
        const org = mockCenterOrg(dwollaFields);
        getOrganizationStub.mockResolvedValue(org);
        const expenseFinderResponse = {
          data: [
            {
              userID: user.ID,
              orgID: ctx.user.orgID,
              expenses: [
                { ID: Utils.newID(), amount: 5_000_00 },
                { ID: Utils.newID(), amount: 5_000_00 },
                { ID: Utils.newID(), amount: 5_000_00 },
                { ID: Utils.newID(), amount: 4_000_00 },
              ],
            },
          ],
        };

        userDetailsStub.mockResolvedValue(user);
        expenseFinderStub.mockResolvedValue(expenseFinderResponse);

        const res = await API.prepareTransfers(request, ctx);
        const { transfers, transfersCount } = await mongo.findTransfers({});

        // the transfer limit outside of prod should be $10,000
        expect(loggerErrorSpy, "logger.error should not have been called").not.toHaveBeenCalled();
        expect(res.body.totalTransfers).to.equal(2);
        expect(transfersCount).to.equal(2);

        for (const transfer of transfers) {
          expect(transfer.totalAmount).to.be.lessThanOrEqual(10_000_00);
        }
      });

      it("should create transfers with an invalid payment error if isDirectReimbusable is false", async () => {
        const user = mockCenterUserDetails(ctx.user.orgID);
        const expenseFinderResponse = {
          data: [mockArbitraryTransferForUser(user, ctx.user.orgID)],
        };

        // set isDirectReimbursable to false, which should result in a payment error
        const dwollaFields: IDwollaFields = mockDwollaFields(false, true);
        const org = mockCenterOrg(dwollaFields);

        getOrganizationStub.mockResolvedValue(org);
        expenseFinderStub.mockResolvedValue(expenseFinderResponse);
        userDetailsStub.mockResolvedValue(user);

        await API.prepareTransfers(request, ctx);

        const {
          transfers: [transfer],
        } = await mongo.findTransfers({});
        Expect.exists(transfer);

        expect(transfer.status).to.equal("Payment Error");
        expect(transfer.errorDetails?.code).to.equal("Invalid");
        expect(transfer.errorDetails?.description).to.equal(
          "The reimbursements policy changed to Indirect before this expense was processed for ACH.",
        );
      });

      it("should create transfers with an invalid payment error if the org has no funding source", async () => {
        const user = mockCenterUserDetails(ctx.user.orgID);
        const expenseFinderResponse = {
          data: [mockArbitraryTransferForUser(user, ctx.user.orgID)],
        };

        // get an org with no funding sources, which should result in a payment error
        const dwollaFields: IDwollaFields = mockDwollaFields(true, true, { fundingSources: [] });
        const org = mockCenterOrg(dwollaFields);

        getOrganizationStub.mockResolvedValue(org);
        expenseFinderStub.mockResolvedValue(expenseFinderResponse);
        userDetailsStub.mockResolvedValue(user);

        await API.prepareTransfers(request, ctx);

        const {
          transfers: [transfer],
        } = await mongo.findTransfers({});
        Expect.exists(transfer);

        expect(transfer.status).to.equal("Payment Error");
        expect(transfer.errorDetails?.code).to.equal("Invalid");
        expect(transfer.errorDetails?.description).to.equal(
          "This organization does not have a verified bank account connected to Center.",
        );
      });

      it(
        "should create transfers with an invalid payment error if the org has an unverified funding source",
        {
          // TODO: This is a low priority because we don't let FMs switch to direct policy without verified bank accounts,
          //       but since we are checking here that an org has a bank account, we should probably also check that it's
          //       verified. This test will verify that extra check.
          todo: true,
        },
        async () => {
          const user = mockCenterUserDetails(ctx.user.orgID);
          const expenseFinderResponse = {
            data: [mockArbitraryTransferForUser(user, ctx.user.orgID)],
          };

          // the org's bank account is unverified, which should result in a payment error
          const dwollaFields: IDwollaFields = mockDwollaFields(true, false);
          const org = mockCenterOrg(dwollaFields);

          getOrganizationStub.mockResolvedValue(org);
          expenseFinderStub.mockResolvedValue(expenseFinderResponse);
          userDetailsStub.mockResolvedValue(user);

          await API.prepareTransfers(request, ctx);

          const {
            transfers: [transfer],
          } = await mongo.findTransfers({});
          Expect.exists(transfer);

          expect(transfer.status).to.equal("Payment Error");
          expect(transfer.errorDetails?.code).to.equal("Invalid");
          expect(transfer.errorDetails?.description).to.equal(
            "This organization does not have a verified bank account connected to Center.",
          );
        },
      );

      it("should create transfers with an invalid payment error if the user has no bank account", async () => {
        // no funding source is being passed to the user, which should result in a payment error
        // @ts-expect-error TS2345
        const user = mockCenterUserDetails(ctx.user.orgID, null, { dwollaIntegration: null });
        const expenseFinderResponse = {
          data: [mockArbitraryTransferForUser(user, ctx.user.orgID)],
        };

        const dwollaFields: IDwollaFields = mockDwollaFields(true, true);
        const org = mockCenterOrg(dwollaFields);

        getOrganizationStub.mockResolvedValue(org);
        expenseFinderStub.mockResolvedValue(expenseFinderResponse);
        userDetailsStub.mockResolvedValue(user);

        await API.prepareTransfers(request, ctx);

        const {
          transfers: [transfer],
        } = await mongo.findTransfers({});
        Expect.exists(transfer);

        expect(transfer.status).to.equal("Payment Error");
        expect(transfer.errorDetails?.code).to.equal("Invalid");
        expect(transfer.errorDetails?.description).to.equal(
          "This user does not have a verified bank account connected to Center.",
        );
      });

      it(
        "should create transfers with an invalid payment error if the user's bank account is not verified",
        {
          // TODO: This is a low priority because we don't let users create reimbursable expenses unless they have a bank
          //       account, but since we are checking here that they have a bank account, we might as well also check to
          //       make sure it's verified. This test will verify that extra check.
          todo: true,
        },
        async () => {
          const user = mockCenterUserDetails(
            ctx.user.orgID,
            mockDwollaIntegration({ isVerified: false }),
          );
          const expenseFinderResponse = {
            data: [mockArbitraryTransferForUser(user, ctx.user.orgID)],
          };

          const dwollaFields: IDwollaFields = mockDwollaFields(true, true);
          const org = mockCenterOrg(dwollaFields);

          getOrganizationStub.mockResolvedValue(org);
          expenseFinderStub.mockResolvedValue(expenseFinderResponse);
          userDetailsStub.mockResolvedValue(user);

          await API.prepareTransfers(request, ctx);

          const {
            transfers: [transfer],
          } = await mongo.findTransfers({});
          Expect.exists(transfer);

          expect(transfer.status).to.equal("Payment Error");
          expect(transfer.errorDetails?.code).to.equal("Invalid");
          expect(transfer.errorDetails?.description).to.equal(
            "This user does not have a verified bank account connected to Center.",
          );
        },
      );

      it('should create transfers containing the given expenses with a "Payment Requested" status when funding sources are verified', async () => {
        const user = mockCenterUserDetails(
          ctx.user.orgID,
          mockDwollaIntegration({ isVerified: true }),
        );
        const amountOne = 12_56;
        const amountTwo = 56_00;
        const amountThree = 76_45;

        // we will have two users wtih three expenses between them
        const expenseFinderResponse = {
          data: [
            mockArbitraryTransferForUser(user, ctx.user.orgID, {
              expenses: [
                { ID: Utils.newID(), amount: amountOne },
                { ID: Utils.newID(), amount: amountTwo },
                { ID: Utils.newID(), amount: amountThree },
              ],
            }),
          ],
        };

        const dwollaFields: IDwollaFields = mockDwollaFields(true, true);
        const org = mockCenterOrg(dwollaFields);

        getOrganizationStub.mockResolvedValue(org);
        expenseFinderStub.mockResolvedValue(expenseFinderResponse);
        userDetailsStub.mockResolvedValue(user);

        await API.prepareTransfers(request, ctx);

        const {
          transfers: [transfer],
        } = await mongo.findTransfers({});
        Expect.exists(transfer);

        expect(transfer.status).to.equal("Payment Requested");
        expect(transfer.totalAmount).to.equal(amountOne + amountTwo + amountThree);
        expect(transfer.errorDetails).to.not.exist;
      });

      it("should queue an SQS message", async () => {
        const user = mockCenterUserDetails(
          ctx.user.orgID,
          mockDwollaIntegration({ isVerified: true }),
        );
        const mockTransfer = mockArbitraryTransferForUser(user, ctx.user.orgID);
        const expenseFinderResponse = {
          data: [mockTransfer],
        };

        const dwollaFields: IDwollaFields = mockDwollaFields(true, true);
        const org = mockCenterOrg(dwollaFields);

        getOrganizationStub.mockResolvedValue(org);
        expenseFinderStub.mockResolvedValue(expenseFinderResponse);
        userDetailsStub.mockResolvedValue(user);

        const res = await API.prepareTransfers(request, ctx);

        expect(ctx.params!.DwollaTransferClient.queuedRecords).toHaveLength(1);
        const {
          body: { transfer },
        } = JSON.parse(ctx.params?.DwollaTransferClient.queuedRecords[0].body);

        // No need to check every single property here. As long as it's sending a correctly wrapped
        // transfer, it should be good. The transfers are tested in more detail in the mongo unit test.
        expect(transfer.ID).to.exist;
        expect(transfer.batchID).to.equal(res.body.batchID);
        expect(transfer.totalAmount).to.equal(mockTransfer.expenses[0]!.amount);
        expect(transfer.status).to.equal("Payment Requested");
      });

      it("should call summarizeTransferNotification one time", async () => {
        // the behavior of summarizeTransferNotification is tested elsewhere, and doesn't need to be
        // exhaustively explored here.
        const user = mockCenterUserDetails(
          ctx.user.orgID,
          mockDwollaIntegration({ isVerified: true }),
        );
        const expenseFinderResponse = {
          data: [
            mockArbitraryTransferForUser(
              mockCenterUserDetails(ctx.user.orgID, mockDwollaIntegration({ isVerified: true })),
              ctx.user.orgID,
            ),
            mockArbitraryTransferForUser(
              mockCenterUserDetails(ctx.user.orgID, mockDwollaIntegration({ isVerified: true })),
              ctx.user.orgID,
            ),
          ],
        };

        const dwollaFields: IDwollaFields = mockDwollaFields(true, true);
        const org = mockCenterOrg(dwollaFields);

        getOrganizationStub.mockResolvedValue(org);
        expenseFinderStub.mockResolvedValue(expenseFinderResponse);
        userDetailsStub.mockResolvedValue(user);

        const summaryStub = vi.spyOn(Dwolla, "summarizeTransferNotification");

        await API.prepareTransfers(request, ctx);

        // @ts-expect-error TS2488
        const [[firstArg, secondArg]] = summaryStub.mock.calls;

        expect(summaryStub).toHaveBeenCalledOnce();
        expect(firstArg).to.equal(ctx.user.orgID);
        expect(secondArg).to.include.members([
          DwollaEvent.CUSTOMER_TRANSFER_COMPLETED,
          DwollaEvent.CUSTOMER_TRANSFER_FAILED,
          DwollaEvent.CUSTOMER_TRANSFER_CREATED,
        ]);
      });

      it('should query the expense service with a given "targetdatetime"', async () => {
        await API.prepareTransfers(
          { ...request, queryParams: { targetdatetime: "2023-11-13" } },
          ctx,
        );

        const expenseRequest = mockRequestRequestParams.find(({ forPath, forMethod, forFn }) => {
          if (forPath !== "/v3.0/reimbursement/{orgID}") return false;
          if (forFn !== "expenses") return false;
          if (forMethod !== "GET") return false;

          return true;
        });

        expect(expenseRequest).to.exist;
        // @ts-expect-error TS18048
        expect(expenseRequest.params["targetdatetime"]).to.equal(
          new Date("2023-11-13").toISOString(),
        );
      });

      it("should query the expense service with a default time of now", async () => {
        await API.prepareTransfers(request, ctx);

        const expenseRequest = mockRequestRequestParams.find(({ forPath, forMethod, forFn }) => {
          if (forPath !== "/v3.0/reimbursement/{orgID}") return false;
          if (forFn !== "expenses") return false;
          if (forMethod !== "GET") return false;

          return true;
        });

        expect(expenseRequest?.params["targetdatetime"]).to.exist;

        // @ts-expect-error TS18048
        const actualDate = new Date(expenseRequest.params["targetdatetime"]).toDateString();
        const expectedDate = new Date().toDateString();

        expect(actualDate).to.equal(expectedDate);
      });
    });

    describe("summarizeTransferNotification", () => {
      beforeEach(() => {
        vi.spyOn(MongoNotification, "getOrgNotificationByOrgID").mockResolvedValue([
          {
            isEnabled: true,
            type: EmailNotificationType.REIMBURSEMENTS,
            recipients: [mockUsers[0]!.ID],
          },
        ]);
      });

      it("Summarizes transfer notification", async () => {
        const { orgID } = ctx.user;
        const request: IRequest = {
          headers: {},
          httpMethod: "POST",
          resourcePath: "",
          resourceURI: "",
          pathParams: { orgID },
          context: {} as IEventContext,
        };

        const res = await API.summarizeTransferNotification(request, ctx);
        expect(res.statusCode).to.equal(204);
      });

      it("Should throw an error if orgID is not valid", async () => {
        const wrongOrgID = "xxxf0b48c72-97a1-44c7-98a1-0bbc7c962f46";
        try {
          await Dwolla.summarizeTransferNotification(
            wrongOrgID,
            [DwollaEvent.CUSTOMER_TRANSFER_CREATED],
            ctx,
          );
          expect.fail("Error non thrown");
        } catch (err) {
          expect((err as { message: string }).message).to.equal(`Invalid UUID: ${wrongOrgID}`);
        }
      });

      it("Should summarize events from a set hour of the day", async () => {
        const sumTransfersStub = vi
          .spyOn(MongoDwollaTransfer.prototype, "sumTransfersRange")
          .mockResolvedValue([]);

        // summarizeTransferNotification should generate the times it's going to use based on a provided
        // environment variable.
        process.env.DWOLLA_TRANSFER_POLLING_TIME = "4";

        // Take yesterday...
        const expectedTo = new Date();
        expectedTo.setUTCHours(4); // ...set the expected hour...

        // ...set the check to happen right on the hour.
        expectedTo.setUTCMinutes(0);
        expectedTo.setUTCSeconds(0);
        expectedTo.setUTCMilliseconds(0);

        const expectedFrom = subDays(new Date(expectedTo.toISOString()), 1);

        await Dwolla.summarizeTransferNotification(
          ctx.user.orgID,
          [DwollaEvent.CUSTOMER_TRANSFER_CREATED],
          ctx,
        );
        // @ts-expect-error TS2488
        const [[, { from, to }]] = sumTransfersStub.mock.calls;

        // This just makes sure that the expected from and to values were passed to the transfer aggregation
        // function (i.e., that summarizeTransferNotification generated the correct values). The behavior of the
        // aggregation function (including that it will correctly use the from and to values) is tested in the
        // "Mongo Transfers" test suite.
        expect(from).to.deep.equal(expectedFrom);
        expect(to).to.deep.equal(expectedTo);
      });

      it("should include the most recent batch in the summary", async () => {
        const sumTransfersStub = vi
          .spyOn(MongoDwollaTransfer.prototype, "sumTransfersRange")
          .mockResolvedValue([]);

        const expectedBatchID = Utils.newID();

        await Dwolla.summarizeTransferNotification(ctx.user.orgID, [], ctx, expectedBatchID);
        const [[, { batchID }]] = sumTransfersStub.mock.calls;

        // This just makes sure that the batch ID was passed to the transfer aggregation function. The
        // behavior of that function (including that it will correctly use the batch ID) is tested
        // in the "Mongo Transfers" test suite.
        expect(batchID).to.equal(expectedBatchID);
      });

      it("should send out email notifications", async () => {
        const emailStub = vi.spyOn(SNSPublisher, "publishDwollaEvent");
        vi.spyOn(MongoDwollaTransfer.prototype, "sumTransfersRange").mockResolvedValue([
          {
            status: "Paid - Direct",
            totalAmount: 350_00,
          },
          {
            status: "Payment Error",
            totalAmount: 567_56,
          },
          {
            status: "Pending Payment",
            totalAmount: 159_75,
          },
        ]);

        await Dwolla.summarizeTransferNotification(
          ctx.user.orgID,
          [
            DwollaEvent.CUSTOMER_TRANSFER_CREATED,
            DwollaEvent.CUSTOMER_TRANSFER_COMPLETED,
            DwollaEvent.CUSTOMER_TRANSFER_FAILED,
          ],
          ctx,
        );

        expect(emailStub).toHaveBeenCalledTimes(3);
        const args = emailStub.mock.calls.map(([firstArg]) => firstArg);
        const paymentUnsuccessfulArg = args.find(
          (arg) => arg.email.params.eventType === ReimbursementEventType.PaymentUnsuccessful,
        );
        const paymentSuccessfulArg = args.find(
          (arg) => arg.email.params.eventType === ReimbursementEventType.PaymentSuccessful,
        );
        const paymentInitiatedArg = args.find(
          (arg) => arg.email.params.eventType === ReimbursementEventType.PaymentInitiated,
        );

        expect(paymentUnsuccessfulArg, "should send a notification for failed payments").to.exist;
        expect(paymentUnsuccessfulArg?.email.params.totalBatchedTransferAmount).to.equal("$567.56");

        expect(paymentSuccessfulArg, "should send a notification for successful payments").to.exist;
        expect(paymentSuccessfulArg?.email.params.totalBatchedTransferAmount).to.equal("$350.00");

        expect(paymentInitiatedArg, "should send a notification for created payments").to.exist;
        expect(paymentInitiatedArg?.email.params.totalBatchedTransferAmount).to.equal("$159.75");
      });
    });

    describe("directToIndirect", () => {
      it("should set a transfer status to payment error when an org switches to indirect", async () => {
        setOrgIsDirectReimbursable(false);

        const requestDirectToIndirect: IRequest = {
          headers: {},
          httpMethod: "POST",
          resourcePath: "",
          resourceURI: "",
          context: {} as IEventContext,
        };

        const responseForCreatingTransfers = await API.directToIndirect(
          requestDirectToIndirect,
          ctx,
        );
        const { batchID } = responseForCreatingTransfers.body;

        const requestTransfers: IRequest = {
          headers: {},
          httpMethod: "GET",
          resourcePath: "",
          requestURI: "http://localhost",
          resourceURI: "",
          queryParams: { batchID },
          context: {} as IEventContext,
        };

        const responseForGettingTransfers = await API.getTransfers(requestTransfers, ctx);
        const transfers = responseForGettingTransfers.body.items;

        for (const transfer of transfers) {
          expect(transfer.status).to.equal("Payment Error");
          expect(transfer.errorDetails.code).to.equal("Invalid");
          expect(transfer.errorDetails.description).to.equal(
            "The reimbursements policy changed to Indirect before this expense was processed for ACH.",
          );
        }
      });

      it("Should create reimbursement transfers status to Payment Error when org has direct policy", async () => {
        setOrgIsDirectReimbursable(true);

        const requestDirectToIndirect: IRequest = {
          headers: {},
          httpMethod: "POST",
          resourcePath: "",
          resourceURI: "",
          context: {} as IEventContext,
        };

        const responseForCreatingTransfers = await API.directToIndirect(
          requestDirectToIndirect,
          ctx,
        );
        const { batchID } = responseForCreatingTransfers.body;

        const requestTransfers: IRequest = {
          headers: {},
          httpMethod: "GET",
          resourcePath: "",
          requestURI: "http://localhost",
          resourceURI: "",
          queryParams: { batchID },
          context: {} as IEventContext,
        };

        const responseForGettingTransfers = await API.getTransfers(requestTransfers, ctx);
        const transfers = responseForGettingTransfers.body.items;

        for (const transfer of transfers) {
          expect(transfer.status).to.equal("Payment Error");
          expect(transfer.errorDetails.code).to.equal("Policy Error");
          expect(transfer.errorDetails.description).to.equal(
            "An error occurred processing this payment",
          );
        }
      });

      it("should request expenses from any time from the expense finder", async () => {
        // @ts-expect-error TS18048
        const lambdaRequestMock = ctx.params.LambdaServiceRequest as typeof MockServiceRequest;
        lambdaRequestMock.reset();

        setOrgIsDirectReimbursable(true);

        await API.directToIndirect(
          {
            // @ts-expect-error TS2322
            headers: null,
            httpMethod: "POST",
            // @ts-expect-error TS2322
            resourcePath: null,
            // @ts-expect-error TS2322
            resourceURI: null,
            // @ts-expect-error TS2322
            context: null,
          },
          ctx,
        );

        expect(
          lambdaRequestMock.sentParams.find(
            (params) => params.forPath === "/v3.0/reimbursement/{orgID}",
          ).queryParams?.targetdatetime,
        ).to.not.exist;
      });
    });

    it("Should get business classifications", async () => {
      const request: IRequest = {
        headers: {},
        httpMethod: "GET",
        resourcePath: "",
        resourceURI: "",
        context: {} as IEventContext,
      };

      const res = await API.getBusinessClassifications(request, ctx);
      expect(res.statusCode).to.equal(200);
      expect(res.body).to.be.a("array");
    });

    const uvcEmail = `${Date.now().toString(36)}@live.com`;
    it("Should create a unverified customer", async () => {
      const request: IRequest = {
        headers: {},
        httpMethod: "POST",
        resourcePath: "",
        resourceURI: "",
        context: {} as IEventContext,
        requestBody: {
          firstName: "Unit",
          lastName: "Test",
          email: uvcEmail,
        },
      };

      const id = await API.createCustomer(request, ctx);
      uvcId = id.body as string;
      expect(uvcId).to.be.a("string");
    });

    it("Should verify a customer", async () => {
      // console.log("ID", { uvcId });
      const request: IRequest = {
        headers: {},
        httpMethod: "PUT",
        resourcePath: "",
        resourceURI: "",
        pathParams: { customerId: uvcId },
        context: {} as IEventContext,
        requestBody: {
          firstName: "Unit",
          lastName: "Test",
          email: uvcEmail,
          address1: "1600 Pennsylvania Ave NW",
          city: "Washington",
          state: "DC",
          postalCode: "20006",
          dateOfBirth: "1976-07-04",
          ssn: "1234",
          type: "personal",
        },
      };

      const res = await API.updateCustomer(request, ctx);
      expect(res.statusCode).to.equal(200);
    });

    it("Should get a customer", async () => {
      const request: IRequest = {
        headers: {},
        httpMethod: "GET",
        resourcePath: "",
        resourceURI: "",
        pathParams: { customerId: uvcId },
        context: {} as IEventContext,
      };
      const res = await API.getCustomer(request, ctx);
      expect(res.statusCode).to.equal(200);

      const body = res.body as object;
      expect(body["id"]).to.equal(uvcId);
      //expect(body['status']).to.equal('verified');
    });

    it("Should get client token", async () => {
      const request: IRequest = {
        headers: {},
        httpMethod: "POST",
        resourcePath: "",
        resourceURI: "",
        context: {} as IEventContext,
        requestBody: {
          action: "customer.create",
        },
      };

      const res = await API.getClientToken(request, ctx);
      expect(res.statusCode).to.equal(200);
      expect(res.body["token"]).to.be.a("string");
    });

    it("Should add a funding-source", async () => {
      const accountNumber: string = (
        "00000000000" + (Date.now() - new Date("2022-01-01").getTime()).toString()
      ).slice(-12);
      const request: IRequest = {
        headers: {},
        httpMethod: "POST",
        resourcePath: "",
        resourceURI: "",
        pathParams: { customerId: uvcId },
        context: {} as IEventContext,
        requestBody: {
          routingNumber: "121000358",
          accountNumber,
          bankAccountType: "checking",
          name: "Unit Test Account",
        },
      };

      const res = await API.createFundingSource(request, ctx);
      fundingSourceId = res.body as string;
      expect(res.statusCode).to.equal(201);
      expect(res.body).to.be.a("string");
    });

    it("Should list funding-sources", async () => {
      const request: IRequest = {
        headers: {},
        httpMethod: "GET",
        resourcePath: "",
        resourceURI: "",
        pathParams: { customerId: uvcId },
        context: {} as IEventContext,
      };
      const res = await API.listFundingSources(request, ctx);
      expect(res.statusCode).to.equal(200); // FIXME what is this supposed to be
      const body = res.body as object;
      expect(body).toHaveLength(1);
    });

    it("Should rename a funding-source", async () => {
      const request: IRequest = {
        headers: {},
        httpMethod: "PUT",
        resourcePath: "",
        resourceURI: "",
        pathParams: { fundingSourceId },
        context: {} as IEventContext,
        requestBody: {
          id: fundingSourceId,
          name: "Mr Underhill's Checking",
        },
      };

      const res = await API.updateFundingSource(request, ctx);
      expect(res.statusCode).to.equal(200);
    });

    it("Should get a funding-source", async () => {
      const request: IRequest = {
        headers: {},
        httpMethod: "GET",
        resourcePath: "",
        resourceURI: "",
        pathParams: { fundingSourceId },
        context: {} as IEventContext,
      };
      const res = await API.getFundingSource(request, ctx);
      const body = res.body as object;
      expect(body["id"]).to.equal(fundingSourceId);
      expect(body["name"]).to.equal("Mr Underhill's Checking");
    });

    it("Should initiate micro-deposits", async () => {
      const request: IRequest = {
        headers: {},
        httpMethod: "POST",
        resourcePath: "",
        resourceURI: "",
        pathParams: { fundingSourceId },
        context: {} as IEventContext,
      };

      const res = await API.initiateMicroDeposits(request, ctx);
      expect(res.statusCode).to.equal(201);
    });

    it("Should get micro-deposits details", async () => {
      const request: IRequest = {
        headers: {},
        httpMethod: "POST",
        resourcePath: "",
        resourceURI: "",
        pathParams: { fundingSourceId },
        context: {} as IEventContext,
      };

      const res = await API.getMicroDepositStatus(request, ctx);
      expect(res.statusCode).to.equal(200);
    });

    it("Should delete funding-source", async () => {
      const request: IRequest = {
        headers: {},
        httpMethod: "POST",
        resourcePath: "",
        resourceURI: "",
        pathParams: { fundingSourceId },
        context: {} as IEventContext,
      };

      const res = await API.deleteFundingSource(request, ctx);
      expect(res.statusCode).to.equal(200);
    });

    //will be applied after transfer
    it("Webhook", async () => {
      const request: IRequest = {
        headers: {},
        httpMethod: "POST",
        resourcePath: "",
        resourceURI: "",
        pathParams: { fundingSourceId },
        context: {} as IEventContext,
        requestBody: {
          topic: DwollaEvent.CUSTOMER_MICRODEPOSITS_ADDED,
          _links,
        },
      };
      const body = JSON.stringify(request.requestBody);
      request.headers["X-Request-Signature-SHA-256"] = createHmac("sha256", webhookSignSecret)
        .update(body)
        .digest("hex");
      const res = await API.handleWebHooks(request, ctx);
      expect(res.statusCode).to.equal(204);
    });

    it("Verifying email template data are generated correctly", async () => {
      const dwollaEventHandler = new DwollaEventHandler(mockEventData);
      await dwollaEventHandler.publish(DwollaEvent.CUSTOMER_FUNDING_SOURCE_ADDED, ctx);
      const mailParams = dwollaEventHandler.reimbursementData.email.params;

      expect(dwollaEventHandler.reimbursementData.email.isActive).to.be.true;
      expect(mailParams.notificationType).to.equal(mockEventData.notificationType);
      // @ts-expect-error TS18048
      expect(mailParams.customerName).to.equal(mockEventData.destinationFundingSource.name);
      // @ts-expect-error TS18048
      expect(mailParams.spenderCustomerName).to.equal(mockEventData.destinationFundingSource.name);
      expect(mailParams.timestamp).to.equal(mockEventData.timestamp);
      expect(mailParams.accountCode).to.equal(
        // @ts-expect-error TS2532
        mockEventData.organization.cardPrograms[0].comdataID.accountCode,
      );
      // @ts-expect-error TS18048
      expect(mailParams.bankAccountNickName).to.equal(mockEventData.fundingSource.name);
      expect(mailParams.spenderFinancialInstitutionName).to.equal(
        // @ts-expect-error TS18048
        mockEventData.fundingSource.bankName,
      );
      Expect.exists(mockEventData.transfer);
      expect(mailParams.totalBatchedTransferAmount).to.equal(
        `$${Number(mockEventData.transfer.totalAmount) / 100}`,
      );
      expect(mailParams.spenderBatchedTransferAmount).to.equal(
        `$${Number(mockEventData.transfer.totalAmount) / 100}`,
      );
      expect(mailParams.eventType).to.equal(ReimbursementEventType.FundingSourceAdded);
      expect(mailParams.recipients[0]?.ID).to.equal(mockEventData.users[0]!.ID);
      expect(mailParams.recipients[0]?.emailAddress).to.equal(mockEventData.users[0]!.emailAddress);
      expect(mailParams.recipients[0]?.firstName).to.equal(mockEventData.users[0]!.firstName);
      expect(mailParams.recipients[0]?.lastName).to.equal(mockEventData.users[0]!.lastName);
    });

    it("Should create reimbursement transfers status to Payment Error when org has indirect policy", async () => {
      setOrgIsDirectReimbursable(false);

      const requestDirectToIndirect: IRequest = {
        headers: {},
        httpMethod: "POST",
        resourcePath: "",
        resourceURI: "",
        context: {} as IEventContext,
      };

      const responseForCreatingTransfers = await API.directToIndirect(requestDirectToIndirect, ctx);
      const { batchID } = responseForCreatingTransfers.body;

      const requestTransfers: IRequest = {
        headers: {},
        httpMethod: "GET",
        resourcePath: "",
        requestURI: "http://localhost",
        resourceURI: "",
        queryParams: { batchID },
        context: {} as IEventContext,
      };

      const responseForGettingTransfers = await API.getTransfers(requestTransfers, ctx);
      const transfers = responseForGettingTransfers.body.items;

      for (const transfer of transfers) {
        expect(transfer.status).to.equal("Payment Error");
        expect(transfer.errorDetails.code).to.equal("Invalid");
        expect(transfer.errorDetails.description).to.equal(
          "The reimbursements policy changed to Indirect before this expense was processed for ACH.",
        );
      }
    });

    it("Should create reimbursement transfers status to Payment Error when org has direct policy", async () => {
      setOrgIsDirectReimbursable(true);

      const requestDirectToIndirect: IRequest = {
        headers: {},
        httpMethod: "POST",
        resourcePath: "",
        resourceURI: "",
        context: {} as IEventContext,
      };

      const responseForCreatingTransfers = await API.directToIndirect(requestDirectToIndirect, ctx);
      const { batchID } = responseForCreatingTransfers.body;

      const requestTransfers: IRequest = {
        headers: {},
        httpMethod: "GET",
        resourcePath: "",
        requestURI: "http://localhost",
        resourceURI: "",
        queryParams: { batchID },
        context: {} as IEventContext,
      };

      const responseForGettingTransfers = await API.getTransfers(requestTransfers, ctx);
      const transfers = responseForGettingTransfers.body.items;
      for (const transfer of transfers) {
        expect(transfer.status).to.equal("Payment Error");
        expect(transfer.errorDetails.code).to.equal("Policy Error");
        expect(transfer.errorDetails.description).to.equal(
          "An error occurred processing this payment",
        );
      }
    });

    it("Initiate-retry transfer and check retry attributes", async () => {
      // Initialize and store a transfer with 'Payment Error' status.
      const integrationInfo = {
        dwolla: {
          externalID: "123456789",
          fundingSources: [
            {
              id: fundingSourceId,
              accountName: "Test",
              bankName: "Test",
              accountType: "CHECKING",
              uses: "REIMBURSEMENTS",
              isVerified: true,
            },
          ],
        },
      };

      createUser(ctx.user.orgID, ctx.user.roles, ctx.user.ID, {
        integrationInfo,
      });

      const preparedTransfersRes = await Dwolla.prepareTransfers(ctx, {
        orgID: ctx.user.orgID,
        batchID: Utils.newID(),
        status: "Payment Error",
      });
      const { batchID } = preparedTransfersRes.body;

      const requestTransfers: IRequest = {
        headers: {},
        httpMethod: "GET",
        resourcePath: "",
        requestURI: "http://localhost",
        resourceURI: "",
        queryParams: { batchID },
        context: {} as IEventContext,
      };

      const responseForGettingTransfers = await API.getTransfers(requestTransfers, ctx);
      expect(preparedTransfersRes.statusCode).to.equal(200);
      expect(responseForGettingTransfers.statusCode).to.equal(200);

      const preparedTransfers = responseForGettingTransfers.body.items as IDwollaTransfer[];
      const [transfer] = preparedTransfers;
      Expect.exists(transfer, "preparedTransfers should have at least one valid entry");

      //Initiate a retry transfer.
      const retryTransferRes = await API.initiateRetryTransferByID(
        {
          headers: {},
          httpMethod: "POST",
          resourcePath: "",
          resourceURI: "",
          context: {} as IEventContext,
          pathParams: { transferId: transfer.ID },
        },
        ctx,
      );

      expect(retryTransferRes.statusCode).to.equal(200);
      expect(retryTransferRes.body).to.exist;
      const retryTransfer = retryTransferRes.body as IDwollaTransfer;
      // Check the status code and transfer status.
      expect(retryTransfer.status).to.equal("Payment Requested");
      expect(retryTransfer).to.have.property("expiresOn");
      expect(retryTransfer).to.not.have.property("errorDetails");

      // Check for the existence and equality of 'retryOf' in the response.
      expect(retryTransfer).to.have.property("retryOf");
      expect(retryTransfer.retryOf).to.have.property("transferID", transfer.ID);
      expect(retryTransfer.retryOf).to.have.property("retryCount", 1);
      expect(retryTransfer.retryOf).to.have.property("createdDateTime");
    });

    it("Finalize-retry and check that message was queued in SQS", async () => {
      // Grab a copy of the SQS mock for easy access, and then assure it's blank
      const dwollaTransferClient = ctx.params!.DwollaTransferClient as MockSQSClient;
      dwollaTransferClient.queuedRecords = [];

      const preparedTransfersRes = await Dwolla.prepareTransfers(ctx, {
        orgID: ctx.user.orgID,
        batchID: Utils.newID(),
        status: "Payment Error",
      });
      expect(preparedTransfersRes.statusCode).to.equal(200);
      const { batchID } = preparedTransfersRes.body;

      const requestTransfers: IRequest = {
        headers: {},
        httpMethod: "GET",
        resourcePath: "",
        requestURI: "http://localhost",
        resourceURI: "",
        queryParams: { batchID },
        context: {} as IEventContext,
      };

      const responseForGettingTransfers = await API.getTransfers(requestTransfers, ctx);
      expect(responseForGettingTransfers.statusCode).to.equal(200);

      const preparedTransfers = responseForGettingTransfers.body.items as IDwollaTransfer[];
      const [transfer] = preparedTransfers;
      Expect.exists(transfer);

      // Initiate a retry transfer.
      const retryTransferRes = await API.initiateRetryTransferByID(
        {
          headers: {},
          httpMethod: "POST",
          resourcePath: "",
          resourceURI: "",
          context: {} as IEventContext,
          pathParams: { transferId: transfer.ID },
        },
        ctx,
      );
      expect(retryTransferRes.statusCode).to.equal(200);

      // Check if queue is empty.
      expect(dwollaTransferClient.queuedRecords).toHaveLength(0);

      // Initiate a finalize retry transfer.
      const finalizeRetryTransferRes = await API.finalizeRetryTransferByID(
        {
          headers: {},
          httpMethod: "POST",
          resourcePath: "",
          resourceURI: "",
          context: {} as IEventContext,
          pathParams: { transferId: retryTransferRes.body.ID },
        },
        ctx,
      );

      expect(finalizeRetryTransferRes.statusCode).to.equal(204);

      // Check if the retry transfer was queued in SQS.
      expect(dwollaTransferClient.queuedRecords).toHaveLength(1);

      const queuedTransfer = dwollaTransferClient.receive();

      expect(queuedTransfer).to.have.property("messageId");
      Expect.exists(queuedTransfer?.body);

      expect(JSON.parse(queuedTransfer.body)?.body?.transfer?.ID).to.equal(
        retryTransferRes.body.ID,
      );

      const originalTransfer = await mongo.findOneTransferByID(transfer.ID);
      expect(originalTransfer).to.have.property("retriedByTransferID", retryTransferRes.body.ID);

      const retryTransfer = await mongo.findOneTransferByID(retryTransferRes.body.ID);
      Expect.exists(retryTransfer);
      expect(retryTransfer).not.to.have.property("expiresOn");
      Expect.exists(retryTransfer?.createdBy);
      expect(retryTransfer.createdBy.firstName).to.equal(ctx.user.firstName);
      expect(retryTransfer.createdBy.lastName).to.equal(ctx.user.lastName);
      expect(retryTransfer.createdBy.userID).to.equal(ctx.user.ID);

      ctx.logger.verbose("RetryTransfer test:", { retryTransfer });
    });

    it("prepareTransfers should not persist a transfer with an expense that has already been paid", async () => {
      const preparedTransfersRes = await Dwolla.prepareTransfers(ctx, {
        orgID: ctx.user.orgID,
        batchID: Utils.newID(),
        targetDateTime: Time.now(),
      });
      expect(preparedTransfersRes.statusCode).to.equal(200);
      const { batchID } = preparedTransfersRes.body as { batchID: string };

      const requestTransfers: IRequest = {
        headers: {},
        httpMethod: "GET",
        resourcePath: "",
        requestURI: "http://localhost",
        resourceURI: "",
        queryParams: { batchID },
        context: {} as IEventContext,
      };

      const responseForGettingTransfers = await API.getTransfers(requestTransfers, ctx);
      expect(responseForGettingTransfers.statusCode).to.equal(200);

      const preparedTransfers = responseForGettingTransfers.body.items as IDwollaTransfer[];
      const cubasTransfer = preparedTransfers.find(
        (t) => t.spender.userID === "62881b5c9b9ff700677c7b5b" || t.expenses.length > 0,
      );
      Expect.exists(cubasTransfer);
      const org = await Organizations.getOrganization(ctx.user.orgID, ctx);
      const user = await Users.getUserDetails(ctx.user.orgID, cubasTransfer.spender.userID, ctx);
      const nullPersistResponse = await Dwolla.persistTransfer(
        ctx,
        cubasTransfer.type,
        cubasTransfer.orgID,
        cubasTransfer.totalAmount,
        { userID: user.ID, batchID: Utils.newID(), orgID: org.ID, expenses: [] },
        cubasTransfer.expenses,
        org,
        user,
      );
      expect(nullPersistResponse).to.equal(null);

      cubasTransfer.expenses.forEach((e) => (e.ID = Utils.newID()));
      const persistResponse = await Dwolla.persistTransfer(
        ctx,
        cubasTransfer.type,
        cubasTransfer.orgID,
        cubasTransfer.totalAmount,
        { userID: user.ID, batchID: Utils.newID(), orgID: org.ID, expenses: [] },
        cubasTransfer.expenses,
        org,
        user,
      );
      expect(persistResponse.expenses.length).to.equal(cubasTransfer.expenses.length);
    });

    // FIXME: This suite must run last because it depends on MockDwollaClient.fundingSources being populated in earlier tests
    describe("verifyMicroDeposits", () => {
      it("Should fail trying to verify micro-deposits", async () => {
        const request: IRequest = {
          headers: {},
          httpMethod: "POST",
          resourcePath: "",
          resourceURI: "",
          pathParams: { fundingSourceId },
          context: {} as IEventContext,
          requestBody: {
            amount1: "0.09",
            amount2: "0.09",
          },
        };

        const res = await API.verifyMicroDeposits(request, ctx);
        expect(res.statusCode).to.equal(200);
      });

      it("Should verify micro-deposits", async () => {
        const request: IRequest = {
          headers: {},
          httpMethod: "POST",
          resourcePath: "",
          resourceURI: "",
          pathParams: { fundingSourceId },
          context: {} as IEventContext,
          requestBody: {
            amount1: "0.04",
            amount2: "0.07",
          },
        };

        const res = await API.verifyMicroDeposits(request, ctx);
        expect(res.statusCode).to.equal(200);
      });
    });
  },
);
