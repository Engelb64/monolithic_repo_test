import {
  afterAll,
  describe,
  vi,
  beforeEach as vitestBeforeEach,
  it as vitestIt,
  type MockInstance,
} from "vitest";

import {
  BookingType,
  Expenses as ExpenseService,
  Merchants as MerchantsService,
} from "@core/center-sdk";
import { type IContext } from "@core/common";
import type { IApiRequest } from "@core/test-utils";

import { Booking } from "../Booking";
import { MongoBooking } from "../MongoBooking";
import { MongoBookingSource } from "../MongoBookingSource";
import { automationTolerances } from "./mocks";
import { setup, teardown, type TravelTestContext } from "./setup-unit-tests";

type LocalTestContext = {
  ctx: IContext;
  expenseGetByIDStub: MockInstance;
  getMerchantByKeywordsStub: MockInstance;
  matchAndSaveSpy: MockInstance;
  mongo: MongoBooking;
  mongoSource: MongoBookingSource;
} & TravelTestContext;

const it = vitestIt<LocalTestContext>;
const beforeEach = vitestBeforeEach<LocalTestContext>;

describe("Travel", () => {
  afterAll(teardown);

  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: true });

    context.mongo = new MongoBooking(context.ctx);
    context.mongoSource = new MongoBookingSource(context.ctx);

    // mock some common functionality
    context.expenseGetByIDStub = vi.spyOn(ExpenseService, "getByID");
    context.expenseGetByIDStub.mockImplementation(() => {
      throw new Error(`unit test failed to implement expenseGetByIDStub: ${context.task.name}`);
    });

    context.getMerchantByKeywordsStub = vi.spyOn(MerchantsService, "getMerchantByKeywords");
    context.getMerchantByKeywordsStub.mockImplementation(() => {
      throw new Error(
        `unit test failed to implement getMerchantByKeywordsStub: ${context.task.name}`,
      );
    });

    return runAfter;
  });

  it("Does not allow fees to be incidentals", ({ expect }) => {
    expect(Booking.canBeIncidental(BookingType.fee)).to.be.false;
  });

  it("should have mock automation tolerances", ({ expect }) => {
    expect(automationTolerances.hotel.transactionDate, "hotel.transactionDate").to.be.greaterThan(
      0,
    );
    expect(automationTolerances.hotel.percentageAmount, "hotel.percentageAmount").to.be.greaterThan(
      0,
    );
    expect(
      automationTolerances.hotel.incidentalThresholdAmount,
      "hotel.incidentalThresholdAmount",
    ).to.be.greaterThan(0);
    expect(
      automationTolerances.vehicleRental.incidentalThresholdAmount,
      "vehicleRental.incidentalThresholdAmount",
    ).to.be.greaterThan(0);
    expect(
      automationTolerances.vehicleRental.pickUpDate,
      "vehicleRental.pickUpDate",
    ).to.be.greaterThan(0);
    expect(
      automationTolerances.vehicleRental.transactionDate,
      "vehicleRental.transactionDate",
    ).to.be.greaterThan(0);
    expect(
      automationTolerances.vehicleRental.dropOffDate,
      "vehicleRental.dropOffDate",
    ).to.be.greaterThan(0);
    expect(
      automationTolerances.vehicleRental.percentageAmount,
      "vehicleRental.percentageAmount",
    ).to.be.greaterThan(0);
    expect(
      automationTolerances.airfare.incidentalThresholdAmount,
      "airfare.incidentalThresholdAmount",
    ).to.be.greaterThan(0);
    expect(automationTolerances.airfare.departureDate, "airfare.departureDate").to.be.greaterThan(
      0,
    );
    expect(
      automationTolerances.airfare.transactionDate,
      "airfare.transactionDate",
    ).to.be.greaterThan(0);
    expect(
      automationTolerances.airfare.percentageAmount,
      "airfare.percentageAmount",
    ).to.be.greaterThan(0);
  });

  describe("Should reply with pong", () => {
    it("POST /v3.0/ping should return 200", async ({ expect, callAPI }) => {
      const request: IApiRequest = {
        httpMethod: "GET",
        url: "/v3.0/ping",
        pathParams: {},
      };
      const response = await callAPI<{ message: string }>(request);
      expect(response.statusCode).to.equal(200);
      expect(response.body?.message).to.equal("pong");
    });
  });

  describe("Should sync org trips", { timeout: 15000 }, () => {
    it("POST /v3.0/sync/org-trips/{tmcName} should trigger org trip sync", async ({
      expect,
      callAPI,
    }) => {
      const request: IApiRequest = {
        httpMethod: "POST",
        url: "/v3.0/sync/org-trips/{tmcName}",
        pathParams: {
          tmcName: "spotnana",
        },
      };
      const response = await callAPI(request);
      expect(response.statusCode).to.equal(204);
    });
  });
});
