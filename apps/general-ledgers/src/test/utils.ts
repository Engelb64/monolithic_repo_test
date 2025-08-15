import { expect } from "vitest";

import { RoleCode, type IContext, type IUser } from "@core/common";
import { getEventStore, type IDBEventItem } from "@core/dynamodb";
import { Mocks, type IApiCaller } from "@core/test-utils";

import { apiBaseURI, eventTypes } from "../consts";
import type { GeneralLedgerAccount } from "../types";
import { glMockData } from "./glData";

export const mockOrgID = "42X";

const getUser = function (orgID: string, roles: RoleCode[], id: string): IUser {
  return {
    orgID,
    loginID: "synthetic@auto.domain",
    firstName: "synthesized",
    lastName: "user",
    emailAddress: "synthetic@auto.domain",
    ID: id,
    cards: [],
    roles,
    hasToggle: () => true,
    hasRole: () => true,
    highestRole: () => RoleCode.SP,
  };
};

export const userFM = getUser(mockOrgID, [RoleCode.FM], "Finance Manager");
export const userSP = getUser(mockOrgID, [RoleCode.SP], "User 2");

export class MockServiceRequest extends Mocks.ServiceRequest {
  lambdaFunctionName = "generalledger";
  send(): Promise<IUser[]> {
    this.ctx.logger.verbose(`Sending mock REST request to ${this.resourcePath} ...`);
    return Promise.resolve([userSP, userFM]);
  }
}

export const getMockEvents = (ctx: IContext) => {
  let timestamp = Date.now();
  const events: IDBEventItem[] = [];
  let i = 0;

  while (i < glMockData.length - 1) {
    const account = glMockData[i];
    if (account?.isDeleted) {
      const event = getEventStore(ctx).createEvent(
        eventTypes.UPSERT,
        // @ts-expect-error this needs to be looked at
        account.orgID,
        { ...account, isDeleted: false },
        new Date(++timestamp).toISOString(),
      );

      events.push(event);
    }

    const event = getEventStore(ctx).createEvent(
      account?.isDeleted ? eventTypes.DELETE : eventTypes.UPSERT,
      // @ts-expect-error this needs to be looked at
      account.orgID,
      account,
      new Date(++timestamp).toISOString(),
    );

    events.push(event);
    i++;
  }

  return events;
};

export const isAscending = (gls?: GeneralLedgerAccount[]) => {
  return (
    gls?.every((x, i) => {
      // @ts-expect-error this needs to be looked at
      return i === 0 || x.code >= gls[i - 1].code;
    }) ?? false
  );
};

export const createGeneralLedgerAccount = async <T>(
  callApi: IApiCaller,
  account: Partial<Omit<GeneralLedgerAccount, "ID">>,
) => {
  const request = {
    httpMethod: "POST",
    url: apiBaseURI,
    body: account,
  };

  return await callApi<T>(request);
};

export const updateGeneralLedgerAccount = async <T>(
  callApi: IApiCaller,
  accountID: string,
  account: Partial<Omit<GeneralLedgerAccount, "ID">>,
) => {
  const request = {
    httpMethod: "PUT",
    url: `${apiBaseURI}/{glAccountID}`,
    pathParams: { glAccountID: accountID },
    body: account,
  };

  return await callApi<T>(request);
};

export const deleteGeneralLedgerAccount = async <T>(callApi: IApiCaller, accountID: string) => {
  const request = {
    httpMethod: "DELETE",
    url: `${apiBaseURI}/{glAccountID}`,
    pathParams: { glAccountID: accountID },
  };

  return await callApi<T>(request);
};

export const bulkCreateGeneralLedgerAccounts = async <T>(
  callApi: IApiCaller,
  accounts: Partial<GeneralLedgerAccount>[],
) => {
  const request = {
    httpMethod: "POST",
    url: `${apiBaseURI}/bulkcreate`,
    body: {
      glAccounts: accounts,
    },
  };

  return await callApi<T>(request);
};
