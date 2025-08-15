import assert from "assert";
import _ from "lodash";

import type { IDimensionValue } from "../connectors/base/CenterDataFormat";
import { Connector } from "../connectors/base/Connector";
import type { IAccount } from "../connectors/base/IAccount";
import type { ICostCenter } from "../connectors/base/ICostCenter";
import type { IERPCustomDimension } from "../connectors/base/IERPCustomDimension";

type ConvertERPCustomDimensionsItem = {
  internalid: string;
  name: string;
  scriptid: string;
  fieldvaluetyperecord?: string;
};

export default {
  /**
   * Converts a Netsuite account to Center account.
   * @param account
   */
  convertAccount: (account): IAccount => {
    assert(account, "Missing account.");
    return {
      ID: account.id,
      code: account.acctnumber,
      name:
        account.fullname ?? account.displaynamewithhierarchy ?? account.accountsearchdisplayname,
      type: account.accttype,
    };
  },

  /**
   * Converts a Netsuite department to Center cost center.
   * @param department
   */
  convertDepartment: (department): ICostCenter => {
    assert(department, "Missing department.");
    return {
      ID: department.id,
      name: department.name,
      parentID: department.parent && department.parent.length !== 0 ? department.parent : null,
    };
  },

  /**
   * convertERPCustomDimensions converts a list of dimensions received from NetSuite into a common
   * Center format.
   * @param items dimensions as recieved from NetSuite
   * @param dimensionType the kind of dimensions being received
   * @returns dimensions in a common Center format
   */
  convertERPCustomDimensions: (
    items: ConvertERPCustomDimensionsItem[],
    dimensionType: string,
  ): IERPCustomDimension[] => {
    assert(items, "custom dimension response should include items");
    assert(dimensionType, "missing dimensionType");

    return items.map(({ internalid, name, scriptid, fieldvaluetyperecord }) => ({
      name,
      key: scriptid,
      meta: { internalID: internalid, scriptID: scriptid },
      syncInternalID: fieldvaluetyperecord,
      type: dimensionType,
    }));
  },

  /**
   * Converts a generic Netsuite object to Center dimension value.
   * @param netsuiteObject a standard dimension value from NetSuite
   * @param nameProperty
   * @param shouldPrependID
   * @param shouldAppendID
   */
  // eslint-disable-next-line max-params
  convertDimensionValue: (
    netsuiteObject: Record<string, string>,
    nameProperty: string,
    shouldPrependID?: boolean,
    shouldAppendID?: boolean,
  ): IDimensionValue => {
    const externalID = netsuiteObject.id!;
    let name = netsuiteObject[nameProperty]!;

    // If both flags are on, we should append the ID
    if (shouldAppendID) {
      name = Connector.appendID(externalID, name);
    } else if (shouldPrependID) {
      name = Connector.prependID(externalID, name);
    }
    const isDeleted = netsuiteObject.isinactive === "T";
    return { externalID, name, isDeleted };
  },

  /**
   * Converts a list of Netsuite custom form objects to center objects.
   * @param customForms
   * @returns An array of customForms
   */
  convertGetAllCustomForms: (customForms) => {
    assert(customForms, "Missing customForms.");
    return _.map(customForms, (item) => {
      return {
        name: _.get(item, "platformCore:name[0]", ""),
        internalID: item.$.internalId,
      };
    });
  },
};
