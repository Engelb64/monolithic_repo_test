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
  EntityType,
  Organizations,
  TMCName,
  type IOrganization,
} from "@core/center-sdk";
import { fake } from "@core/fake-data";
import { type ILambdaErrorBody } from "@core/test-utils";
import { BaseTMC, type Pnr, type SpotnanaTMC } from "@core/tmcs";

import { MongoLastSync } from "../MongoLastSync";
import { TMCLastSync } from "../TMCLastSync";
import { TMCTrips } from "../TMCTrips";
import {
  airPnr,
  carPnr,
  carPnrMultipleTravelers,
  hotelPnr,
  hotelPnrMultipleTravelers,
  sampleListTripsFromOrg,
  sampleTripDetails,
  sampleTripDetailsMultiplePnrWithMultipleTravelers,
  sampleTripDetailsPnrWithMultipleTravelers,
  sampleTripDetailsWithMultiplePnrs,
} from "./mocks";
import { getMultiAirlilneTicketsSinglePassengerPNR } from "./MultiTicketSinglePassengerPNR";
import { setup, teardown, type TravelTestContext } from "./setup-unit-tests";

type LocalTestContext = {
  getOrganization: MockInstance;
  sendOrgTripError: MockInstance;
  sendOrgTripSyncSQS: MockInstance;
  sendTripDetailsError: MockInstance;
  sendTripDetailsSQS: MockInstance;
} & TravelTestContext;

const it = vitestIt<LocalTestContext>;
const beforeEach = vitestBeforeEach<LocalTestContext>;

describe(
  "TMC Trip",
  () => {
    beforeEach(async (context) => {
      const runAfter = await setup(context, { withMongo: true });

      context.sendTripDetailsSQS = vi
        .spyOn(context.ctx.params!.TMCTripDetailsSyncClient, "send")
        .mockResolvedValue({});
      context.getOrganization = vi
        .spyOn(Organizations, "getOrganization")
        .mockResolvedValue({} as IOrganization);
      context.sendOrgTripError = vi
        .spyOn(context.ctx.params!.TMCOrgTripSyncDLQClient, "send")
        .mockResolvedValue({});
      context.sendOrgTripSyncSQS = vi
        .spyOn(context.ctx.params!.TMCOrgTripSyncClient, "send")
        .mockResolvedValue({});
      context.sendTripDetailsError = vi
        .spyOn(context.ctx.params!.TMCTripDetailsSyncDLQClient, "send")
        .mockResolvedValue({});

      return runAfter;
    });

    afterAll(teardown);

    it("sends SQS messages on a good scenario, triggered by API", async ({
      expect,
      sendOrgTripSyncSQS,
      travelApi,
    }) => {
      vi.spyOn(BaseTMC, "createTMCClient").mockResolvedValue({
        listOrganizationTrips() {
          return Promise.resolve(sampleListTripsFromOrg());
        },
        getTrip() {
          return Promise.resolve(sampleTripDetails(BookingType.airfare, {}));
        },
      } as unknown as SpotnanaTMC);
      const request = await travelApi.requestOrgSync(TMCName.spotnana, {
        entityType: EntityType.trips,
        tmcName: "spotnana",
        orgID: fake.cid.ID(),
      });
      expect(request.statusCode).to.equal(204);
      expect(sendOrgTripSyncSQS).toHaveBeenCalledOnce();
    });

    it("should not call getOrganization if org is part of the request", async ({
      expect,
      getOrganization,
      travelApi,
    }) => {
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        listOrganizationTrips() {
          return Promise.resolve(sampleListTripsFromOrg());
        },
        getTrip() {
          return Promise.resolve(sampleTripDetails(BookingType.airfare, {}));
        },
      } as unknown as SpotnanaTMC);
      const request = await travelApi.requestOrgSync(TMCName.spotnana, {
        entityType: EntityType.trips,
        tmcName: "spotnana",
        orgID: fake.cid.ID(),
      });
      expect(request.statusCode).to.equal(204);

      expect(getOrganization).not.toHaveBeenCalled();
    });

    it("should have right lastSync behavior - creates a new one if it doesn't exists", async ({
      expect,
      ctx,
      travelApi,
    }) => {
      const mongo = new MongoLastSync(ctx, ctx.user.orgID);
      await mongo.deleteAllLastSyncRecords();

      let response = await travelApi.getLastSync<ILambdaErrorBody>({
        entitytype: EntityType.trips,
      });
      expect(response.statusCode).to.equal(404);
      expect(response.body?.errorMessage).to.equal("Not found.");

      const orgID = fake.cid.ID();
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        listOrganizationTrips() {
          return Promise.resolve(sampleListTripsFromOrg());
        },
        getTrip() {
          return Promise.resolve(sampleTripDetails(BookingType.airfare, {}));
        },
      } as unknown as SpotnanaTMC);
      const org = {
        // @ts-expect-error TS2783
        ID: orgID,
        ...fake.organizations.organization(),
        partnerFields: {
          spotnana: {
            orgID,
            legalEntityID: fake.cid.ID(),
            name: "lalala",
            label: "lala",
          },
        },
      };
      await TMCTrips.processOrgTripSync(ctx, { orgID: org.ID, tmcName: TMCName.spotnana, org });

      response = await travelApi.getLastSync({ entitytype: EntityType.trips });
      expect(response.body).to.have.lengthOf(1);
    });

    it("should update lastSync if org already has an existing lastSync record", async ({
      expect,
      ctx,
      travelApi,
    }) => {
      const mongo = new MongoLastSync(ctx, ctx.user.orgID);
      await mongo.deleteAllLastSyncRecords();
      // create last sync entry for that org from API
      const orgID = fake.cid.ID();
      const lastSyncDateTime = fake.date.past({ years: 1 }).toISOString();
      const { tmcName } = fake.travel.lastSyncDateTime();
      let response;
      const entityType = EntityType.trips;

      response = await travelApi.createLastSync(
        orgID,
        tmcName,
        entityType,
        {},
        { lastSyncDateTime },
      );
      expect(response.statusCode).to.equal(201);

      response = await travelApi.getLastSync({ entitytype: EntityType.trips });
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.have.lengthOf(1);

      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        listOrganizationTrips() {
          return Promise.resolve(sampleListTripsFromOrg());
        },
        getTrip() {
          return Promise.resolve(sampleTripDetails(BookingType.airfare, {}));
        },
      } as unknown as SpotnanaTMC);
      const org = {
        ...fake.organizations.organization(),
        ID: orgID,
        partnerFields: {
          spotnana: {
            orgID,
            legalEntityID: fake.cid.ID(),
            name: "lalala",
            label: "lala",
          },
        },
      };

      await TMCTrips.processOrgTripSync(ctx, { orgID: org.ID, tmcName: TMCName.spotnana, org });
      const response1 = await travelApi.getLastSync({
        entitytype: "trips",
        tmcname: TMCName.spotnana,
      });
      expect(response1.statusCode).to.equal(200);
      await TMCTrips.processOrgTripSync(ctx, { orgID: org.ID, tmcName: TMCName.spotnana, org });
      const response2 = await travelApi.getLastSync({
        entitytype: "trips",
        tmcname: TMCName.spotnana,
      });
      expect(response2.statusCode).to.equal(200);

      expect(response.body).to.have.lengthOf(1);
    });

    it("should create lastSync records for different orgs", async ({ expect, ctx, travelApi }) => {
      const mongo = new MongoLastSync(ctx, ctx.user.orgID);
      await mongo.deleteAllLastSyncRecords();
      const orgID = fake.cid.ID();
      const orgID2 = fake.cid.ID();
      const orgID3 = fake.cid.ID();
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        listOrganizationTrips() {
          return Promise.resolve(sampleListTripsFromOrg());
        },
        getTrip() {
          return Promise.resolve(sampleTripDetails(BookingType.airfare, {}));
        },
      } as unknown as SpotnanaTMC);
      const org1 = {
        ...fake.organizations.organization(), //omg
        ID: orgID,
        partnerFields: {
          spotnana: {
            orgID,
            legalEntityID: fake.cid.ID(),
            name: "lalala",
            label: "lala",
          },
        },
      };

      await TMCTrips.processOrgTripSync(ctx, {
        orgID: org1.ID,
        tmcName: TMCName.spotnana,
        org: org1,
      });
      const response1 = await travelApi.getLastSync({
        entitytype: "trips",
        tmcname: TMCName.spotnana,
      });
      expect(response1.statusCode).to.equal(200);

      const org2 = {
        ...fake.organizations.organization(),
        ID: orgID2,
        partnerFields: {
          spotnana: {
            orgID,
            legalEntityID: fake.cid.ID(),
            name: "lalala",
            label: "lala",
          },
        },
      };
      await TMCTrips.processOrgTripSync(ctx, {
        orgID: org2.ID,
        tmcName: TMCName.spotnana,
        org: org2,
      });
      const org3 = {
        ...fake.organizations.organization(),
        ID: orgID3,
        partnerFields: {
          spotnana: {
            orgID,
            legalEntityID: fake.cid.ID(),
            name: "lalala",
            label: "lala",
          },
        },
      };
      await TMCTrips.processOrgTripSync(ctx, {
        orgID: org3.ID,
        tmcName: TMCName.spotnana,
        org: org3,
      });

      const response2 = await travelApi.getLastSync({
        entitytype: "trips",
        tmcname: TMCName.spotnana,
      });
      expect(response2.statusCode).to.equal(200);
      await TMCTrips.processOrgTripSync(ctx, {
        orgID: org3.ID,
        tmcName: TMCName.spotnana,
        org: org3,
      });
      const response3 = await travelApi.getLastSync({
        entitytype: "trips",
        tmcname: TMCName.spotnana,
      });
      expect(response3.statusCode).to.equal(200);
      expect(response3.body).to.have.lengthOf(3);
    });

    it("It sends a msg to the DLQ when listOrganizationTrips errors out", async ({
      expect,
      sendOrgTripError,
      ctx,
    }) => {
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        listOrganizationTrips() {
          return Promise.reject("bad error from org service");
        },
      } as unknown as SpotnanaTMC);
      const org = {
        // @ts-expect-error TS2783
        ID: fake.cid.ID(),
        ...fake.organizations.organization(),
        partnerFields: {
          spotnana: {
            orgID: fake.cid.ID(),
            legalEntityID: fake.cid.ID(),
            name: "lalala",
            label: "lala",
          },
        },
      };
      await TMCTrips.processOrgTripSync(ctx, { orgID: org.ID, tmcName: TMCName.spotnana, org });
      expect(sendOrgTripError).toHaveBeenCalledOnce();
      // expect(response.body.errorMessage).to.exist;
    });

    it("It should not update lastSyncDate if listOrganizationTrips errors out", async ({
      expect,
      ctx,
      sendOrgTripError,
    }) => {
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        listOrganizationTrips() {
          return Promise.reject("bad error from org service");
        },
      } as unknown as SpotnanaTMC);
      const lastSyncUpdateSpy = vi.spyOn(TMCLastSync, "patchMongoLastSync");
      const org = {
        // @ts-expect-error TS2783
        ID: fake.cid.ID(),
        ...fake.organizations.organization(),
        partnerFields: {
          spotnana: {
            orgID: fake.cid.ID(),
            legalEntityID: fake.cid.ID(),
            name: "lalala",
            label: "lala",
          },
        },
      };
      await TMCTrips.processOrgTripSync(ctx, { orgID: org.ID, tmcName: TMCName.spotnana, org });
      expect(sendOrgTripError).toHaveBeenCalledOnce();
      expect(lastSyncUpdateSpy).not.toHaveBeenCalled();
    });

    it("It sends a msg to the DLQ when getTrip errors out", async ({
      expect,
      sendTripDetailsError,
      ctx,
    }) => {
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        listOrganizationTrips() {
          return Promise.resolve(sampleListTripsFromOrg());
        },
        getTrip() {
          return Promise.reject("bad error");
        },
      } as unknown as SpotnanaTMC);
      const org = {
        // @ts-expect-error TS2783
        ID: fake.cid.ID(),
        ...fake.organizations.organization(),
        partnerFields: {
          spotnana: {
            orgID: fake.cid.ID(),
            legalEntityID: fake.cid.ID(),
            name: "lalala",
            label: "lala",
          },
        },
      };
      await TMCTrips.processOrgTripSync(ctx, { orgID: org.ID, tmcName: TMCName.spotnana, org });
      expect(sendTripDetailsError).toHaveBeenCalledOnce();
    });

    it("It should still update lastSyncDate if some trips fail, counting on DLQ", async ({
      expect,
      ctx,
      sendTripDetailsError,
    }) => {
      const lastSyncUpdateSpy = vi.spyOn(TMCLastSync, "patchMongoLastSync");
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        listOrganizationTrips() {
          return Promise.resolve(sampleListTripsFromOrg());
        },
        getTrip() {
          return Promise.reject("bad error");
        },
      } as unknown as SpotnanaTMC);
      const org = {
        // @ts-expect-error TS2783
        ID: fake.cid.ID(),
        ...fake.organizations.organization(),
        partnerFields: {
          spotnana: {
            orgID: fake.cid.ID(),
            legalEntityID: fake.cid.ID(),
            name: "lalala",
            label: "lala",
          },
        },
      };
      await TMCTrips.processOrgTripSync(ctx, { orgID: org.ID, tmcName: TMCName.spotnana, org });
      expect(sendTripDetailsError).toHaveBeenCalledOnce();
      expect(lastSyncUpdateSpy).toHaveBeenCalledOnce();
    });

    it("should process multiple pnrs on a given trip", async ({
      expect,
      ctx,
      sendTripDetailsSQS,
      sendTripDetailsError,
    }) => {
      const trip = sampleTripDetailsWithMultiplePnrs();
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        listOrganizationTrips() {
          return Promise.resolve(sampleListTripsFromOrg());
        },
        getTrip() {
          return Promise.resolve(trip);
        },
      } as unknown as SpotnanaTMC);
      const org = {
        // @ts-expect-error TS2783
        ID: fake.cid.ID(),
        ...fake.organizations.organization(),
        partnerFields: {
          spotnana: {
            orgID: fake.cid.ID(),
            legalEntityID: fake.cid.ID(),
            name: "lalala",
            label: "lala",
          },
        },
      };
      await TMCTrips.processOrgTripSync(ctx, { orgID: org.ID, tmcName: TMCName.spotnana, org });
      expect(trip.pnrs.length, "number of pnrs").to.equal(3);
      expect(sendTripDetailsSQS).toHaveBeenCalledTimes(3);
      expect(sendTripDetailsError).not.toHaveBeenCalled();
    });

    it("should process given tripIDs directly", async ({ expect, callAPI }) => {
      const trip = sampleTripDetailsWithMultiplePnrs();
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getTrip() {
          return Promise.resolve(trip);
        },
      } as unknown as SpotnanaTMC);

      const request: any = {
        httpMethod: "POST",
        url: "/v3.0/sync/trips/{tmcName}",
        pathParams: { tmcName: "spotnana" },
        queryParams: {},
        body: {
          tripIDs: ["123", "456", "789"],
        },
      };
      const response = await callAPI(request);
      expect(response.statusCode).to.equal(200);
    });

    it("should continue processing even if single pnr fails to be queued", async ({
      expect,
      ctx,
      sendTripDetailsSQS,
      sendTripDetailsError,
    }) => {
      const trip = sampleTripDetailsWithMultiplePnrs();
      // fail queueing the second pnr
      sendTripDetailsSQS
        .mockClear()
        .mockResolvedValueOnce({})
        .mockRejectedValueOnce({})
        .mockResolvedValueOnce({});

      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        listOrganizationTrips() {
          return Promise.resolve(sampleListTripsFromOrg());
        },
        getTrip() {
          return Promise.resolve(trip);
        },
      } as unknown as SpotnanaTMC);
      const org = {
        // @ts-expect-error TS2783
        ID: fake.cid.ID(),
        ...fake.organizations.organization(),
        partnerFields: {
          spotnana: {
            orgID: fake.cid.ID(),
            legalEntityID: fake.cid.ID(),
            name: "lalala",
            label: "lala",
          },
        },
      };
      await TMCTrips.processOrgTripSync(ctx, { orgID: org.ID, tmcName: TMCName.spotnana, org });
      expect(trip.pnrs.length, "number of pnrs").to.equal(3);
      expect(sendTripDetailsSQS).toHaveBeenCalledTimes(3);
      expect(sendTripDetailsError).toHaveBeenCalledOnce();
    });

    it("should update lastSyncDate even if some pnr fails to be queued, using DLQ to handle failures", async ({
      expect,
      ctx,
      sendTripDetailsSQS,
      sendTripDetailsError,
    }) => {
      const trip = sampleTripDetailsWithMultiplePnrs();
      // fail queueing the second pnr
      sendTripDetailsSQS
        .mockClear()
        .mockResolvedValueOnce({})
        .mockRejectedValueOnce({})
        .mockResolvedValueOnce({});

      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        listOrganizationTrips() {
          return Promise.resolve(sampleListTripsFromOrg());
        },
        getTrip() {
          return Promise.resolve(trip);
        },
      } as unknown as SpotnanaTMC);
      const lastSyncUpdateSpy = vi.spyOn(TMCLastSync, "patchMongoLastSync");
      const org = {
        // @ts-expect-error TS2783
        ID: fake.cid.ID(),
        ...fake.organizations.organization(),
        partnerFields: {
          spotnana: {
            orgID: fake.cid.ID(),
            legalEntityID: fake.cid.ID(),
            name: "lalala",
            label: "lala",
          },
        },
      };
      await TMCTrips.processOrgTripSync(ctx, { orgID: org.ID, tmcName: TMCName.spotnana, org });
      expect(trip.pnrs.length, "number of pnrs").to.equal(3);
      expect(sendTripDetailsSQS).toHaveBeenCalledTimes(3);
      expect(sendTripDetailsError).toHaveBeenCalledOnce();
      expect(lastSyncUpdateSpy).toHaveBeenCalledOnce();
    });

    it("should split a pnr up by traveler", async ({
      expect,
      ctx,
      sendTripDetailsSQS,
      sendTripDetailsError,
    }) => {
      const trip = sampleTripDetailsPnrWithMultipleTravelers();

      // Ensures that someone didn't change our mock data - updated
      expect(
        trip.pnrs[0]?.pnrDetails.airPnr?.itineraryInfo.legs[0]?.flights[0]?.seats,
      ).to.have.lengthOf(1);
      expect(
        trip.pnrs[0]?.pnrDetails.airPnr?.itineraryInfo.legs[1]?.flights[0]?.seats,
      ).to.have.lengthOf(1);

      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        listOrganizationTrips() {
          return Promise.resolve(sampleListTripsFromOrg());
        },
        getTrip() {
          return Promise.resolve(trip);
        },
      } as unknown as SpotnanaTMC);
      const org = {
        // @ts-expect-error TS2783
        ID: fake.cid.ID(),
        ...fake.organizations.organization(),
        partnerFields: {
          spotnana: {
            orgID: fake.cid.ID(),
            legalEntityID: fake.cid.ID(),
            name: "lalala",
            label: "lala",
          },
        },
      };
      await TMCTrips.processOrgTripSync(ctx, { orgID: org.ID, tmcName: TMCName.spotnana, org });
      expect(trip.pnrs.length, "number of pnrs").to.equal(1);
      // @ts-expect-error TS2532
      expect(trip.pnrs[0].travelerDetails.length, "number of travelers").to.equal(2);
      expect(sendTripDetailsSQS).toHaveBeenCalledTimes(2);
      expect(sendTripDetailsError).not.toHaveBeenCalled();

      const pnr1 = sendTripDetailsSQS.mock.calls?.[0]?.[0].pnrInfo;
      const travelerDetails1 = pnr1.travelerDetails;
      expect(travelerDetails1.length, "number of travelers per enqueue 1").to.equal(1);
      expect(pnr1.pnrDetails.airPnr.itineraryInfo.legs[0].flights[0].seats).to.have.lengthOf(1);
      expect(pnr1.pnrDetails.airPnr.itineraryInfo.legs[1].flights[0].seats).to.have.lengthOf(1);

      const pnr2 = sendTripDetailsSQS.mock.calls?.[1]?.[0].pnrInfo;
      const travelerDetails2 = pnr2.travelerDetails;
      expect(travelerDetails2.length, "number of travelers per enqueue 2").to.equal(1);
    });

    it("should split trip by pnrs and travelers per pnr", async ({
      expect,
      ctx,
      sendTripDetailsSQS,
      sendTripDetailsError,
    }) => {
      const trip = sampleTripDetailsMultiplePnrWithMultipleTravelers();

      // Ensures that someone didn't change our mock data
      expect(trip.pnrs.length, "number of pnrs").to.equal(5);
      const { pnrs } = trip;
      const [pnr0, pnr1, pnr2, pnr3, pnr4] = pnrs;
      const numTravelers = pnrs.map((pnr) => pnr.travelerDetails.length);

      expect(numTravelers[0], "number of travelers pnr0").to.equal(1);
      expect(numTravelers[1], "number of travelers pnr1").to.equal(2);
      expect(numTravelers[2], "number of travelers pnr2").to.equal(1);
      expect(numTravelers[3], "number of travelers pnr3").to.equal(2);
      expect(numTravelers[4], "number of travelers pnr4").to.equal(1);
      const totalTravelers = numTravelers.reduce((a, b) => a + b, 0); // 7
      // account for CV3-23497 - no ticket info should not result in a booking
      const numTravelersWithBookings = totalTravelers - 1; // 6
      // @ts-expect-error TS18048
      expect(pnr0.pnrDetails.airPnr.itineraryInfo.legs).to.have.lengthOf(1);
      // @ts-expect-error TS18048
      expect(pnr0.pnrDetails.airPnr.itineraryInfo.legs[0].flights).to.have.lengthOf(1);
      // @ts-expect-error TS18048
      expect(pnr0.pnrDetails.airPnr.itineraryInfo.legs[0].flights[0].seats).to.have.lengthOf(23);
      // @ts-expect-error TS18048
      expect(pnr0.pnrDetails.airPnr.itineraryInfo.legs).to.have.lengthOf(1);
      // @ts-expect-error TS18048
      expect(pnr0.pnrDetails.airPnr.itineraryInfo.legs[0].flights).to.have.lengthOf(1);
      // @ts-expect-error TS18048
      expect(pnr0.pnrDetails.airPnr.ticketInfos, "number tickets on pnr0").to.have.lengthOf(1);
      // @ts-expect-error TS18048
      expect(pnr1.pnrDetails.airPnr.itineraryInfo.legs[0].flights[0].seats).to.have.lengthOf(25);
      // @ts-expect-error TS18048
      expect(pnr1.pnrDetails.airPnr.itineraryInfo.legs).to.have.lengthOf(1);
      // @ts-expect-error TS18048
      expect(pnr1.pnrDetails.airPnr.itineraryInfo.legs[0].flights).to.have.lengthOf(1);
      // @ts-expect-error TS18048
      expect(pnr1.pnrDetails.airPnr.ticketInfos, "number tickets on pnr1").to.have.lengthOf(2);
      // @ts-expect-error TS18048
      expect(pnr2.pnrDetails.airPnr.itineraryInfo.legs[0].flights[0].seats).to.have.lengthOf(26);
      // @ts-expect-error TS18048
      expect(pnr2.pnrDetails.airPnr.itineraryInfo.legs).to.have.lengthOf(1);
      // @ts-expect-error TS18048
      expect(pnr2.pnrDetails.airPnr.itineraryInfo.legs[0].flights).to.have.lengthOf(1);
      // @ts-expect-error TS18048
      expect(pnr2.pnrDetails.airPnr.ticketInfos, "number tickets on pnr2").to.have.lengthOf(0);
      // @ts-expect-error TS18048
      expect(pnr3.pnrDetails.airPnr.itineraryInfo.legs[0].flights[0].seats).to.have.lengthOf(28);
      // @ts-expect-error TS18048
      expect(pnr3.pnrDetails.airPnr.itineraryInfo.legs).to.have.lengthOf(1);
      // @ts-expect-error TS18048
      expect(pnr3.pnrDetails.airPnr.itineraryInfo.legs[0].flights).to.have.lengthOf(1);
      // @ts-expect-error TS18048
      expect(pnr3.pnrDetails.airPnr.ticketInfos, "number tickets on pnr3").to.have.lengthOf(2);
      // @ts-expect-error TS18048
      expect(pnr4.pnrDetails.airPnr).to.not.exist;

      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        listOrganizationTrips() {
          return Promise.resolve(sampleListTripsFromOrg());
        },
        getTrip() {
          return Promise.resolve(trip);
        },
      } as unknown as SpotnanaTMC);
      const org = {
        // @ts-expect-error TS2783
        ID: fake.cid.ID(),
        ...fake.organizations.organization(),
        partnerFields: {
          spotnana: {
            orgID: fake.cid.ID(),
            legalEntityID: fake.cid.ID(),
            name: "lalala",
            label: "lala",
          },
        },
      };
      await TMCTrips.processOrgTripSync(ctx, { orgID: org.ID, tmcName: TMCName.spotnana, org });
      expect(sendTripDetailsError).not.toHaveBeenCalled();

      // trip details enqueued for each pnr, for each traveler
      // NOTE: Some of these bookings are CANCELLED, in the future we may not process them???
      expect(sendTripDetailsSQS).toHaveBeenCalledTimes(numTravelersWithBookings);
      const numSeats = [];
      const expectedPnrIds = [
        pnr0!.pnrId,
        pnr1!.pnrId,
        pnr1!.pnrId,
        pnr3!.pnrId,
        pnr3!.pnrId,
        pnr4!.pnrId,
      ];
      expect(expectedPnrIds, "expect pnr for each viable option").to.have.lengthOf(
        numTravelersWithBookings,
      );
      for (let i = 0; i < numTravelersWithBookings; i++) {
        // expect it enqueue to be with a single traveler
        const [{ pnrInfo }] = sendTripDetailsSQS.mock.calls[i] ?? [];
        const { pnrDetails, travelerDetails, pnrId } = pnrInfo;
        expect(travelerDetails.length, `number of travelers per enqueue ${i}`).to.equal(1);
        expect(pnrId, `pnr ${i} enqueued as expected`).to.equal(expectedPnrIds[i]);
        // Grab the number of seats for this call so we can compare it below
        // Remember, these may not all be airPnr records
        // @ts-expect-error TS2322
        numSeats[i] = pnrDetails.airPnr?.itineraryInfo.legs[0].flights[0].seats.length;
      }
      // This is fragile. We will need to rewrite this once we are using random fake data
      expect(numSeats[0], "numseats for enqueue 0").to.equal(23);
      expect(numSeats[1], "numseats for enqueue 1").to.equal(24);
      expect(numSeats[2], "numseats for enqueue 2").to.equal(1);
      // account for CV3-23497 - no ticket info should not result in a booking
      // expect(numSeats[3], 'numseats for enqueue 2').to.equal(26);
      expect(numSeats[3], "numseats for enqueue 3").to.equal(26);
      expect(numSeats[4], "numseats for enqueue 4").to.equal(2);
      expect(numSeats[5], "numseats for enqueue 5").to.not.exist; // hotel PNR
    });

    it("should not include info on tickets for other travelers", async ({
      expect,
      ctx,
      sendTripDetailsSQS,
      sendTripDetailsError,
    }) => {
      const trip = sampleTripDetailsPnrWithMultipleTravelers();
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        listOrganizationTrips() {
          return Promise.resolve(sampleListTripsFromOrg());
        },
        getTrip() {
          return Promise.resolve(trip);
        },
      } as unknown as SpotnanaTMC);
      const org = {
        // @ts-expect-error TS2783
        ID: fake.cid.ID(),
        ...fake.organizations.organization(),
        partnerFields: {
          spotnana: {
            orgID: fake.cid.ID(),
            legalEntityID: fake.cid.ID(),
            name: "lalala",
            label: "lala",
          },
        },
      };
      await TMCTrips.processOrgTripSync(ctx, { orgID: org.ID, tmcName: TMCName.spotnana, org });
      // before split
      expect(trip.pnrs.length, "number of pnrs").to.equal(1);
      // @ts-expect-error TS2532
      expect(trip.pnrs[0].travelerDetails.length, "number of travelers").to.equal(2);
      // @ts-expect-error TS2532
      expect(trip.pnrs[0].travelerDetails[0].travelerId).to.not.equal(
        // @ts-expect-error TS2532
        trip.pnrs[0].travelerDetails[1].travelerId,
      );
      // @ts-expect-error TS2532
      const originalTickets = trip.pnrs[0].pnrDetails.airPnr.ticketInfos;
      // @ts-expect-error TS18048
      expect(originalTickets.length).to.equal(2);
      // @ts-expect-error TS18048
      expect(originalTickets[0].travelerId).not.to.equal(originalTickets[1].travelerId);
      // split
      expect(sendTripDetailsSQS).toHaveBeenCalledTimes(2);
      // assert split behavior
      const [{ pnrInfo }] = sendTripDetailsSQS.mock.calls[0] ?? [];
      expect(pnrInfo.travelerDetails.length).to.equal(1);
      const [{ travelerId }] = pnrInfo.travelerDetails;
      const tickets = pnrInfo.pnrDetails.airPnr.ticketInfos;
      for (const ticket of tickets) {
        expect(ticket.travelerId === travelerId);
      }
      expect(sendTripDetailsError).not.toHaveBeenCalled();
    });

    it("should be able to detect an airfare pnr", ({ expect }) => {
      expect(TMCTrips.getPnrBookingType(airPnr())).to.equal(BookingType.airfare);
    });

    it("should be able to detect vehicleRental pnr", ({ expect }) => {
      expect(TMCTrips.getPnrBookingType(carPnr())).to.equal(BookingType.vehicleRental);
    });

    it("should be able to detect hotel prn", ({ expect }) => {
      expect(TMCTrips.getPnrBookingType(hotelPnr())).to.equal(BookingType.hotel);
    });

    /**
     * Air PNRs can be split by Traveler
     * Tickets back reference to travelerId
     * Seats back reference to travelerId
     */
    it("should split an air pnr", ({ expect, ctx }) => {
      const trip = sampleTripDetailsPnrWithMultipleTravelers();
      const [pnr] = trip.pnrs;

      // before split
      // @ts-expect-error TS18048
      expect(pnr.travelerDetails.length, "number of travelers").to.equal(2);
      // @ts-expect-error TS18048
      expect(pnr.travelerDetails[0].travelerId).to.not.equal(
        // @ts-expect-error TS2532
        trip.pnrs[0].travelerDetails[1].travelerId,
      );
      // @ts-expect-error TS18048
      const originalTickets = pnr.pnrDetails.airPnr.ticketInfos;
      // @ts-expect-error TS18048
      expect(originalTickets.length).to.equal(2);
      // @ts-expect-error TS18048
      expect(originalTickets[0].travelerId).not.to.equal(originalTickets[1].travelerId);

      // @ts-expect-error TS2345
      const [pnr1, pnr2] = TMCTrips.splitPnrByTraveler(ctx, pnr);
      // assert split behavior
      expect(pnr1).to.exist;
      // @ts-expect-error TS18048
      const travelerId1 = pnr1.travelerDetails[0].travelerId;
      // @ts-expect-error TS18048
      const travelerId2 = pnr2.travelerDetails[0].travelerId;
      expect(travelerId1, "split by travlerId").is.not.equal(travelerId2);
      // @ts-expect-error TS18048
      expect(pnr1.travelerDetails.length).to.equal(1);
      // user can have more than 1 ticket; but this data contains only 1
      // @ts-expect-error TS18048
      expect(pnr1.pnrDetails.airPnr.ticketInfos.length).to.equal(1);
      // @ts-expect-error TS18048
      expect(pnr1.pnrDetails.airPnr.paxInfos.length).to.equal(2);

      // tickets
      // @ts-expect-error TS18048
      let tickets = pnr1.pnrDetails.airPnr.ticketInfos;
      // @ts-expect-error TS18048
      for (const ticket of tickets) {
        expect(ticket.travelerId, "tickets belong to right traveler").to.equal(travelerId1);
      }
      expect(pnr2).to.exist;
      // @ts-expect-error TS18048
      expect(pnr2.travelerDetails.length).to.equal(1);
      // @ts-expect-error TS18048
      expect(pnr2.pnrDetails.airPnr.paxInfos.length).to.equal(2);

      // @ts-expect-error TS18048
      tickets = pnr2.pnrDetails.airPnr.ticketInfos;
      // @ts-expect-error TS18048
      for (const ticket of tickets) {
        expect(ticket.travelerId, "tickets belong to right traveler").to.equal(travelerId2);
      }

      // Seats
      // eslint-disable-next-line unicorn/consistent-function-scoping
      const extractSeats = (seatsPnr) => {
        let allSeats = [];
        // each leg can have flights
        const legs = seatsPnr.pnrDetails.airPnr.itineraryInfo.legs || [];
        for (const leg of legs) {
          const { flights } = leg;
          for (const flight of flights) {
            // each flight has seat, seat can be  adjusted (?)
            const seats = flight.seats || [];
            // @ts-expect-error TS2322
            allSeats = [...allSeats, ...seats];
          }
        }
        return allSeats;
      };

      let seats = extractSeats(pnr1);
      for (const seat of seats) {
        // @ts-expect-error TS2339
        expect(seat.travelerId).to.equal(travelerId1);
      }

      seats = extractSeats(pnr2);
      for (const seat of seats) {
        // @ts-expect-error TS2339
        expect(seat.travelerId).to.equal(travelerId2);
      }
    });

    /**
     * Air PNRs will result in an expense per ticket number, so we need to split accordingly as well
     */
    it("should split air pnr by ticketnumber", ({ expect, ctx }) => {
      const pnr: Pnr = getMultiAirlilneTicketsSinglePassengerPNR();
      expect(pnr?.pnrDetails?.airPnr, "is airPnr").to.exist;
      // @ts-expect-error TS18048
      const { ticketInfos } = pnr.pnrDetails.airPnr;
      expect(ticketInfos, "ticketInfos is an array").instanceOf(Array);
      expect(ticketInfos, "two tickets").to.have.lengthOf(2);
      let [ticketNumber1, ticketNumber2] = ticketInfos.map((info) => info.ticketNumber);
      expect(ticketNumber1).to.exist;
      expect(ticketNumber2).to.exist;
      expect(ticketNumber1, "different ticket numbers").to.not.equal(ticketNumber2);

      expect(pnr.travelerDetails).to.have.lengthOf(1);
      const pnrs = TMCTrips.splitPnrByTraveler(ctx, pnr);
      expect(pnrs, "airfare pnr split per ticket number").to.have.lengthOf(2);
      const [pnr0, pnr1] = pnrs;

      // @ts-expect-error TS18048
      expect(pnr0.pnrDetails.airPnr.ticketInfos, "one ticket number per pnr").to.have.lengthOf(1);
      // @ts-expect-error TS18048
      expect(pnr1.pnrDetails.airPnr.ticketInfos, "one ticket numbrer per pnr").to.have.lengthOf(1);

      [ticketNumber1, ticketNumber2] = pnrs.map(
        // @ts-expect-error TS2532
        (thisPnr) => thisPnr.pnrDetails.airPnr.ticketInfos[0].ticketNumber,
      );

      expect(ticketNumber1, "different tickets").to.not.equal(ticketNumber2);
    });

    /**
     * There are no back references to traveler in hotelPnrs, so we can't do anything special with it
     * but we should log
     */
    it("should warn if multiple travelers on hotelPnr", ({ expect, ctx }) => {
      const pnr = hotelPnrMultipleTravelers();
      const pnrType = "hotel";
      const warnMsg = `Unexpected multiple travelers found in ${pnrType} PNR ${pnr.pnrId}`;
      const warnSpy = vi.spyOn(ctx.logger, "warn");
      // asset in state we believe
      expect(pnr.travelerDetails.length, "number of travelers").to.equal(2);
      const [pnr1, ...other] = TMCTrips.splitPnrByTraveler(ctx, pnr);
      expect(pnr1).to.exist;
      expect(other).lengthOf(0);
      expect(warnSpy).toHaveBeenCalledOnce();
      expect(warnSpy.mock.calls?.[0]?.[0]).to.equal(warnMsg);
    });

    it("should not warn if single traveler on hotelPnr", ({ expect, ctx }) => {
      // CV3-24619
      const pnr = hotelPnr();
      const warnSpy = vi.spyOn(ctx.logger, "warn");

      expect(pnr.travelerDetails.length, "number of travelers").to.equal(1);
      const [pnr1, ...other] = TMCTrips.splitPnrByTraveler(ctx, pnr);
      expect(pnr1).to.exist;
      expect(other).to.have.lengthOf(0);
      expect(warnSpy).not.toHaveBeenCalled();
    });

    /**
     * There are no back references to traveler in hotelPnrs, so we can't do anything special with it
     * but we should log
     */
    it("should warn if multiple travelers on carPnr", ({ expect, ctx }) => {
      const pnr = carPnrMultipleTravelers();
      const pnrType = "vehicleRental";
      const warnMsg = `Unexpected multiple travelers found in ${pnrType} PNR ${pnr.pnrId}`;
      const warnSpy = vi.spyOn(ctx.logger, "warn");
      // asset in state we believe
      expect(pnr.travelerDetails.length, "number of travelers").to.equal(2);
      const [pnr1, ...other] = TMCTrips.splitPnrByTraveler(ctx, pnr);
      expect(pnr1).to.exist;
      expect(other).lengthOf(0);
      expect(warnSpy).toHaveBeenCalledOnce();
      // @ts-expect-error TS2532
      expect(warnSpy.mock.calls?.[0][0]).to.equal(warnMsg);
    });
  },
  { timeout: 15000 },
);
