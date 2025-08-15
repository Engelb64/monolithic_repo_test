import { Mocks, type IApiCaller } from "@core/test-utils";

import { apiBaseURI } from "../config";

export class MockServiceRequest extends Mocks.ServiceRequest {
  send(): Promise<unknown> {
    switch (this.resourcePath) {
      default:
        throw new Error(`mock path ${this.resourcePath} not supported`);
    }
  }
}

export const createCommunicationPreferences = async (
  callApi: IApiCaller,
  userID: string,
  alternateEmail?: string,
) => {
  const request = {
    httpMethod: "POST",
    url: apiBaseURI,
    body: {
      userID,
      emails: { optOut: false, alternateEmail: alternateEmail ?? null },
      pushNotifications: { optOut: false },
    },
  };

  return await callApi<{ userID: string }>(request);
};

export const updateAlternateEmail = async (
  callApi: IApiCaller,
  userID: string,
  alternateEmail: string,
) => {
  const request = {
    httpMethod: "PUT",
    url: `${apiBaseURI}/{userID}`,
    pathParams: { userID },
    body: {
      emails: { optOut: false, alternateEmail },
      pushNotifications: { optOut: false },
    },
  };

  return await callApi(request);
};

export const deleteCommunicationPreferences = async (callApi: IApiCaller, userID: string) => {
  const request = {
    httpMethod: "DELETE",
    url: `${apiBaseURI}/{userID}`,
    pathParams: { userID },
  };

  return await callApi(request);
};
