import * as _ from "lodash";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  it,
  vi,
  type MockInstance,
} from "vitest";

import { EntityType, Organizations, TMCName, type IOrganization } from "@core/center-sdk";
import { fake } from "@core/fake-data";
import { Mocks } from "@core/test-utils";
import { BaseTMC, type SpotnanaTMC } from "@core/tmcs";

import { MongoTravelPolicy } from "../MongoTravelPolicy";
import { MongoTravelPolicyRuleGroup } from "../MongoTravelPolicyRuleGroup";
import { TMCTravelPolicies } from "../TMCTravelPolicies";
import { samplePolicies } from "./mocks";
import { ctx, setup, teardown, TravelApi } from "./setup-legacy-tests";

export const { UnitTestRequest } = Mocks;

describe.sequential("TMC Travel Policies", () => {
  beforeAll(setup);
  afterAll(teardown);

  let getOrganization: MockInstance;
  let sendOrgTravelPoliciesError;
  let sendOrgTravelPoliciesSQS;

  beforeEach(function () {
    getOrganization = vi
      .spyOn(Organizations, "getOrganization")
      .mockResolvedValue({} as IOrganization);
    sendOrgTravelPoliciesError = vi
      .spyOn(
        // @ts-expect-error TS18048
        ctx.params.TMCOrgTravelPoliciesSyncDLQClient,
        "send",
      )
      .mockResolvedValue({});
    sendOrgTravelPoliciesSQS = vi
      .spyOn(ctx.params!.TMCOrgTravelPoliciesSyncClient, "send")
      .mockResolvedValue({});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sends SQS messages on a good scenario, triggered by API", async ({ expect }) => {
    vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      getPolicyDetails(orgID: string, policyID: string) {
        return Promise.resolve(samplePolicies());
      },
    } as unknown as SpotnanaTMC);
    await TravelApi.requestTravelPoliciesSync(TMCName.spotnana, {
      entityType: EntityType.trips,
      tmcName: "spotnana",
      orgID: fake.cid.ID(),
    });
    expect(sendOrgTravelPoliciesSQS).toHaveBeenCalledOnce();
  });

  it("should not call getOrganization if org is part of the request", async ({ expect }) => {
    vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      getPolicyDetails(orgID: string, policyID: string) {
        return Promise.resolve(samplePolicies());
      },
    } as unknown as SpotnanaTMC);
    // const body = {
    //   externalOrgID: fake.cid.ID(),
    //   org: {
    //     ...fake.organizations.organization(),
    //     partnerFields: {
    //       spotnana: {
    //         orgID: fake.cid.ID(),
    //         legalEntityID: fake.cid.ID(),
    //       },
    //     },
    //   },
    // };
    await TravelApi.requestTravelPoliciesSync(TMCName.spotnana, {
      entityType: EntityType.trips,
      tmcName: "spotnana",
      orgID: fake.cid.ID(),
    });

    expect(getOrganization).not.toHaveBeenCalled();
  });

  it("should call getOrgannization when org was not provided", async ({ expect }) => {
    vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      getPolicyDetails(orgID: string, policyID: string) {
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
    await TMCTravelPolicies.processTravelPoliciesSync(ctx, {
      orgID: org.ID,
      tmcName: TMCName.spotnana,
      org,
    });
    expect(sendOrgTravelPoliciesError).toHaveBeenCalledOnce();
  });

  it("should create travel policies", async ({ expect }) => {
    vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      getPolicyDetails(orgID: string, policyID: string) {
        return Promise.resolve(samplePolicies()[0]);
      },
      getPolicies() {
        return Promise.resolve(samplePolicies());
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
    await TMCTravelPolicies.processTravelPoliciesSync(ctx, {
      orgID: org.ID,
      tmcName: TMCName.spotnana,
      org,
    });

    const travelPolicymongo = new MongoTravelPolicy(ctx);
    const travelPolicyGroupMongo = new MongoTravelPolicyRuleGroup(ctx);

    const policyGroups = await travelPolicyGroupMongo.getAll();
    const travelPolicies = await travelPolicymongo.getAll();
    expect(travelPolicies?.length).to.equal(1);
    expect(policyGroups?.length).to.equal(3);
  });
  it("should skip travel policy update based on updateAt prop", async ({ expect }) => {
    const mockCreateTMCClient = vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      getPolicyDetails(orgID: string, policyID: string) {
        return Promise.resolve(samplePolicies()[0]);
      },
      getPolicies() {
        return Promise.resolve(samplePolicies());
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
    await TMCTravelPolicies.processTravelPoliciesSync(ctx, {
      orgID: org.ID,
      tmcName: TMCName.spotnana,
      org,
    });

    const travelPolicymongo = new MongoTravelPolicy(ctx);

    const travelPolicies = await travelPolicymongo.getAll();

    expect(travelPolicies?.length).to.equal(1);
    expect(travelPolicies[0]?.updatedDateTime).to.equal("2023-08-28T15:13:58.000Z");

    mockCreateTMCClient.mockReturnValue({
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      getPolicyDetails(orgID: string, policyID: string) {
        return Promise.resolve(samplePolicies()[0]);
      },
      getPolicies() {
        return Promise.resolve(samplePolicies());
      },
    } as unknown as SpotnanaTMC);

    await TMCTravelPolicies.processTravelPoliciesSync(ctx, {
      orgID: org.ID,
      tmcName: TMCName.spotnana,
      org,
    });
    const travelPolicies1 = await travelPolicymongo.getAll();
    expect(travelPolicies1?.length).to.equal(1);
    expect(travelPolicies1[0]?.updatedDateTime).to.equal("2023-08-28T15:13:58.000Z");

    mockCreateTMCClient.mockReturnValue({
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      getPolicyDetails(orgID: string, policyID: string) {
        return Promise.resolve({
          ...samplePolicies()[0],
          updatedAt: {
            iso8601: "2023-08-30T15:13:58Z",
          },
        });
      },
      getPolicies() {
        return Promise.resolve(samplePolicies());
      },
    } as unknown as SpotnanaTMC);

    await TMCTravelPolicies.processTravelPoliciesSync(ctx, {
      orgID: org.ID,
      tmcName: TMCName.spotnana,
      org,
    });
    const travelPolicies2 = await travelPolicymongo.getAll();
    expect(travelPolicies2?.length).to.equal(1);
    expect(travelPolicies2[0]?.updatedDateTime).to.equal("2023-08-30T15:13:58.000Z");
  });
});
