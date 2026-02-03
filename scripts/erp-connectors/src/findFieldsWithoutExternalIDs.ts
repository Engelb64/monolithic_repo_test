import { getCtxMock } from "@scripts/mock";

import { RoleCode, Services, Utils } from "@core/common";

import input from "./inputs/findFieldsWithoutExternalIDs.json";

const main = async function () {
  const { env, orgID, fieldID } = input;
  const ctx = getCtxMock(true);
  ctx.env = env;
  ctx.user.roles = [RoleCode.CR];
  ctx.params = {
    LambdaServiceRequest: Services.LambdaServiceRequest,
  };

  try {
    const postRequest = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "POST",
      "/v3.0/fields/{fieldID}/values/list",
      ctx,
    );

    let isDonePagination = false;
    let offset = "";
    const fieldsWithoutExternalID = {};

    // get items from all pages
    while (!isDonePagination) {
      postRequest.pathParams = { fieldID };
      postRequest.queryParams = {
        orgid: orgID,
        limit: 1000,
        showhidden: true,
        showdeleted: false,
        offset,
        fieldID,
      };
      postRequest.body = {
        fieldID,
        limit: 1000,
        offset,
        contains: null,
        showdeleted: false,
        ruleids: null,
        showhidden: true,
        includevisibilityrules: true,
      };

      const response = await postRequest.send();
      const { items, pagination } = response;

      items.forEach((e) => {
        if (!e.externalID) {
          fieldsWithoutExternalID[e.ID] = e;
        }
      });
      if (pagination.offset == null) {
        isDonePagination = true;
      } else {
        ({ offset } = pagination);
      }
    }
    console.log(JSON.stringify(Object.values(fieldsWithoutExternalID), null, 4));
  } catch (err) {
    console.log("error", { err });
  }
};

void main();
