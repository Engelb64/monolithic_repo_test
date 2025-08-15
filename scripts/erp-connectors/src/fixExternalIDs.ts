import { getCtxMock } from "@scripts/mock";

import { RoleCode, Services, Utils } from "@core/common";

import input from "./inputs/fixFieldsWithoutExternalIDs.json";

type InputFile = {
  env: string;
  fieldID: string;
  listItems: { ID: string; isDeleted: boolean; name: string; ruleIDs: string[] }[];
  orgID: string;
};

const main = async function () {
  const { env, orgID, fieldID, listItems } = input as InputFile;
  const ctx = getCtxMock(true);
  ctx.env = env;
  ctx.user.roles = [RoleCode.CR];
  ctx.params = {
    LambdaServiceRequest: Services.LambdaServiceRequest,
  };

  try {
    const putRequest = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "PUT",
      "/v3.0/fields/{fieldID}/values/{listItemID}",
      ctx,
    );
    const DELAY = 400;

    for (const item of listItems) {
      await Utils.wait(DELAY);

      const str = typeof item.name === "string" ? item?.name?.split("-") : [];
      const externalID = str.at(-1)?.trim();
      console.log(str[-1], externalID, item.ID);

      putRequest.pathParams = { fieldID, listItemID: item.ID };
      putRequest.queryParams = { orgid: orgID };
      putRequest.body = {
        externalID,
      };

      await putRequest.send();
    }
  } catch (err) {
    console.log("error", { err });
  }
};

void main();
