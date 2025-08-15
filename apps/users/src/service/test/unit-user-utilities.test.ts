import * as _ from "lodash";
import { describe, expect, it } from "vitest";

import { UserUtilities } from "../utils";
import type { ValidatePhoneError, ValidatePhoneSuccess } from "../utils/types";
import { admin, ctx } from "./setup-unit-test";

/** FIXME Something in UserUtilities related to DynamoDB breaks when running this test (in isolation? in vitest?) */
describe("UserUtilities", () => {
  ctx.user = admin;

  const costCenterList = [
    { ID: "0", name: "costCenter0" },
    { ID: "1", name: "costCenter1" },
    { ID: "2", name: "costCenter2" },
    { ID: "3", name: "costCenter3" },
    { ID: "4", name: "costCenter4" },
  ];

  it("should not show costCenter update when there is no change", () => {
    const currentCostCenters = [
      { ID: "2", name: "costCenter2" },
      { ID: "3", name: "costCenter3" },
    ];

    // 2 and 3
    const putCostCenterList = _.slice(costCenterList, 2, 4);
    const costCenterDelta: { changed: boolean; costCenters: any[] } =
      UserUtilities.determineCostCenterChanges(ctx, currentCostCenters, putCostCenterList);
    expect(costCenterDelta.changed).to.be.false;
    expect(_.isEqual(costCenterDelta.costCenters, currentCostCenters)).to.be.true;
  });

  it("should show costCenter update when there is an addition", () => {
    const currentCostCenters = [{ ID: "3", name: "costCenter3" }];

    // 2 and 3
    const putCostCenterList = _.slice(costCenterList, 2, 4);
    const costCenterDelta: { changed: boolean; costCenters: any[] } =
      UserUtilities.determineCostCenterChanges(ctx, currentCostCenters, putCostCenterList);
    expect(costCenterDelta.changed).to.be.true;
    expect(costCenterDelta.costCenters.length - currentCostCenters.length == 1).to.be.true;
    const diff = _.differenceBy(costCenterDelta.costCenters, currentCostCenters, "ID");
    expect(diff[0].ID == "2").to.be.true;
  });

  it("should show costCenter update when there is a removal", () => {
    const currentCostCenters = [
      { ID: "1", name: "costCenter1" },
      { ID: "2", name: "costCenter2" },
      { ID: "3", name: "costCenter3" },
      { ID: "4", name: "costCenter4" },
    ];

    // 2 and 3
    const putCostCenterList = _.slice(costCenterList, 2, 4);
    const costCenterDelta: { changed: boolean; costCenters: any[] } =
      UserUtilities.determineCostCenterChanges(ctx, currentCostCenters, putCostCenterList);
    expect(costCenterDelta.changed).to.be.true;

    // should have dropped 1 and 4
    const diff = _.differenceBy(currentCostCenters, costCenterDelta.costCenters, "ID");
    expect(diff.length == 2).to.be.true;
    const ids = _.map(diff, "ID");
    expect(_.indexOf(ids, "1") >= 0).to.be.true;
    expect(_.indexOf(ids, "4") >= 0).to.be.true;
  });

  it("should strip non-digit symbols from phone", () => {
    const phone = "(123) 456-7890";

    const strippedPhone = UserUtilities.validatePhone(phone);

    expect(strippedPhone.success).to.be.true;
    expect((strippedPhone as ValidatePhoneSuccess).phone).to.equal("1234567890");
  });

  it("should fail phone validation if there are more than 10 digits", () => {
    const phone = "12345678901";

    const strippedPhone = UserUtilities.validatePhone(phone);

    expect(strippedPhone.success).to.be.false;
    expect((strippedPhone as ValidatePhoneError).error).to.equal(
      "Phone number must have 10 digits when specified.",
    );
  });

  it("should fail phone validation if there are less than 10 digits", () => {
    const phone = "123456789";

    const strippedPhone = UserUtilities.validatePhone(phone);

    expect(strippedPhone.success).to.be.false;
    expect((strippedPhone as ValidatePhoneError).error).to.equal(
      "Phone number must have 10 digits when specified.",
    );
  });

  it("should treat string without digits as null phone", () => {
    const phone = "abcdefghij";

    const strippedPhone = UserUtilities.validatePhone(phone);

    expect(strippedPhone.success).to.be.true;
    expect((strippedPhone as ValidatePhoneSuccess).phone).to.be.null;
  });

  it("should parse embedded email address", () => {
    const normalEmail = "my.user@example.com";
    const complexEmail = `User Name <${normalEmail}>`;
    let email = UserUtilities.extractEmail(complexEmail);
    expect(email).to.equal(normalEmail);

    email = UserUtilities.extractEmail(normalEmail);
    expect(email).to.equal(normalEmail);
  });
});
