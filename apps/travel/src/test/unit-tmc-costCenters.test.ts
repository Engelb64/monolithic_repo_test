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

import { CostCenters, TMCName, type ICostCenter } from "@core/center-sdk";
import { FeatureTogglesV2, type IContext } from "@core/common";
import { fake } from "@core/fake-data";
import type { ILambdaErrorBody } from "@core/test-utils";
import { BaseTMC, type SpotnanaTMC } from "@core/tmcs";

import { CostCenterEventStore } from "../EventStore";
import { api, callAPI, ctx, rootUser, setup, teardown } from "./setup-legacy-tests";
import { EventBus } from "./utils";

describe.sequential("TMC CostCenters", () => {
  beforeAll(setup);
  afterAll(teardown);

  const rootID = fake.string.uuid();
  const mockedID = fake.string.uuid();

  let mockedTmcClient; //: SpotnanaTMC;
  let CostCentersStub: MockInstance;
  const costCenters = [
    {
      ID: rootID,
      name: "root",
      integrationInfo: {
        spotnana: {
          externalID: `integrated_${rootID}`,
        },
      },
    },
  ];

  beforeEach(() => {
    // Stub out spotnana client
    mockedTmcClient = {
      tmcName: TMCName.spotnana,
      getAllCostCenters: vi.fn().mockImplementation(() => {
        return Promise.resolve({
          elements: [{ id: rootID, name: "|root|457bf940-5345-4d10-a59c-4b437f5e8ebd" }],
          length: 1,
        });
      }),
      createCostCenter: vi.fn().mockResolvedValue({ id: `integrated_${mockedID}` }),
      renameCostCenter: vi.fn().mockResolvedValue(undefined),
      deleteCostCenter: vi.fn().mockResolvedValue(undefined),
    } as unknown as SpotnanaTMC;

    vi.spyOn(CostCenterEventStore, "writeEvent");
    vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue(mockedTmcClient);
    vi.spyOn(FeatureTogglesV2, "getForOrg").mockResolvedValue(["tmc.costcenters.spotnana"]);

    CostCentersStub = vi
      .spyOn(CostCenters, "getByID")
      .mockImplementation((_ctx: IContext, ID: string) => {
        return Promise.resolve(
          (costCenters.find((cc) => cc.ID === ID) || {
            ID,
            name: `costCenter_${ID}`,
          }) as unknown as ICostCenter,
        );
      });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("syncCostCentersToTMC", () => {
    it("should ne not allowed w/o CR role", async ({ expect }) => {
      const response = await callAPI<ILambdaErrorBody>({
        httpMethod: "POST",
        url: "/v3.0/tmc/costcenters/sync",
        queryParams: {
          orgid: "ce951449-45b9-4d9a-b1ce-a69868df3a0e",
        },
        body: undefined,
      });

      expect(response.statusCode).to.equal(403);
      expect(response.body?.errorMessage).to.equal(
        "Forbidden. User is not allowed to call this API.",
      );
    });
    it("should sync all active costCenters", async ({ expect }) => {
      ctx.user = rootUser;
      vi.spyOn(FeatureTogglesV2, "orgHasToggle").mockResolvedValue(true);

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/tmc/costcenters/sync",
        queryParams: {
          orgid: "ce951449-45b9-4d9a-b1ce-a69868df3a0e",
        },
        body: null,
      });

      expect(mockedTmcClient.getAllCostCenters).to.toHaveBeenCalledTimes(1);
      expect(response.statusCode).to.equal(200);
      // @ts-expect-error TS2339
      expect(response.body?.success).to.have.lengthOf(2);
    });
  });

  describe("Cost centers events", () => {
    it("should create CC in tmc", async ({ expect }) => {
      await EventBus.mockEvent(api, "costCenter", "create", ctx.user.orgID, {
        ID: mockedID,
        name: `CostCenter_${mockedID}`,
        parentID: rootID,
      });
      expect(mockedTmcClient.createCostCenter).toHaveBeenCalledWith(
        "ce951449-45b9-4d9a-b1ce-a69868df3a0e",
        {
          name: `root|CostCenter_${mockedID}|457bf940-5345-4d10-a59c-4b437f5e8ebd`,
        },
      );
    });
    it("should rename CC in tmc", async ({ expect }) => {
      CostCentersStub.mockImplementation((_ctx: IContext, ID: string) => {
        return (
          costCenters.find((cc) => cc.ID === ID) || {
            ID,
            name: `costCenter_${ID}`,
            integrationInfo: {
              spotnana: {
                externalID: `integrated_${ID}`,
              },
            },
          }
        );
      });
      await EventBus.mockEvent(api, "costCenter", "rename", ctx.user.orgID, {
        ID: mockedID,
        name: `CostCenter_${mockedID}_renamed`,
        parentID: rootID,
      });
      expect(mockedTmcClient.renameCostCenter).toHaveBeenCalledWith(
        "ce951449-45b9-4d9a-b1ce-a69868df3a0e",
        {
          id: { id: `integrated_${mockedID}` },
          name: `root|CostCenter_${mockedID}_renamed|457bf940-5345-4d10-a59c-4b437f5e8ebd`,
        },
      );
    });

    it("should delete CC in tmc", async ({ expect }) => {
      CostCentersStub.mockImplementation((_ctx: IContext, ID: string) => {
        return (
          costCenters.find((cc) => cc.ID === ID) || {
            ID,
            name: `costCenter_${ID}`,
            integrationInfo: {
              spotnana: {
                externalID: `integrated_${ID}`,
              },
            },
          }
        );
      });
      await EventBus.mockEvent(api, "costCenter", "update", ctx.user.orgID, {
        ID: mockedID,
        name: `CostCenter_${mockedID}_renamed`,
        parentID: rootID,
        archived: true,
      });

      expect(mockedTmcClient.deleteCostCenter).toHaveBeenCalledWith(
        "ce951449-45b9-4d9a-b1ce-a69868df3a0e",
        `integrated_${mockedID}`,
      );
    });
  });
});
