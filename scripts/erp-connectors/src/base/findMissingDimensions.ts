import path from "path";

import { Forms, type IListItem } from "@core/center-sdk";
import type { IContext } from "@core/common";
import type { IDimensionValue } from "@core/erp-connectors/src/lib/connectors/base/CenterDataFormat";

import input from "../inputs/findMissingDimensions.json";
import { saveDataToJSON, withConnector, type ConnectorTypes } from "../utils";

function removeDuplicates(erpValues: IDimensionValue[]) {
  const seenValues = new Set<string>();
  const duplicates: string[] = [];
  let i = 0;

  while (i < erpValues.length) {
    const value = erpValues[i]?.name?.toLocaleLowerCase();
    if (value && seenValues.has(value)) {
      duplicates.push(value);
      erpValues.splice(i, 1);
    } else if (value) {
      seenValues.add(value);
      i++;
    }
  }

  return duplicates;
}

async function getListItems(
  ctx: IContext,
  { fieldID, externalIDs }: { externalIDs: string[]; fieldID: string },
) {
  const body: {
    externalids: string[];
    limit: number;
    showdeleted: boolean;
    showhidden: boolean;
    offset?: string;
  } = {
    showdeleted: true,
    showhidden: true,
    limit: 1000,
    externalids: externalIDs,
  };

  const items: IListItem[] = [];
  let results;

  do {
    results = await Forms.getListItemsListByFieldID(ctx, { fieldID, body });

    if (!Array.isArray(results.items)) {
      ctx.logger.error("Received an error from Forms Service", { error: results });
      throw "An error occurred while getting field item values";
    }

    items.push(...results.items);

    body.offset = results.pagination.offset;
  } while (results.pagination.next);
  return items;
}

const main = async (ctx: IContext, connector: ConnectorTypes) => {
  const { dimension, sinceDate } = input;
  const sourceTypes = await connector.getSourceTypes(ctx);
  const sourceType = sourceTypes.find((s) => s.sourceType === dimension);
  const connectorType = connector.getType();

  if (!sourceType) {
    throw `Can not find ${dimension} in sourceTypes array`;
  }

  const fields = await Forms.getExpenseFields(ctx, {
    filter: `connectorDimension[eq]:${dimension};connectorTypeCode[eq]:${connectorType}`,
    showDeleted: true,
  });
  const activeField = fields.find(({ isDeleted }) => !isDeleted);

  if (!activeField) {
    ctx.logger.info("Field is inactive.");
    return;
  }

  const fieldID = activeField.ID;

  const missingDimensions: IDimensionValue[] = [];

  let isLastPage = false;
  let pagination: { resultId?: string } = {};

  while (!isLastPage) {
    const erpResponse = await connector.getDimensionValuesFromERP(
      { ...sourceType, lastSyncCheck: sinceDate, paginationMeta: pagination },
      ctx,
    );

    const { lastPage, paginationMeta, values: erpValues } = erpResponse;

    isLastPage = lastPage;
    if (!pagination.resultId) {
      pagination = paginationMeta;
    }

    removeDuplicates(erpValues);

    const externalIDs = erpValues.map(({ externalID }) => externalID);
    const fieldValues = await getListItems(ctx, { fieldID, externalIDs });

    const fieldValuesMap = fieldValues.reduce<Record<string, IListItem>>((acc, curr) => {
      if (curr.externalID) {
        acc[curr.externalID] = curr;
      }
      return acc;
    }, {});

    for (const erpValue of erpValues) {
      const centerFieldValue = fieldValuesMap[erpValue.externalID];

      if (!centerFieldValue) {
        missingDimensions.push(erpValue);
      }
    }
  }

  saveDataToJSON(path.resolve(__dirname, "../../src/inputs/missingDimensions"), {
    fieldID,
    missingDimensions,
  });
};

void withConnector(main, { logLevel: "info" });
