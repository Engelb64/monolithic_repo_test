import { expect } from "vitest";

import type { IDwollaFields } from "@core/center-sdk";

import { getAPIRequest } from "./setup-unit-tests";

const organizations = "/v3.0";
const organization = "/v3.0/{organizationID}";

export namespace Utils {
  export function getOrg(orgID = "") {
    const request = getAPIRequest("GET", organization);
    if (orgID) {
      request.pathParams = { organizationID: orgID };
    }
    return request;
  }

  export function getAllOrgs() {
    return getAPIRequest("GET", organizations);
  }

  export function getCardPrograms(orgID: string) {
    const request = getAPIRequest("GET", `${organization}/cardprograms`);
    request.pathParams = { organizationID: orgID };
    return request;
  }

  export function postCardPrograms(
    orgID: string,
    programID: string,
    comdataID: { accountCode: string; customerID: string },
  ) {
    const request = getAPIRequest("POST", `${organization}/cardprograms`);
    request.pathParams = { organizationID: orgID };
    request.body = { programID };
    if (comdataID) request.body.comdataID = comdataID;
    return request;
  }

  export function postOrg(body: object) {
    const request = getAPIRequest("POST", organizations);
    request.body = body;
    return request;
  }

  export function putOrg(orgID: string, body: object) {
    const request = getAPIRequest("PUT", organization);
    request.pathParams = { organizationID: orgID };
    request.body = body;
    return request;
  }

  export function verifyOrg(orgID: string) {
    const request = getAPIRequest("PUT", `${organization}/verification`);
    request.pathParams = { organizationID: orgID };
    return request;
  }

  export function getDwollaInfo(orgID: string) {
    const request = getAPIRequest("GET", `${organization}/dwolla`);
    request.pathParams = { organizationID: orgID };
    return request;
  }

  export function addDwollaInfo(orgID: string, body: object) {
    const request = getAPIRequest("POST", `${organization}/dwolla`);
    request.pathParams = { organizationID: orgID };
    request.body = body;
    return request;
  }

  export function updateDwollaCustomer(orgID: string, body: Partial<IDwollaFields>) {
    const request = getAPIRequest("PATCH", `${organization}/dwolla`);
    request.pathParams = { organizationID: orgID };
    request.body = body;
    return request;
  }

  export function addDwollaFundingSource(orgID: string, fundingID: string) {
    const request = getAPIRequest("PUT", `${organization}/dwolla/{fundingSourceID}`);
    request.pathParams = {
      organizationID: orgID,
      fundingSourceID: fundingID,
    };
    return request;
  }

  export function removeDwollaFundingSource(orgID: string, fundingSourceID: string) {
    const request = getAPIRequest("DELETE", `${organization}/dwolla/{fundingSourceID}`);
    request.pathParams = {
      organizationID: orgID,
      fundingSourceID,
    };

    return request;
  }

  export function deleteDwollaCustomer(orgID: string) {
    const request = getAPIRequest("DELETE", `${organization}/dwolla`);
    request.pathParams = { organizationID: orgID };
    return request;
  }
}
