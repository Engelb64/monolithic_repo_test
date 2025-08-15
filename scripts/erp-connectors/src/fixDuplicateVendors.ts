/**
 * Currently we need to get the list of bad vendors from CloudWatch until we understand better how to use
 * Sage Intacct to differentiate between two "active" vendors.
 *
 * This can be done by using the following query in CW in the desired time frame and orgID for the
 * erpconnectors service, then exporting the results:
 *
 * fields @timestamp, alias as slot, servicename, logLevel, coalesce(logBody, @message) as message
 * | filter @message like "UNEXPECTED ERROR"
 *   and @message like '6ef4b2ed-ed95-4ea4-93d2-9f9bdda2eb9d' # orgID will be in userid field
 * | parse @message "Vendor '*' *" as Vendor
 * | stats count(*) by Vendor
 * | sort Vendor asc
 */

import * as fs from "fs";
import { getCtxMock } from "@scripts/mock";

import { RoleCode, Services, Utils } from "@core/common";

import input from "./inputs/base.json";

const main = async function () {
  const { env, orgID, fieldID } = input;
  const ctx = getCtxMock(true);
  ctx.env = env;
  ctx.user.roles = [RoleCode.CR];
  ctx.params = {
    LambdaServiceRequest: Services.LambdaServiceRequest,
  };

  const text = fs.readFileSync("./src/inputs/vendors.txt", "utf8");
  const vendorIDs = text.split("\n");

  try {
    const getRequest = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "GET",
      "/v3.0/fields/{fieldID}/values",
      ctx,
    );

    const putRequest = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "PUT",
      "/v3.0/fields/{fieldID}/values/{listItemID}",
      ctx,
    );

    let isDonePagination = false;
    let allItems: any = [];
    let offset = "";

    // get items from all pages
    while (!isDonePagination) {
      getRequest.pathParams = { fieldID };
      getRequest.queryParams = {
        orgid: orgID,
        limit: 1000,
        showhidden: true,
        showdeleted: true,
        offset,
      };

      const response = await getRequest.send();
      allItems = [...allItems, ...response.items];

      if (response.pagination.offset == null) {
        isDonePagination = true;
      } else {
        ({ offset } = response.pagination);
      }
    }

    // iterate through list of bad vendors and archive them by appending "_OLD" to it
    for (const vendorID of vendorIDs) {
      const match = allItems.find((item) => item.externalID == vendorID);
      if (match) {
        match.name = match.name + "_OLD";
        match.isDeleted = true;

        const listItemID = match.ID;
        putRequest.pathParams = { fieldID, listItemID };
        putRequest.queryParams = { orgid: orgID };
        putRequest.body = match;

        const response = await putRequest.send();
        console.log(response);
      }
    }
  } catch (err) {
    console.log("error", { err });
  }
};

void main();
