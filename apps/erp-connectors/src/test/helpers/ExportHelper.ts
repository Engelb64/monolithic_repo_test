import * as querystring from "querystring";
import { expect } from "vitest";

import * as Test from "@core/test-utils";

import type { IChangeSet } from "../../lib/changelist/ChangeList";
import type {
  IAllExportSettings,
  IExportSettings,
} from "../../lib/connectors/base/IImportExportSettings";

export const ExportHelper = {
  async syncWithExpenseByIDWithERP({
    environment,
    fmToken,
    expenseID,
    postingDate,
  }: {
    environment: string;
    expenseID: string;
    fmToken: string;
    postingDate?: Date;
  }): Promise<void> {
    const from = new Date();
    from.setDate(from.getDate() - 1);
    const to = new Date();
    to.setDate(to.getDate() + 1);

    const query = querystring.encode({
      fromdate: from.toISOString(),
      todate: to.toISOString(),
      ...(postingDate && { postingdate: postingDate.toISOString() }),
    });

    const getRequest = {
      method: "GET",
      url: `/erpconnectors/v3.0/changelist?${query}`,
    };

    const {
      data: { changeSets },
    } = await Test.callAPI<{ changeSets: IChangeSet[] }>(environment, fmToken, getRequest);

    const expenseChangeSet = changeSets.find((changeSet) => changeSet.expenseID === expenseID);

    const request = {
      method: "POST",
      url: "/erpconnectors/v3.0/changeset",
      data: expenseChangeSet,
    };

    const response = await Test.callAPI<void>(environment, fmToken, request);
    expect(response.status).to.equal(204);
  },

  async getERPConfiguration(environment: string, token: string) {
    const request = {
      method: "GET",
      url: "/erpconnectors/v3.0/configuration",
    };

    return Test.callAPI<{ exportSettings: IAllExportSettings<IExportSettings> }>(
      environment,
      token,
      request,
    );
  },
};
