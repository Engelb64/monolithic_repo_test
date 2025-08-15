import type { ICostCenter, ICostCenterRecord, ICostCenterRecordWithError } from "./Types";

export class Utils {
  static getCostCenterRecordWithError(
    costCenter: ICostCenterRecord,
    error: string,
  ): ICostCenterRecordWithError {
    return {
      name: costCenter?.name ?? "",
      parentID: costCenter?.parentID ?? "",
      parent: costCenter?.parent ?? "",
      externalid: costCenter?.externalid ?? "",
      error: error.replace(",", "\\,"),
    };
  }

  static setParentNameInsteadOfParentID(
    costCenters: ICostCenterRecordWithError[],
    groupedCCsByID: Record<string, ICostCenter>,
  ): ICostCenterRecordWithError[] {
    return costCenters.map((cc) => {
      const parentFromGroupedCCs = cc.parentID && groupedCCsByID[cc.parentID]?.name;

      const parent = cc.parent || parentFromGroupedCCs || "";
      delete cc.parentID;
      return { ...cc, parent };
    });
  }

  static getChildCCsByParentNameOrParentID(
    grouppedCCsForNestingByParent: Record<string, ICostCenterRecord[]>,
    parent: ICostCenterRecord,
  ): ICostCenterRecord[] {
    const byParentID = (parent.ID && grouppedCCsForNestingByParent[parent.ID]) || [];
    if (byParentID.length > 0) {
      return byParentID;
    }

    return (parent.name && grouppedCCsForNestingByParent[parent.name.toLowerCase()]) || [];
  }
}
