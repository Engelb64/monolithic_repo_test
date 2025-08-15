import { cloneDeep, set } from "lodash";
import { beforeAll, describe, expect, it } from "vitest";

import { CanBeUsedOnType } from "@core/center-sdk";
import { Time, Utils } from "@core/common";

import { Actions as actions } from "../Actions";
import { FormFieldItemType, Status } from "../Snapshots";
import { actionNotBooking } from "../standard-items/standardActions";
import { FieldUIType, type IActionRecord } from "../Types";
import { Actions, ctx, setup } from "./setup-unit-tests";

describe("Actions tests", function () {
  beforeAll(setup);

  const createdDateTime = Time.now();

  describe("Run action", () => {
    it("should success run action", async () => {
      const action: IActionRecord = {
        ID: Utils.newID(),
        createdDateTime,
        name: "Create expense",
        description: "Create expense",
        isDeleted: false,
        isUserDefined: false,
        type: FormFieldItemType.ACTION,
        canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
        status: Status.Active,
        uiType: FieldUIType.button,
        orgID: "test-org",
        creatorID: "test-creator",
        property: "",
        definition: {
          type: "http",
          method: "POST",
          service: "expenses",
          path: "/v3.0",
          body: {
            amount: 333,
            isOOP: true,
          },
        },
        definitionParams: [],
      };
      const response = await Actions.create(action, 200);
      const currentAction = await Actions.getByID(response?.ID, 200);
      expect(currentAction).to.exist;
      await Actions.run(currentAction.ID, 200);
      //Remove action
      await actions.remove(currentAction, ctx);
    });
    it("should failed run action", async () => {
      await Actions.run(Utils.newID(), 404);
    });

    it("should rethrow any APIResponse Errors that a thrown", async () => {
      const action: IActionRecord = {
        ID: Utils.newID(),
        createdDateTime,
        name: "Mock Action with throw APIResponse",
        description: "Mock API call that throws APIResponse",
        isDeleted: false,
        isUserDefined: false,
        type: FormFieldItemType.ACTION,
        canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
        status: Status.Active,
        uiType: FieldUIType.button,
        orgID: "test-org",
        creatorID: "test-creator",
        property: "",
        definition: {
          type: "http",
          method: "POST",
          service: "expenses",
          path: "/v3.0/mockaction",
          body: {
            amount: 333,
            isOOP: true,
          },
        },
        definitionParams: [],
      };
      const response = await Actions.create(action, 200);
      const currentAction = await Actions.getByID(response?.ID, 200);
      expect(currentAction).to.exist;
      const resp = await Actions.run(currentAction.ID, 400);
      expect(resp, "Got an APIResponse").to.exist;
      expect(resp.errorMessage, "matches what we threw").to.contains("Invalid request");
      //Remove action
      await actions.remove(currentAction, ctx);
    });
  });
  describe("CRUD operations", () => {
    it("Should be create action", async () => {
      const action = await Actions.create(actionNotBooking.action, 200);
      expect(action?.ID).to.not.empty;
      const currentAction = await Actions.getByID(action.ID, 200);
      //Remove action
      await actions.remove(currentAction, ctx);
    });

    it("Should be not create action with not existing uiType", async () => {
      const action = cloneDeep(actionNotBooking.action);
      set(action, "uiType", "test");
      await Actions.create(action, 400);
    });

    it("Should be not read action with not existing ID", async () => {
      await Actions.getByID("not-exist-id", 404);
    });

    it("Should be update action", async () => {
      let action = await Actions.create(actionNotBooking.action, 200);
      expect(action?.ID).to.not.empty;
      const updates = {
        name: "test",
      };
      await Actions.update(updates, action.ID, 204);
      action = await Actions.getByID(action.ID, 200);
      expect(action.name).to.equal("test");
      //Remove action
      await actions.remove(action, ctx);
    });
  });
});
