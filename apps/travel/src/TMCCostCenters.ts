import { get } from "lodash";

import {
  CostCenters,
  Organizations,
  TravelDataUtils,
  type ICostCenter,
  type IOrganization,
  type TMCName,
} from "@core/center-sdk";
import { ApiResponse, FeatureTogglesV2, type IContext } from "@core/common";
import {
  BaseTMC,
  type CostCenter,
  type CreateCostCenterRequest,
  type Reference,
  type SpotnanaTMC,
} from "@core/tmcs";

import { TMCOrganizations } from "./TMCOrganizations";

const FEATURE_TOGGLES_TMC_CC = "tmc.costcenters.spotnana";

export type TMCCostCenter = {
  ID: string;
  tmcID: string;
};

export type ITmcCostCenter = {
  id: string;
  name?: string;
};

type IParsedTmcCostCenter = {
  legalEntityID?: string;
  parentName?: string;
} & ITmcCostCenter;
type IGeneralTmcParams = {
  tmcClient: SpotnanaTMC;
  tmcOrgID: string;
};

export class TMCCostCenters {
  static getTmcParams(ctx: IContext, orgData: IOrganization): IGeneralTmcParams {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(orgData);
    const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName!, orgData);
    const tmcOrgID = orgData.partnerFields?.[tmcClient.tmcName]?.orgID;
    // @ts-expect-error TS2322
    return { tmcClient, tmcOrgID };
  }

  static getOrgCostCenters(
    tmcCCs: ITmcCostCenter[],
    legalEntityID: string,
  ): IParsedTmcCostCenter[] {
    if (!tmcCCs || !legalEntityID) return [];
    return tmcCCs
      ?.map(TMCCostCenters.parseTMCCCName.bind(this))
      ?.filter((el) => el.legalEntityID === legalEntityID);
  }

  static parseTMCCCName(el: ITmcCostCenter): IParsedTmcCostCenter {
    // Spotnana doesn't support nested structure of CCs
    // decided to use scheme parent|child|legalEntityID(orgID)
    // NOTE: possible conflict with separator character
    if (!el || (el.name && el.name?.indexOf("|") < 0)) {
      throw new Error("Error parsing tmc cost center name - invalid cost center format");
    }
    const parts = el.name?.split("|") || [];
    const regexp =
      /^[0-9a-fA-F]{8}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{12}$/gi;
    if (!parts[2] || !regexp.test(parts[2])) {
      throw new Error("Error parsing tmc cost center name - invalid uuid");
    }
    return {
      id: el.id,
      name: parts[1],
      parentName: parts[0],
      legalEntityID: parts[2],
    };
  }

  static getTMCCCName(
    costCenter: Partial<ICostCenter>,
    parentCC: Partial<ICostCenter>,
    legalEntityID: string,
  ): string {
    return `${parentCC ? parentCC.name : costCenter?.name}|${costCenter?.name || ""}|${
      legalEntityID || ""
    }`;
  }

  static async getAllCCs(ctx: IContext, orgData: IOrganization) {
    try {
      const orgTMCName = TMCOrganizations.getTMCNameFromOrg(orgData);
      const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName!, orgData);
      const organization = await Organizations.getOrganization(orgData.ID, ctx);
      const tmcOrgID = organization.partnerFields?.[tmcClient.tmcName]?.orgID;
      const legalEntityID = organization.partnerFields?.[tmcClient.tmcName]?.legalEntityID;

      if (!tmcOrgID) {
        throw new Error("TMC orgID is required for getting cost centers");
      }
      const tmcCCs = await tmcClient.getAllCostCenters(tmcOrgID);
      if (tmcCCs?.length && tmcCCs?.elements?.length && tmcCCs.length > tmcCCs.elements.length) {
        throw new Error("Received not all CCs");
      }
      ctx.logger.verbose(`Received ${tmcCCs.length} cost centers for tmc org ${tmcOrgID}`);
      const legalEntityCostCenters = TMCCostCenters.getOrgCostCenters(
        // @ts-expect-error TS2345
        tmcCCs?.elements,
        legalEntityID,
      );
      ctx.logger.verbose(
        `Got ${legalEntityCostCenters.length} cost centers for legalEntity: ${legalEntityID}`,
      );
      return legalEntityCostCenters;
    } catch (e) {
      ctx.logger.error("Error getting tmc cost centers: ", e);
      throw ApiResponse.invalidRequest("Error getting tmc cost centers");
    }
  }

  static async createCC(
    ctx: IContext,
    orgData: IOrganization,
    costCenter: CreateCostCenterRequest,
  ): Promise<Reference> {
    try {
      const { tmcClient, tmcOrgID } = TMCCostCenters.getTmcParams(ctx, orgData);
      return await tmcClient.createCostCenter(tmcOrgID, costCenter);
    } catch (e) {
      ctx.logger.error("Error creating cost center: ", e);
      // @ts-expect-error TS18046
      throw ApiResponse.invalidRequest(e.message || "Failed creating cost center in tmc");
    }
  }

  static async getTMCCostCenterID({
    costCenterID,
    orgID,
    tmcName,
    ctx,
  }: {
    costCenterID: string;
    ctx: IContext;
    orgID: string;
    tmcName: TMCName;
  }): Promise<string | null> {
    let tmcCostCenterID: string | null = "";
    const isFeatureToggleEnabled = await FeatureTogglesV2.orgHasToggle(
      orgID,
      FEATURE_TOGGLES_TMC_CC,
      ctx,
    ).catch((err) => {
      ctx.logger.error(
        `Error while checking if org ${orgID} has ${FEATURE_TOGGLES_TMC_CC} enabled`,
        err,
      );
      return false;
    });
    if (isFeatureToggleEnabled) {
      const defaultCostCenter = await CostCenters.getByID(ctx, costCenterID).catch((err) => {
        ctx.logger.error("Error while getting costCenter info on getTMCCostCenterID", {
          err,
          orgID,
          tmcName,
        });
        return null;
      });
      if (defaultCostCenter?.integrationInfo) {
        tmcCostCenterID = defaultCostCenter.integrationInfo[tmcName]?.externalID ?? null;
      }
    }
    return tmcCostCenterID;
  }

  static async orgCostCentersSync(orgData: IOrganization, ctx: IContext): Promise<TMCCostCenter[]> {
    const isCCToggleEnabled = await FeatureTogglesV2.orgHasToggle(
      orgData?.ID,
      FEATURE_TOGGLES_TMC_CC,
      ctx,
    ).catch((err) => {
      ctx.logger.error(
        `Error while checking if org ${orgData?.ID} has ${FEATURE_TOGGLES_TMC_CC} enabled`,
        err,
      );
      return false;
    });
    if (!isCCToggleEnabled) {
      return [];
    }
    const tmcName = TMCOrganizations.getTMCNameFromOrg(orgData);
    if (!tmcName) {
      return [];
    }
    const result = await TravelDataUtils.syncTMCCostCenters(ctx, tmcName, orgData?.ID).catch(
      (err) => {
        ctx.logger.error(`Error while sync org ${orgData?.ID} costCenters`, err);
        return null;
      },
    );
    return get(result, "success", []);
  }

  static async renameCC(
    ctx: IContext,
    orgData: IOrganization,
    costCenter: CostCenter,
  ): Promise<void> {
    try {
      const { tmcClient, tmcOrgID } = TMCCostCenters.getTmcParams(ctx, orgData);
      await tmcClient.renameCostCenter(tmcOrgID, costCenter);
    } catch (e) {
      ctx.logger.error("Error renaming cost center: ", e);
      // @ts-expect-error TS18046
      throw ApiResponse.invalidRequest(e.message || "Failed renaming cost center in tmc");
    }
  }

  static async deleteCC(
    ctx: IContext,
    orgData: IOrganization,
    costCenterId: string,
  ): Promise<void> {
    try {
      const { tmcClient, tmcOrgID } = TMCCostCenters.getTmcParams(ctx, orgData);
      await tmcClient.deleteCostCenter(tmcOrgID, costCenterId);
    } catch (e) {
      ctx.logger.error("Error removing cost center: ", e);
      // @ts-expect-error TS2339
      if (e?.details?.response?.status === 404) {
        // for next processing integration info we shouldn't throw error
        ctx.logger.warn("Cost center not found, removing integration info", e);
      } else {
        // @ts-expect-error TS18046
        throw ApiResponse.invalidRequest(e.message || "Failed removing cost center in tmc");
      }
    }
  }
}
