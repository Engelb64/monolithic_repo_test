import * as _ from "lodash";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Forms as FormsService, type StandardField } from "@core/center-sdk";
import type { IPaginatedResponseMeta } from "@core/common";
import { Mocks } from "@core/test-utils";

import { Forms, type UpdateFieldsResponse } from "../forms";
import { mockOrgFieldMock, mockStandardField, updatedRules } from "./mocks";

describe("Syncing standard fields", function () {
  beforeEach(function () {
    vi.restoreAllMocks(); // remove any existing spies or stubs
  });

  const ctx = Mocks.getMockContext({
    service: "utils-tests",
    useLogger: false,
    params: {
      IsUnitTest: true,
    },
  });
  const mockStandardFields: StandardField[] = [mockStandardField];

  it("should create field if standard field does not exist in org", async function () {
    vi.spyOn(FormsService, "getExpenseFields").mockResolvedValue([]);
    const createFieldSpy = vi.spyOn(Forms, "createField");

    await Forms.syncStandardFields({
      ctx,
      standardFields: mockStandardFields,
      orgID: ctx.user.orgID,
      dryRun: true,
    });
    expect(createFieldSpy).toHaveBeenCalledOnce();
    expect(createFieldSpy).toHaveBeenCalledWith({
      ctx,
      standardField: mockStandardField,
      orgID: ctx.user.orgID,
      dryRun: true,
    });
  });

  it("should not create field if standard field does exist in org", async function () {
    vi.spyOn(FormsService, "getExpenseFields").mockResolvedValue([mockOrgFieldMock]);
    const createFieldSpy = vi.spyOn(Forms, "createField");
    vi.spyOn(FormsService, "getListItemsByFieldID").mockResolvedValue({
      items: [],
      pagination: {} as IPaginatedResponseMeta,
    });
    await Forms.syncStandardFields({
      ctx,
      standardFields: mockStandardFields,
      orgID: ctx.user.orgID,
      dryRun: true,
    });
    expect(createFieldSpy).toBeCalledTimes(0);
  });

  it("should update differing field properties in standard fields", async function () {
    const updatedField = structuredClone(mockOrgFieldMock);
    updatedField.rules = updatedRules;
    updatedField.name = "Updated Field";
    const updateFieldSpy = vi.spyOn(Forms, "updateField");
    const response = await Forms.checkDifferencesAndUpdateField({
      ctx,
      standardField: updatedField,
      existingOrgField: mockOrgFieldMock,
      orgID: ctx.user.orgID,
      dryRun: false,
    });
    expect(updateFieldSpy).toBeCalled();
    expect(response.updates.name).to.equal(updatedField.name);
    expect(response.updates.rules).to.equal(updatedField.rules);
  });

  it("should not update if the fields in existing and standard org are the same", async function () {
    const updateFieldSpy = vi.spyOn(Forms, "updateField");
    const updatedField = structuredClone(mockOrgFieldMock);
    const response: UpdateFieldsResponse = await Forms.checkDifferencesAndUpdateField({
      ctx,
      standardField: updatedField,
      existingOrgField: mockOrgFieldMock,
      orgID: ctx.user.orgID,
      dryRun: true,
    });
    expect(response.updates).to.be.empty;
    expect(updateFieldSpy).toBeCalledTimes(0);
  });

  it("should update existing values and create new values", async () => {
    const orgFieldValues = [
      {
        ID: "124",
        name: "miles",
        ruleIDs: [],
        isDeleted: true,
      },
    ];

    const updatedFieldValues = [
      {
        name: "miles",
        ruleIDs: [],
        isDeleted: false,
      },
      {
        name: "km",
        ruleIDs: [],
        isDeleted: false,
      },
    ];
    vi.spyOn(FormsService, "updateListItem").mockResolvedValue(undefined);
    vi.spyOn(FormsService, "createListItems").mockResolvedValue(undefined);

    const result = await Forms.filterFieldsAndUpdateValues({
      ctx,
      fieldID: "1234",
      originalValues: orgFieldValues,
      updatedValues: updatedFieldValues,
      orgID: "0000",
    });

    const resultWithoutID = result.map((obj) => _.omit(obj, "ID"));
    expect(resultWithoutID).to.deep.equal(updatedFieldValues);
  });

  it("should delete removed values", async () => {
    const orgFieldValues = [
      {
        ID: "123",
        name: "mi",
        ruleIDs: [],
        isDeleted: false,
      },
      {
        ID: "124",
        name: "km",
        ruleIDs: [],
        isDeleted: false,
      },
    ];

    const updatedFieldValues = [
      {
        name: "km",
        ruleIDs: [],
        isDeleted: false,
      },
    ];
    vi.spyOn(FormsService, "deleteListItem").mockResolvedValue(undefined);
    const result = await Forms.filterFieldsAndUpdateValues({
      ctx,
      fieldID: "1234",
      originalValues: orgFieldValues,
      updatedValues: updatedFieldValues,
      orgID: "0000",
    });

    const resultWithoutID = result.map((obj) => _.omit(obj, "ID"));
    expect(resultWithoutID).to.deep.equal(updatedFieldValues);
  });

  it("should not update if existing values and new values are the same", async () => {
    const orgFieldValues = [
      { name: "km", ID: "250f9c65-4bf9-49cc-8a86-aa6d206851cb", ruleIDs: [], isDeleted: false },
      { name: "miles", ID: "f70fe94a-6396-4bf0-a7a2-1268329da5dd", ruleIDs: [], isDeleted: false },
    ];

    const updatedFieldValues = [{ name: "miles" }, { name: "km" }];
    const updateFieldSpy = vi.spyOn(FormsService, "updateListItem");
    expect(updateFieldSpy).toBeCalledTimes(0);
    const result = await Forms.filterFieldsAndUpdateValues({
      ctx,
      fieldID: "1234",
      originalValues: orgFieldValues,
      updatedValues: updatedFieldValues,
      orgID: "0000",
    });

    expect(result).to.deep.equal(orgFieldValues);
  });
});
