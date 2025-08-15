import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { Time } from "@core/common";
import { testLog } from "@core/test-utils";

import type { IForm } from "../Forms";
import type { IField, IFormField, IFormSection } from "../Types";
import { notConfigurableFields } from "../utils";
import { checkDefaultFormFieldValues, ctx, Fields, Forms, setup } from "./setup-unit-tests";
import { TestUtils } from "./utils";

describe("Forms tests", { sequential: true }, function () {
  beforeAll(setup);

  describe("GET /v3.0", { sequential: true }, () => {
    it("should get a list of forms", async () => {
      const response = await Forms.getForms(200);
      expect(response.body.length).to.be.at.least(3);
    });

    it("should get a paginated list of forms", async () => {
      const response = await Forms.getForms(200, "false", "false", "true");
      expect(response.body.pagination).to.exist;
      expect(response.body.items.length).to.be.at.least(3);
    });

    it("should get a list of forms with managed fields", async () => {
      const responseWithCenterManagedFields = await Forms.getForms(200, "false", "true");

      const generalExpenseForm = responseWithCenterManagedFields.body.find(
        (form) => form.name === "General Expense Form",
      );
      testLog(`GE with managed fields length: ${generalExpenseForm.fields.length}`);
      const response = await Forms.getForms(200);
      const generalExpenseFormNoManagedFields = response.body.find(
        (form) => form.name === "General Expense Form",
      );

      expect(generalExpenseForm.fields.length).to.be.greaterThanOrEqual(
        generalExpenseFormNoManagedFields.fields.length,
      );
    });
  });

  describe("GET /v3.0/exportforms", { sequential: true }, () => {
    it("should get a list of export forms", async () => {
      const response = await Forms.getExportForms(200);
      expect(response.body.length).to.equal(1);
    });

    it("should get a list of export forms with fields data embedded", async () => {
      const response = await Forms.getExportForms(200, "true");
      expect(response.body.length).to.equal(1);
      expect(response.body[0].fields[0].property).to.exist;
      expect(response.body[0].fields[0].description).to.equal("My Little Field");
    });
  });

  describe("GET /v3.0/{formID}", { sequential: true }, () => {
    it("should get a form by id", async () => {
      const allFormsResponse = await Forms.getForms(200);
      const response = await Forms.getByID(allFormsResponse.body[0].ID, 200);
      expect(response.body).to.exist;
    });

    // Enable this when there will be some center managed fields in forms
    it.skip("should get a form by id with managed fields", async () => {
      const allFormsResponse = await Forms.getForms(200);
      const response = await Forms.getByID(allFormsResponse.body[0].ID, 200);
      expect(response.body).to.exist;

      const responseWithCenterManagedFields = await Forms.getByID(
        allFormsResponse.body[0].ID,
        200,
        false,
        "true",
      );
      expect(responseWithCenterManagedFields.body.fields.length > response.body.fields.length).to.be
        .true;
    });

    it("should get an export form by id", async () => {
      const allFormsResponse = await Forms.getExportForms(200);
      const response = await Forms.getByID(allFormsResponse.body[0].ID, 200);
      expect(response.body).to.exist;
    });

    it("should get Not Found error for field ID", async () => {
      const allFieldsResponse = await Fields.getAll(200);
      const { body } = await Forms.getByID(allFieldsResponse.body[0].ID, 404);
      expect(body.errorMessage).to.include("Not found.");
    });
  });

  describe("PUT /v3.0/{formID}", { sequential: true }, function () {
    it("should create draft form when update called without createddatetime", async function () {
      const formsResponse = await Forms.getForms(200);
      expect(formsResponse.body.length).to.not.equal(0);

      const [testForm] = formsResponse.body;
      const updateBody: Partial<IForm> = {
        name: `${testForm.name} (updated)`,
      };

      await Forms.update(testForm.ID, null, updateBody, 200);

      const { body: activeForm } = await Forms.getByID(testForm.ID, 200);
      expect(activeForm.name).to.equal(testForm.name);
      expect(activeForm.ID).to.equal(testForm.ID);
      expect(activeForm.creatorID).to.equal(testForm.creatorID);
      expect(activeForm.createdDateTime).to.equal(testForm.createdDateTime);

      const { body: updatedForm } = await Forms.getByID(testForm.ID, 200, true);
      expect(updatedForm.name).to.equal(updateBody.name);
      expect(updatedForm.ID).to.equal(testForm.ID);
      expect(updatedForm.creatorID).to.equal(ctx.user.ID);
      expect(updatedForm.createdDateTime).to.not.equal(testForm.createdDateTime);

      // Delete a draft form
      await Forms.deleteDraftForm(updatedForm.ID, updatedForm.createdDateTime, 204);
    });

    it("should create draft form when update called with createddatetime of active form", async function () {
      const formsResponse = await Forms.getForms(200);
      expect(formsResponse.body.length).to.not.equal(0);

      const [testForm] = formsResponse.body;
      const updateBody: Partial<IForm> = {
        name: `${testForm.name} (updated)`,
      };

      await Forms.update(testForm.ID, testForm.createdDateTime, updateBody, 200);

      const { body: activeForm } = await Forms.getByID(testForm.ID, 200);
      expect(activeForm.name).to.equal(testForm.name);
      expect(activeForm.ID).to.equal(testForm.ID);
      expect(activeForm.creatorID).to.equal(testForm.creatorID);
      expect(activeForm.createdDateTime).to.equal(testForm.createdDateTime);

      const { body: updatedForm } = await Forms.getByID(testForm.ID, 200, true);
      expect(updatedForm.name).to.equal(updateBody.name);
      expect(updatedForm.ID).to.equal(testForm.ID);
      expect(updatedForm.creatorID).to.equal(ctx.user.ID);
      expect(updatedForm.createdDateTime).to.not.equal(testForm.createdDateTime);

      // Delete a draft form
      await Forms.deleteDraftForm(updatedForm.ID, updatedForm.createdDateTime, 204);
    });

    it("should update same draft form when update called with createddatetime of draft form", async function () {
      const formsResponse = await Forms.getForms(200);
      expect(formsResponse.body.length).to.not.equal(0);

      const [testForm] = formsResponse.body;
      const updateBody: Partial<IForm> = {
        name: `${testForm.name} (updated)`,
      };

      await Forms.update(testForm.ID, null, updateBody, 200);

      const { body: updatedForm } = await Forms.getByID(testForm.ID, 200, true);
      expect(updatedForm.name).to.equal(updateBody.name);
      expect(updatedForm.ID).to.equal(testForm.ID);
      expect(updatedForm.creatorID).to.equal(ctx.user.ID);
      expect(updatedForm.createdDateTime).to.not.equal(testForm.createdDateTime);

      const updateBody2: Partial<IForm> = {
        name: `${testForm.name} (updated 2)`,
      };

      await Forms.update(testForm.ID, updatedForm.createdDateTime, updateBody2, 200);

      const { body: updatedForm2 } = await Forms.getByID(testForm.ID, 200, true);
      expect(updatedForm2.name).to.equal(updateBody2.name);
      expect(updatedForm2.ID).to.equal(testForm.ID);
      expect(updatedForm2.creatorID).to.equal(ctx.user.ID);
      expect(updatedForm2.createdDateTime).to.equal(updatedForm.createdDateTime);

      // Delete a draft form
      await Forms.deleteDraftForm(updatedForm.ID, updatedForm.createdDateTime, 204);

      await Forms.getByID(testForm.ID, 404, true);
    });

    it("should fail without creating/deleting drafts when update called with incorrect createddatetime", async function () {
      const formsResponse = await Forms.getForms(200);
      expect(formsResponse.body.length).to.not.equal(0);

      const [testForm] = formsResponse.body;
      const updateBody: Partial<IForm> = {
        name: `${testForm.name} (updated)`,
      };

      await Forms.update(testForm.ID, null, updateBody, 200);

      const { body: updatedForm } = await Forms.getByID(testForm.ID, 200, true);
      expect(updatedForm.name).to.equal(updateBody.name);
      expect(updatedForm.ID).to.equal(testForm.ID);
      expect(updatedForm.creatorID).to.equal(ctx.user.ID);
      expect(updatedForm.createdDateTime).to.not.equal(testForm.createdDateTime);

      const updateBody2: Partial<IForm> = {
        name: `${testForm.name} (updated 2)`,
      };

      await Forms.update(testForm.ID, Time.now(), updateBody2, 400);

      const { body: activeForm } = await Forms.getByID(testForm.ID, 200);
      expect(activeForm.name).to.equal(testForm.name);
      expect(activeForm.ID).to.equal(testForm.ID);
      expect(activeForm.creatorID).to.equal(testForm.creatorID);
      expect(activeForm.createdDateTime).to.equal(testForm.createdDateTime);

      await Forms.deleteDraftForm(updatedForm.ID, updatedForm.createdDateTime, 204);

      await Forms.getByID(testForm.ID, 404, true);
    });

    it("should keep only last draft form", async function () {
      const formsResponse = await Forms.getForms(200);
      expect(formsResponse.body.length).to.not.equal(0);

      const [testForm] = formsResponse.body;
      const updateBody: Partial<IForm> = {
        name: `${testForm.name} (updated)`,
      };

      await Forms.update(testForm.ID, null, updateBody, 200);

      const { body: updatedForm } = await Forms.getByID(testForm.ID, 200, true);
      expect(updatedForm.name).to.equal(updateBody.name);
      expect(updatedForm.ID).to.equal(testForm.ID);
      expect(updatedForm.creatorID).to.equal(ctx.user.ID);
      expect(updatedForm.createdDateTime).to.not.equal(testForm.createdDateTime);

      const updateBody2: Partial<IForm> = {
        name: `${testForm.name} (updated 2)`,
      };

      await Forms.update(testForm.ID, null, updateBody2, 200);

      const { body: updatedForm2 } = await Forms.getByID(testForm.ID, 200, true);
      expect(updatedForm2.name).to.equal(updateBody2.name);
      expect(updatedForm2.ID).to.equal(testForm.ID);
      expect(updatedForm2.creatorID).to.equal(ctx.user.ID);
      expect(updatedForm2.createdDateTime).to.not.equal(updatedForm.createdDateTime);
      expect(updatedForm2.createdDateTime).to.not.equal(testForm.createdDateTime);

      // Delete a draft form
      await Forms.deleteDraftForm(testForm.ID, updatedForm2.createdDateTime, 204);

      await Forms.getByID(testForm.ID, 404, true);
    });

    it("should fail when called for older draft form", async function () {
      const formsResponse = await Forms.getForms(200);
      expect(formsResponse.body.length).to.not.equal(0);

      const [testForm] = formsResponse.body;
      const updateBody: Partial<IForm> = {
        name: `${testForm.name} (updated)`,
      };

      await Forms.update(testForm.ID, null, updateBody, 200);

      const { body: updatedForm } = await Forms.getByID(testForm.ID, 200, true);
      expect(updatedForm.name).to.equal(updateBody.name);
      expect(updatedForm.ID).to.equal(testForm.ID);
      expect(updatedForm.creatorID).to.equal(ctx.user.ID);
      expect(updatedForm.createdDateTime).to.not.equal(testForm.createdDateTime);

      const updateBody2: Partial<IForm> = {
        name: `${testForm.name} (updated 2)`,
      };

      await Forms.update(testForm.ID, null, updateBody2, 200);

      const { body: updatedForm2 } = await Forms.getByID(testForm.ID, 200, true);
      expect(updatedForm2.name).to.equal(updateBody2.name);
      expect(updatedForm2.ID).to.equal(testForm.ID);
      expect(updatedForm2.creatorID).to.equal(ctx.user.ID);
      expect(updatedForm2.createdDateTime).to.not.equal(updatedForm.createdDateTime);
      expect(updatedForm2.createdDateTime).to.not.equal(testForm.createdDateTime);

      const updateBody3: Partial<IForm> = {
        name: `${testForm.name} (updated 3)`,
      };

      await Forms.update(testForm.ID, updatedForm.createdDateTime, updateBody3, 400);

      const { body: updatedForm3 } = await Forms.getByID(testForm.ID, 200, true);
      expect(updatedForm3.name).to.equal(updateBody2.name);
      expect(updatedForm3.ID).to.equal(testForm.ID);
      expect(updatedForm3.creatorID).to.equal(ctx.user.ID);
      expect(updatedForm3.createdDateTime).to.not.equal(updatedForm.createdDateTime);
      expect(updatedForm3.createdDateTime).to.equal(updatedForm2.createdDateTime);

      // Delete a draft form
      await Forms.deleteDraftForm(testForm.ID, updatedForm2.createdDateTime, 204);

      await Forms.getByID(testForm.ID, 404, true);
    });

    it("should update draft form with only allowed form properties and ignore non configurable", async function () {
      const formsResponse = await Forms.getForms(200);
      expect(formsResponse.body.length).to.not.equal(0);

      const [testForm] = formsResponse.body;
      const updateBody: Partial<IForm> = {
        ID: testForm.ID,
        name: `${testForm.name} (updated)`,
        description: `${testForm.name} (updated)`,
        creatorID: "another creator",
        createdDateTime: Time.now(),
        isUserDefined: true,
      };

      await Forms.update(testForm.ID, null, updateBody, 200);

      const { body: activeForm } = await Forms.getByID(testForm.ID, 200);
      // These properties should be updated
      expect(activeForm.name).to.equal(testForm.name);
      expect(activeForm.description).to.equal(testForm.description);
      // These properties shouldn't be changed
      expect(activeForm.creatorID).to.equal(testForm.creatorID);
      expect(activeForm.createdDateTime).to.equal(testForm.createdDateTime);
      expect(activeForm.isUserDefined).to.equal(testForm.isUserDefined);
      expect(activeForm.fields).to.be.an("array");

      expect(activeForm.fields.length).to.equal(testForm.fields.length);
      expect(activeForm.ID).to.equal(testForm.ID);

      const { body: updatedForm } = await Forms.getByID(testForm.ID, 200, true);
      // These properties should be updated
      expect(updatedForm.name).to.equal(updateBody.name);
      expect(updatedForm.description).to.equal(updateBody.description);
      // These properties should be auto generated
      expect(updatedForm.creatorID).to.equal(ctx.user.ID);
      expect(updatedForm.createdDateTime).to.not.equal(testForm.createdDateTime);
      expect(updatedForm.createdDateTime).to.not.equal(updateBody.createdDateTime);
      // These properties shouldn't be changed
      expect(updatedForm.isUserDefined).to.equal(testForm.isUserDefined);
      expect(updatedForm.fields).to.be.an("array");

      expect(updatedForm.fields.length).to.equal(testForm.fields.length);
      expect(updatedForm.ID).to.equal(testForm.ID);

      // Delete a draft form
      await Forms.deleteDraftForm(updatedForm.ID, updatedForm.createdDateTime, 204);
    });
  });

  describe("POST /v3.0/{formID}/fields", { sequential: true }, () => {
    it("should allow to add fields to the form", async function () {
      testLog("should allow to add fields to the form ");

      const formsResponse = await Forms.getForms(200);
      expect(formsResponse.body.length).to.not.equal(0);

      // get existing org fields
      const { body: orgFields } = await Fields.getAll(200);
      expect(orgFields.length).to.not.equal(0);
      const [testForm] = formsResponse.body;
      // Add first field
      const { lockedFields, fields: formFields, ID: formID, createdDateTime } = testForm;

      const existingFormFields = new Set(formFields.map(({ ID }) => ID));

      const testOrgField: IField = orgFields.find(
        ({ ID }) => !lockedFields.includes(ID) && !existingFormFields.has(ID),
      );

      const newFormField: Partial<IFormField> = {
        referenceID: testOrgField.ID,
      };

      const { body: updatedDraftForm } = await Forms.addFormField(
        formID,
        createdDateTime,
        newFormField,
        200,
      );
      const { body: activeForm } = await Forms.getByID(formID, 200);

      expect(updatedDraftForm.fields.length).to.equal(formFields.length + 1);

      expect(activeForm.fields.length).to.equal(formFields.length);

      const updatedField: IFormField = updatedDraftForm.fields.at(-1);
      expect(updatedField.referenceID).to.equal(newFormField.referenceID);
      checkDefaultFormFieldValues(updatedField);

      // Add second field

      const secondField: IField = orgFields.find(
        ({ ID }) =>
          !lockedFields.includes(ID) && ID !== testOrgField.ID && !existingFormFields.has(ID),
      );
      const secondFormField: Partial<IFormField> = {
        referenceID: secondField.ID,
      };
      const { body: updatedDraftForm2 } = await Forms.addFormField(
        formID,
        updatedDraftForm.createdDateTime,
        secondFormField,
        200,
      );

      expect(updatedDraftForm2.fields.length).to.equal(formFields.length + 2);

      const updatedField2: IFormField = updatedDraftForm2.fields.at(-1);
      expect(updatedField2.referenceID).to.equal(secondFormField.referenceID);
      checkDefaultFormFieldValues(updatedField2);

      // Delete a draft form
      await Forms.deleteDraftForm(updatedDraftForm2.ID, updatedDraftForm2.createdDateTime, 204);
    });
  });

  describe("POST /v3.0/{formID}/fieldsBulk", { sequential: true }, () => {
    it("should allow to add multiple fields to the form", async function () {
      testLog("should allow to add multiple fields to the form ");

      const formsResponse = await Forms.getForms(200);
      expect(formsResponse.body.length).to.not.equal(0);

      // get existing org fields
      const { body: orgFields } = await Fields.getAll(200);
      expect(orgFields.length).to.not.equal(0);
      const [testForm] = formsResponse.body;
      // Get first field
      const { lockedFields, fields: formFields, ID: formID, createdDateTime } = testForm;

      const existingFormFields = new Set(formFields.map(({ ID }) => ID));

      const firstField: IField = orgFields.find(
        ({ ID }) => !lockedFields.includes(ID) && !existingFormFields.has(ID),
      );

      // Get second field

      const secondField: IField = orgFields.find(
        ({ ID }) =>
          !lockedFields.includes(ID) && ID !== firstField.ID && !existingFormFields.has(ID),
      );

      // Add both fields to the form
      const requestBody = {
        newFields: [
          {
            referenceID: firstField.ID,
          },
          {
            referenceID: secondField.ID,
          },
        ],
      };
      const { body: updatedDraftForm } = await Forms.addFormFields(
        formID,
        createdDateTime,
        requestBody,
        200,
      );
      const updatedFields: IFormField[] = updatedDraftForm.fields.slice(-2);

      // @ts-expect-error TS2532
      expect(firstField.ID).to.equal(updatedFields[0].referenceID);

      // @ts-expect-error TS2532
      expect(secondField.ID).to.equal(updatedFields[1].referenceID);

      checkDefaultFormFieldValues(updatedFields[0]);
      checkDefaultFormFieldValues(updatedFields[1]);

      // Delete a draft form
      await Forms.deleteDraftForm(updatedDraftForm.ID, updatedDraftForm.createdDateTime, 204);
    });
  });

  describe("POST /v3.0/{formID}/fields/{fieldID}/rules", { sequential: true }, () => {
    let orgFields: IField[];
    let testForm: IForm;
    let testFormField: IFormField | IFormSection;

    beforeEach(async () => {
      const { body: forms } = await Forms.getForms(200);
      expect(forms.length).to.not.equal(0);

      // get existing org fields
      const { body: orgFieldsBody } = await Fields.getAll(200);
      orgFields = orgFieldsBody;
      expect(orgFields.length).to.not.equal(0);

      const [origTestForm] = forms;
      // Find some unlocked field, that there is not in the form fields
      const { lockedFields, fields: formFields, ID: formID, createdDateTime } = origTestForm;

      // @ts-expect-error TS2322
      const testOrgField: IField = orgFields.find(
        (field) =>
          !formFields.some((formField) => formField.ID === field.ID) &&
          !lockedFields.includes(field.ID),
      );
      const newFormField: Partial<IFormField> = {
        referenceID: testOrgField.ID,
      };

      // add test field to the form
      const { body: updatedFormBody } = await Forms.addFormField(
        formID,
        createdDateTime,
        newFormField,
        200,
      );

      // @ts-expect-error TS2532
      const newFormFieldID = (updatedFormBody.fields as IFormField[]).at(-1).ID;
      testForm = updatedFormBody;

      // @ts-expect-error TS18048
      expect(testForm.fields.length).to.equal(formFields.length + 1);

      // take just created form field

      // @ts-expect-error TS2322
      testFormField = testForm.fields.find((field) => field.ID === newFormFieldID);
    });

    it("should allow to add field rule to the form field", async function () {
      testLog("should allow to add field rule to the form field");
      expect(testFormField.rules).to.be.a("undefined");

      // and get another one field from the form for references in rule

      // @ts-expect-error TS18048
      const testFormField2 = testForm.fields.find((field) => !("isInline" in field));

      // @ts-expect-error TS2322
      const testOrgField2: IField = orgFields.find(
        // @ts-expect-error TS18048
        (formField) => formField.ID === testFormField2.ID,
      );

      const newRule = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: testOrgField2.property,
            value: true,
          },
        ],
        actions: [
          {
            operator: "set",
            property: "isRequired",
            value: true,
          },
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
        ],
      };

      // @ts-expect-error TS18048
      const testFormField3 = testForm.fields.find((field) => !("isInline" in field));

      // @ts-expect-error TS2322
      const testOrgField3: IField = orgFields.find(
        // @ts-expect-error TS18048
        (formField) => formField.ID === testFormField3.ID,
      );

      const newRule2 = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: testOrgField3.property,
            value: "some value",
          },
        ],
        actions: [
          {
            operator: "set",
            property: "isRequired",
            value: true,
          },
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
        ],
      };

      const { body: updatedDraftForm } = await Forms.addFormFieldRule(
        testForm.ID,
        testFormField.ID,
        testForm.createdDateTime,
        newRule,
        200,
      );
      const { body: updatedDraftForm2 } = await Forms.addFormFieldRule(
        testForm.ID,
        testFormField.ID,
        updatedDraftForm.createdDateTime,
        newRule2,
        200,
      );
      const updatedTestField = updatedDraftForm2.fields.find(
        (field) => field.ID === testFormField.ID,
      );
      expect(updatedTestField.rules.length).to.equal(2);

      updatedTestField.rules.forEach((createdRule) => expect(createdRule.ID).to.exist);

      expect(updatedTestField.rules).to.have.deep.members([
        {
          ...newRule,
          ID: updatedTestField.rules[0].ID,
        },
        {
          ...newRule2,
          ID: updatedTestField.rules[1].ID,
        },
      ]);

      // Delete a draft form
      await Forms.deleteDraftForm(updatedDraftForm2.ID, updatedDraftForm2.createdDateTime, 204);
    });

    describe(
      "shouldn't allow to add field rule with invalid conditions",
      { sequential: true },
      () => {
        it("empty conditions", async function () {
          expect(testFormField.rules).to.be.a("undefined");

          const newRule = {
            if: "all",
            actions: [
              {
                operator: "set",
                property: "isRequired",
                value: true,
              },
              {
                operator: "set",
                property: "isVisible",
                value: true,
              },
            ],
          };

          const { body } = await Forms.addFormFieldRule(
            testForm.ID,
            testFormField.ID,
            testForm.createdDateTime,
            newRule,
            400,
          );
          expect(body.errorMessage).to.include('requires property "conditions"');
        });

        it("invalid condition property", async function () {
          expect(testFormField.rules).to.be.a("undefined");

          const newRule = {
            if: "all",
            conditions: [
              {
                operator: "eq",
                property: "non-existing property",
                value: "some value",
              },
            ],
            actions: [
              {
                operator: "set",
                property: "isRequired",
                value: true,
              },
              {
                operator: "set",
                property: "isVisible",
                value: true,
              },
            ],
          };

          const { body } = await Forms.addFormFieldRule(
            testForm.ID,
            testFormField.ID,
            testForm.createdDateTime,
            newRule,
            400,
          );
          expect(body.errorMessage).to.include(
            "Invalid rule body: Rule condition have invalid property",
          );
        });

        it("invalid condition operator", async function () {
          expect(testFormField.rules).to.be.a("undefined");

          // and get another one field from the form for references in rule

          // @ts-expect-error TS18048
          const testFormField2 = testForm.fields.find((field) => !("isInline" in field));

          // @ts-expect-error TS2322
          const testOrgField2: IField = orgFields.find(
            // @ts-expect-error TS18048
            (formField) => formField.ID === testFormField2.ID,
          );

          const newRule = {
            if: "all",
            conditions: [
              {
                operator: "incorrect operator",
                property: testOrgField2.property,
                value: "some value",
              },
            ],
            actions: [
              {
                operator: "set",
                property: "isRequired",
                value: true,
              },
              {
                operator: "set",
                property: "isVisible",
                value: true,
              },
            ],
          };

          const { body } = await Forms.addFormFieldRule(
            testForm.ID,
            testFormField.ID,
            testForm.createdDateTime,
            newRule,
            400,
          );
          expect(body.errorMessage).to.include(
            "Rule condition have invalid operator: incorrect operator",
          );
        });
      },
    );

    it("shouldn't allow to add field rule with invalid 'if' operator", async function () {
      expect(testFormField.rules).to.be.a("undefined");

      // and get another one field from the form for references in rule

      // @ts-expect-error TS18048
      const testFormField2 = testForm.fields.find((field) => !("isInline" in field));

      // @ts-expect-error TS2322
      const testOrgField2: IField = orgFields.find(
        // @ts-expect-error TS18048
        (formField) => formField.ID === testFormField2.ID,
      );

      const newRule = {
        if: "invalid logical operator",
        conditions: [
          {
            operator: "eq",
            property: testOrgField2.property,
            value: "some value",
          },
        ],
        actions: [
          {
            operator: "set",
            property: "isRequired",
            value: true,
          },
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
        ],
      };

      const { body } = await Forms.addFormFieldRule(
        testForm.ID,
        testFormField.ID,
        testForm.createdDateTime,
        newRule,
        400,
      );
      expect(body.errorMessage).to.include(
        "Rule have invalid 'if' operator: invalid logical operator",
      );
    });

    describe("shouldn't allow to add field rule with invalid actions", { sequential: true }, () => {
      it("empty actions", async function () {
        expect(testFormField.rules).to.be.a("undefined");

        // and get another one field from the form for references in rule

        // @ts-expect-error TS18048
        const testFormField2 = testForm.fields.find((field) => !("isInline" in field));

        // @ts-expect-error TS2322
        const testOrgField2: IField = orgFields.find(
          // @ts-expect-error TS18048
          (formField) => formField.ID === testFormField2.ID,
        );

        const newRule = {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: testOrgField2.property,
              value: "some value",
            },
          ],
        };

        const { body } = await Forms.addFormFieldRule(
          testForm.ID,
          testFormField.ID,
          testForm.createdDateTime,
          newRule,
          400,
        );
        expect(body.errorMessage).to.include('requires property "actions"');
      });

      it("invalid action property", async function () {
        expect(testFormField.rules).to.be.a("undefined");

        // and get another one field from the form for references in rule

        // @ts-expect-error TS18048
        const testFormField2 = testForm.fields.find((field) => !("isInline" in field));

        // @ts-expect-error TS2322
        const testOrgField2: IField = orgFields.find(
          // @ts-expect-error TS18048
          (formField) => formField.ID === testFormField2.ID,
        );

        const newRule = {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: testOrgField2.property,
              value: "some value",
            },
          ],
          actions: [
            {
              operator: "set",
              property: "non-existing-field-property",
              value: true,
            },
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
        };

        const { body } = await Forms.addFormFieldRule(
          testForm.ID,
          testFormField.ID,
          testForm.createdDateTime,
          newRule,
          400,
        );
        expect(body.errorMessage).to.include(
          "Invalid rule body: Rule action have invalid property",
        );
      });
    });

    it("shouldn't change own properties of the field when adding field rule", async function () {
      testLog("shouldn't change own properties of the field when adding field rule");

      expect(testFormField.rules).to.be.a("undefined");

      // and get another one field from the form for references in rule

      // @ts-expect-error TS18048
      const testFormField2 = testForm.fields.find((field) => !("isInline" in field));

      // @ts-expect-error TS2322
      const testOrgField2: IField = orgFields.find(
        // @ts-expect-error TS18048
        (formField) => formField.ID === testFormField2.ID,
      );

      const newRule = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: testOrgField2.property,
            value: true,
          },
        ],
        actions: [
          {
            operator: "set",
            property: "isRequired",
            value: true,
          },
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
        ],
      };

      // @ts-expect-error TS18048
      const testFormField3 = testForm.fields.find((field) => !("isInline" in field));

      // @ts-expect-error TS2322
      const testOrgField3: IField = orgFields.find(
        // @ts-expect-error TS18048
        (formField) => formField.ID === testFormField3.ID,
      );

      const newRule2 = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: testOrgField3.property,
            value: "some value",
          },
        ],
        actions: [
          {
            operator: "set",
            property: "isRequired",
            value: true,
          },
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
        ],
      };

      const { body: updatedDraftForm } = await Forms.addFormFieldRule(
        testForm.ID,
        testFormField.ID,
        testForm.createdDateTime,
        newRule,
        200,
      );
      const { body: updatedDraftForm2 } = await Forms.addFormFieldRule(
        testForm.ID,
        testFormField.ID,
        updatedDraftForm.createdDateTime,
        newRule2,
        200,
      );
      const updatedTestField = updatedDraftForm2.fields.find(
        (field) => field.ID === testFormField.ID,
      );
      expect(updatedTestField.rules.length).to.equal(2);

      // updated form field shouldn't have embedded properties
      expect(updatedTestField.property).to.not.exist;
      expect(updatedTestField.name).to.not.exist;
      expect(updatedTestField.description).to.not.exist;
      expect(updatedTestField.isUserDefined).to.not.exist;
      expect(updatedTestField.uiType).to.not.exist;
      expect(updatedTestField.valueType).to.not.exist;
      expect(updatedTestField.defaultValue).to.not.exist;
      expect(updatedTestField.values).to.not.exist;

      // Delete a draft form
      await Forms.deleteDraftForm(updatedDraftForm2.ID, updatedDraftForm2.createdDateTime, 204);
    });
  });

  describe("PUT /v3.0/{formID}/fields/{fieldID}/rules/{ruleID}", { sequential: true }, () => {
    let orgFields: IField[];
    let testForm: IForm;
    let testFormField: IFormField | IFormSection;

    beforeEach(async () => {
      const { body: forms } = await Forms.getForms(200);
      expect(forms.length).to.not.equal(0);

      // get existing org fields
      const { body: orgFieldsBody } = await Fields.getAll(200);
      orgFields = orgFieldsBody;
      expect(orgFields.length).to.not.equal(0);

      const [origTestForm] = forms;

      // Find some unlocked field, that there is not in the form fields
      const { lockedFields, fields: formFields, ID: formID, createdDateTime } = origTestForm;

      // @ts-expect-error TS2322
      const testOrgField: IField = orgFields.find(
        (field) =>
          !formFields.some((formField) => formField.ID === field.ID) &&
          !lockedFields.includes(field.ID),
      );
      const newFormField: Partial<IFormField> = {
        referenceID: testOrgField.ID,
      };

      // add test field to the form
      const { body: updatedFormBody } = await Forms.addFormField(
        formID,
        createdDateTime,
        newFormField,
        200,
      );

      // @ts-expect-error TS2532
      const newFormFieldID = (updatedFormBody.fields as IFormField[]).at(-1).ID;

      // and get another one field from the form for references in rule

      const testFormField2 = formFields.find((field) => !("isInline" in field));

      // @ts-expect-error TS2322
      const testOrgField2: IField = orgFields.find(
        (formField) => formField.ID === testFormField2.ID,
      );

      // add rules to the form field
      const rules = [
        {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: testOrgField2.property,
              value: true,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: true,
            },
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
        },
        {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: testOrgField2.property,
              value: false,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: false,
            },
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
        },
        {
          if: "any",
          conditions: [
            {
              operator: "eq",
              property: testOrgField2.property,
              value: false,
            },
            {
              operator: "neq",
              property: testOrgField2.property,
              value: true,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: false,
            },
          ],
        },
      ];

      const { body: updatedFormBodyWithFirstRule } = await Forms.addFormFieldRule(
        formID,
        newFormFieldID,
        updatedFormBody.createdDateTime,
        rules[0],
        200,
      );
      const { body: updatedFormBodyWithTwoRules } = await Forms.addFormFieldRule(
        formID,
        newFormFieldID,
        updatedFormBodyWithFirstRule.createdDateTime,
        rules[1],
        200,
      );
      const { body: updatedFormBodyWithThreeRules } = await Forms.addFormFieldRule(
        formID,
        newFormFieldID,
        updatedFormBodyWithTwoRules.createdDateTime,
        rules[1],
        200,
      );

      testForm = updatedFormBodyWithThreeRules;

      expect(updatedFormBody.fields.length).to.equal(formFields.length + 1);

      // take just created form field

      // @ts-expect-error TS2322
      testFormField = testForm.fields.find((field) => field.ID === newFormFieldID);

      expect(testFormField.rules).to.be.an("array");

      // @ts-expect-error TS18048
      expect(testFormField.rules.length).to.equal(rules.length);
    });

    it("should allow to update field rule", async function () {
      testLog("should allow to update field rule");

      // and get another one field from the form for references in rule

      // @ts-expect-error TS18048
      const testFormField2 = testForm.fields.find((f) => !f.referenceID && !("isInline" in f));

      // @ts-expect-error TS2322
      const testOrgField2: IField = orgFields.find(
        // @ts-expect-error TS18048
        (formField) => formField.ID === testFormField2.ID,
      );
      // @ts-expect-error TS18048
      const [testRuleToUpdate] = testFormField.rules;

      const ruleUpdates = {
        if: "any",
        conditions: [
          {
            operator: "neq",
            property: testOrgField2.property,
            value: false,
          },
          {
            operator: "neq",
            property: testOrgField2.property,
            value: "value",
          },
        ],
        actions: [
          {
            operator: "set",
            property: "isRequired",
            value: false,
          },
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
        ],
      };

      const { body: updatedDraftForm } = await Forms.updateFormFieldRule(
        testForm.ID,
        testFormField.ID,
        testRuleToUpdate.ID,
        testForm.createdDateTime,
        ruleUpdates,
        200,
      );
      const updatedTestFormField = updatedDraftForm.fields.find(
        (field) => field.ID === testFormField.ID,
      );
      expect(updatedTestFormField.rules.length).to.equal(3);

      // should have updated rule and other rules
      expect(updatedTestFormField.rules).to.have.deep.members([
        {
          ID: testRuleToUpdate.ID,
          ...ruleUpdates,
        },

        // @ts-expect-error TS18048
        testFormField.rules[1],

        // @ts-expect-error TS18048
        testFormField.rules[2],
      ]);

      // should have the same order of rules as before updating

      // @ts-expect-error TS18048
      const expectedOrder = testFormField.rules.map(({ ID }) => ID);
      const updatedRulesOrder = updatedTestFormField.rules.map(({ ID }) => ID);
      expect(updatedRulesOrder).to.have.deep.equal(expectedOrder);

      // Delete a draft form
      await Forms.deleteDraftForm(updatedDraftForm.ID, updatedDraftForm.createdDateTime, 204);
    });

    describe("shouldn't allow to update rule with invalid conditions", { sequential: true }, () => {
      it("empty conditions", async function () {
        const [testRuleToUpdate] = testFormField.rules;

        const ruleUpdates = {
          if: "all",
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: true,
            },
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
        };

        const { body } = await Forms.updateFormFieldRule(
          testForm.ID,
          testFormField.ID,
          testRuleToUpdate.ID,
          testForm.createdDateTime,
          ruleUpdates,
          400,
        );

        expect(body.errorMessage).to.include('requires property "conditions"');
      });

      it("invalid condition property", async function () {
        const [testRuleToUpdate] = testFormField.rules;

        const ruleUpdates = {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "non-existing property",
              value: "some value",
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: true,
            },
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
        };

        const { body } = await Forms.updateFormFieldRule(
          testForm.ID,
          testFormField.ID,
          testRuleToUpdate.ID,
          testForm.createdDateTime,
          ruleUpdates,
          400,
        );

        expect(body.errorMessage).to.include(
          "Invalid rule body: Rule condition have invalid property",
        );
      });

      it("invalid condition operator", async function () {
        // and get another one field from the form for references in rule

        // @ts-expect-error TS18048
        const testFormField2 = testForm.fields.find((f) => !f.referenceID && !("isInline" in f));

        // @ts-expect-error TS2322
        const testOrgField2: IField = orgFields.find(
          // @ts-expect-error TS18048
          (formField) => formField.ID === testFormField2.ID,
        );

        const [testRuleToUpdate] = testFormField.rules;

        const ruleUpdates = {
          if: "all",
          conditions: [
            {
              operator: "incorrect operator",
              property: testOrgField2.property,
              value: "some value",
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: true,
            },
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
        };

        const { body } = await Forms.updateFormFieldRule(
          testForm.ID,
          testFormField.ID,
          testRuleToUpdate.ID,
          testForm.createdDateTime,
          ruleUpdates,
          400,
        );

        expect(body.errorMessage).to.include(
          "Rule condition have invalid operator: incorrect operator",
        );
      });
    });

    it("shouldn't allow to update field rule with invalid 'if' operator", async function () {
      // and get another one field from the form for references in rule

      // @ts-expect-error TS18048
      const testFormField2 = testForm.fields.find((f) => !f.referenceID && !("isInline" in f));

      // @ts-expect-error TS2322
      const testOrgField2: IField = orgFields.find(
        // @ts-expect-error TS18048
        (formField) => formField.ID === testFormField2.ID,
      );

      const [testRuleToUpdate] = testFormField.rules;

      const ruleUpdates = {
        if: "invalid logical operator",
        conditions: [
          {
            operator: "eq",
            property: testOrgField2.property,
            value: "some value",
          },
        ],
        actions: [
          {
            operator: "set",
            property: "isRequired",
            value: true,
          },
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
        ],
      };

      const { body } = await Forms.updateFormFieldRule(
        testForm.ID,
        testFormField.ID,
        testRuleToUpdate.ID,
        testForm.createdDateTime,
        ruleUpdates,
        400,
      );

      expect(body.errorMessage).to.include(
        "Rule have invalid 'if' operator: invalid logical operator",
      );
    });

    describe(
      "shouldn't allow to update field rule with invalid actions",
      { sequential: true },
      () => {
        it("empty actions", async function () {
          // and get another one field from the form for references in rule

          // @ts-expect-error TS18048
          const testFormField2 = testForm.fields.find((f) => !f.referenceID && !("isInline" in f));

          // @ts-expect-error TS2322
          const testOrgField2: IField = orgFields.find(
            // @ts-expect-error TS18048
            (formField) => formField.ID === testFormField2.ID,
          );

          const [testRuleToUpdate] = testFormField.rules;

          const ruleUpdates = {
            if: "all",
            conditions: [
              {
                operator: "eq",
                property: testOrgField2.property,
                value: "some value",
              },
            ],
          };

          const { body } = await Forms.updateFormFieldRule(
            testForm.ID,
            testFormField.ID,
            testRuleToUpdate.ID,
            testForm.createdDateTime,
            ruleUpdates,
            400,
          );

          expect(body.errorMessage).to.include('requires property "actions"');
        });

        it("invalid action property", async function () {
          // and get another one field from the form for references in rule

          // @ts-expect-error TS18048
          const testFormField2 = testForm.fields.find((f) => !f.referenceID && !("isInline" in f));

          // @ts-expect-error TS2322
          const testOrgField2: IField = orgFields.find(
            // @ts-expect-error TS18048
            (formField) => formField.ID === testFormField2.ID,
          );

          const [testRuleToUpdate] = testFormField.rules;

          const ruleUpdates = {
            if: "all",
            conditions: [
              {
                operator: "eq",
                property: testOrgField2.property,
                value: "some value",
              },
            ],
            actions: [
              {
                operator: "set",
                property: "non-existing-field-property",
                value: true,
              },
              {
                operator: "set",
                property: "isVisible",
                value: true,
              },
            ],
          };

          const { body } = await Forms.updateFormFieldRule(
            testForm.ID,
            testFormField.ID,
            testRuleToUpdate.ID,
            testForm.createdDateTime,
            ruleUpdates,
            400,
          );

          expect(body.errorMessage).to.include(
            "Invalid rule body: Rule action have invalid property",
          );
        });
      },
    );

    it("shouldn't allow to update non-existing field rule", async function () {
      // and get another one field from the form for references in rule

      // @ts-expect-error TS18048
      const testFormField2 = testForm.fields.find((f) => !f.referenceID && !("isInline" in f));

      // @ts-expect-error TS2322
      const testOrgField2: IField = orgFields.find(
        // @ts-expect-error TS18048
        (formField) => formField.ID === testFormField2.ID,
      );

      const testRuleIDToUpdate = "non-existing-rule-id";

      const ruleUpdates = {
        if: "invalid logical operator",
        conditions: [
          {
            operator: "eq",
            property: testOrgField2.property,
            value: "some value",
          },
        ],
        actions: [
          {
            operator: "set",
            property: "isRequired",
            value: true,
          },
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
        ],
      };

      const { body } = await Forms.updateFormFieldRule(
        testForm.ID,
        testFormField.ID,
        testRuleIDToUpdate,
        testForm.createdDateTime,
        ruleUpdates,
        404,
      );

      expect(body.errorMessage).to.include("Invalid ruleID");
    });

    it("shouldn't change own properties of the field when updating field rule", async function () {
      testLog("shouldn't change own properties of the field when updating field rule");

      // and get another one field from the form for references in rule

      // @ts-expect-error TS18048
      const testFormField2 = testForm.fields.find((f) => !f.referenceID && !("isInline" in f));

      // @ts-expect-error TS2322
      const testOrgField2: IField = orgFields.find(
        // @ts-expect-error TS18048
        (formField) => formField.ID === testFormField2.ID,
      );

      const [testRuleToUpdate] = testFormField.rules;

      const ruleUpdates = {
        if: "any",
        conditions: [
          {
            operator: "neq",
            property: testOrgField2.property,
            value: false,
          },
          {
            operator: "neq",
            property: testOrgField2.property,
            value: "value",
          },
        ],
        actions: [
          {
            operator: "set",
            property: "isRequired",
            value: false,
          },
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
        ],
      };

      const { body: updatedDraftForm } = await Forms.updateFormFieldRule(
        testForm.ID,
        testFormField.ID,
        testRuleToUpdate.ID,
        testForm.createdDateTime,
        ruleUpdates,
        200,
      );
      const updatedTestFormField = updatedDraftForm.fields.find(
        (field) => field.ID === testFormField.ID,
      );
      expect(updatedTestFormField.rules.length).to.equal(3);

      // updated form field shouldn't have embedded properties
      expect(updatedTestFormField.property).to.not.exist;
      expect(updatedTestFormField.name).to.not.exist;
      expect(updatedTestFormField.description).to.not.exist;
      expect(updatedTestFormField.isUserDefined).to.not.exist;
      expect(updatedTestFormField.uiType).to.not.exist;
      expect(updatedTestFormField.valueType).to.not.exist;
      expect(updatedTestFormField.defaultValue).to.not.exist;
      expect(updatedTestFormField.values).to.not.exist;

      // Delete a draft form
      await Forms.deleteDraftForm(updatedDraftForm.ID, updatedDraftForm.createdDateTime, 204);
    });
  });

  describe("DELETE /v3.0/{formID}/fields/{fieldID}/rules/{ruleID}", { sequential: true }, () => {
    let orgFields: IField[];
    let testForm: IForm;
    let testFormField: IFormField;

    beforeEach(async () => {
      const { body: forms } = await Forms.getForms(200);
      expect(forms.length).to.not.equal(0);

      // get existing org fields
      const { body: orgFieldsBody } = await Fields.getAll(200);
      orgFields = orgFieldsBody;
      expect(orgFields.length).to.not.equal(0);

      const [origTestForm] = forms;

      // Find some unlocked field, that there is not in the form fields
      const { lockedFields, fields, ID, createdDateTime } = origTestForm;

      // @ts-expect-error TS2322
      const testOrgField: IField = orgFields.find(
        (field) =>
          !fields.some((formField) => formField.ID === field.ID) &&
          !lockedFields.includes(field.ID),
      );
      const newFormField: Partial<IFormField> = {
        referenceID: testOrgField.ID,
      };

      // add test field to the form
      const { body: updatedFormBody } = await Forms.addFormField(
        ID,
        createdDateTime,
        newFormField,
        200,
      );

      // @ts-expect-error TS2532
      const newFormFieldID = (updatedFormBody.fields as IFormField[]).at(-1).ID;

      // and get another one field from the form for references in rule

      const testFormField2 = fields.find((field) => !("isInline" in field));

      // @ts-expect-error TS2322
      const testOrgField2: IField = orgFields.find(
        (formField) => formField.ID === testFormField2.ID,
      );

      // add rules to the form field
      const rules = [
        {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: testOrgField2.property,
              value: true,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: true,
            },
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
        },
        {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: testOrgField2.property,
              value: false,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: false,
            },
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
        },
        {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: testOrgField2.property,
              value: "someValue",
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: false,
            },
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
        },
      ];

      const { body: updatedFormBodyWithFirstRule } = await Forms.addFormFieldRule(
        ID,
        newFormFieldID,
        updatedFormBody.createdDateTime,
        rules[0],
        200,
      );
      const { body: updatedFormBodyWithTwoRules } = await Forms.addFormFieldRule(
        ID,
        newFormFieldID,
        updatedFormBodyWithFirstRule.createdDateTime,
        rules[1],
        200,
      );
      const { body: updatedFormBodyWithThreeRules } = await Forms.addFormFieldRule(
        ID,
        newFormFieldID,
        updatedFormBodyWithTwoRules.createdDateTime,
        rules[2],
        200,
      );

      testForm = updatedFormBodyWithThreeRules;

      expect(updatedFormBody.fields.length).to.equal(fields.length + 1);

      // take just created form field

      // @ts-expect-error TS18048
      testFormField = testForm.fields.find((field) => field.ID === newFormFieldID) as IFormField;

      expect(testFormField.rules).to.be.an("array");

      // @ts-expect-error TS18048
      expect(testFormField.rules.length).to.equal(rules.length);
    });

    it("should allow to delete existing form field rule", async function () {
      const [ruleToDelete] = testFormField.rules;

      const { body: updatedForm } = await Forms.deleteFormFieldRule(
        testForm.ID,
        testFormField.ID,
        ruleToDelete.ID,
        testForm.createdDateTime,
        200,
      );
      const updatedFormField = updatedForm.fields.find((field) => field.ID === testFormField.ID);

      expect(updatedFormField.rules).to.be.an("array");
      expect(updatedFormField.rules.length).to.equal(2);

      updatedFormField.rules.forEach((rule) => {
        expect(rule.ID).to.not.equal(ruleToDelete.ID);
      });

      // delete a draft form
      await Forms.deleteDraftForm(updatedForm.ID, updatedForm.createdDateTime, 204);
    });

    it("shouldn't allow to delete non-existing form field rule", async function () {
      const ruleIDToDelete = "non-existing-rule-id";

      const { body } = await Forms.deleteFormFieldRule(
        testForm.ID,
        testFormField.ID,
        ruleIDToDelete,
        testForm.createdDateTime,
        400,
      );

      expect(body.errorMessage).to.include("Invalid ruleID");
    });

    it("shouldn't change own properties of the field when deleting field rule", async function () {
      testLog("shouldn't change own properties of the field when deleting field rule");

      const [ruleToDelete] = testFormField.rules;

      const { body: updatedForm } = await Forms.deleteFormFieldRule(
        testForm.ID,
        testFormField.ID,
        ruleToDelete.ID,
        testForm.createdDateTime,
        200,
      );
      const updatedFormField = updatedForm.fields.find((field) => field.ID === testFormField.ID);

      expect(updatedFormField.rules).to.be.an("array");
      expect(updatedFormField.rules.length).to.equal(2);

      // updated form field shouldn't have embedded properties
      expect(testFormField.property).to.not.exist;
      expect(testFormField.name).to.not.exist;
      expect(testFormField.description).to.not.exist;
      expect(testFormField.isUserDefined).to.not.exist;
      expect(testFormField.uiType).to.not.exist;
      expect(testFormField.valueType).to.not.exist;
      expect(testFormField.defaultValue).to.not.exist;
      expect(testFormField.values).to.not.exist;

      // delete a draft form
      await Forms.deleteDraftForm(updatedForm.ID, updatedForm.createdDateTime, 204);
    });
  });

  describe("PUT /v3.0/{formID}/fields/{fieldID}/rules/order", { sequential: true }, () => {
    let orgFields: IField[];
    let testForm: IForm;
    let testFormField: IFormField | IFormSection;

    beforeEach(async () => {
      const { body: forms } = await Forms.getForms(200);
      expect(forms.length).to.not.equal(0);

      // get existing org fields
      const { body: orgFieldsBody } = await Fields.getAll(200);
      orgFields = orgFieldsBody;
      expect(orgFields.length).to.not.equal(0);

      const [origTestForm] = forms;
      // Find some unlocked field, that there is not in the form fields
      const { lockedFields, fields, ID, createdDateTime } = origTestForm;

      // @ts-expect-error TS2322
      const testOrgField: IField = orgFields.find(
        (field) =>
          !fields.some((formField) => formField.ID === field.ID) &&
          !lockedFields.includes(field.ID),
      );
      const newFormField: Partial<IFormField> = {
        referenceID: testOrgField.ID,
      };

      // add test field to the form
      const { body: updatedFormBody } = await Forms.addFormField(
        ID,
        createdDateTime,
        newFormField,
        200,
      );

      // @ts-expect-error TS2532
      const newFormFieldID = (updatedFormBody.fields as IFormField[]).at(-1).ID;

      // and get another one field from the form for references in rule

      const testFormField2 = fields.find((f) => !f.referenceID && !("isInline" in f));

      // @ts-expect-error TS2322
      const testOrgField2: IField = orgFields.find(
        (formField) => formField.ID === testFormField2.ID,
      );

      // add rules to the form field
      const rules = [
        {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: testOrgField2.property,
              value: true,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: true,
            },
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
        },
        {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: testOrgField2.property,
              value: false,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: false,
            },
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
        },
        {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: testOrgField2.property,
              value: "someValue",
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: false,
            },
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
        },
      ];

      const { body: updatedFormBodyWithFirstRule } = await Forms.addFormFieldRule(
        ID,
        newFormFieldID,
        updatedFormBody.createdDateTime,
        rules[0],
        200,
      );
      const { body: updatedFormBodyWithTwoRules } = await Forms.addFormFieldRule(
        ID,
        newFormFieldID,
        updatedFormBodyWithFirstRule.createdDateTime,
        rules[1],
        200,
      );
      const { body: updatedFormBodyWithThreeRules } = await Forms.addFormFieldRule(
        ID,
        newFormFieldID,
        updatedFormBodyWithTwoRules.createdDateTime,
        rules[2],
        200,
      );

      testForm = updatedFormBodyWithThreeRules;

      expect(updatedFormBody.fields.length).to.equal(fields.length + 1);

      // take just created form field

      // @ts-expect-error TS2322
      testFormField = testForm.fields.find((field) => field.ID === newFormFieldID);

      expect(testFormField.rules).to.be.an("array");

      // @ts-expect-error TS18048
      expect(testFormField.rules.length).to.equal(rules.length);
    });

    it("should allow to update form field rules order", async function () {
      // @ts-expect-error TS18048
      const expectedOrder = testFormField.rules.map(({ ID }) => ID);

      // @ts-expect-error TS2322
      [expectedOrder[1], expectedOrder[0]] = [expectedOrder[0], expectedOrder[1]];

      const updateBody = {
        ruleIDs: expectedOrder,
      };
      await Forms.updateFormFieldRulesOrder(
        testForm.ID,
        testFormField.ID,
        testForm.createdDateTime,
        updateBody,
        200,
      );

      const { body: updatedForm } = await Forms.getByID(testForm.ID, 200, true);
      const updatedFormField = updatedForm.fields.find((field) => field.ID === testFormField.ID);
      expect(updatedFormField.rules.length).to.equal(expectedOrder.length);

      // order should be correct
      const updatedRulesOrder = updatedFormField.rules.map(({ ID }) => ID);
      expect(updatedRulesOrder).to.have.deep.equal(expectedOrder);

      // Delete a draft form
      await Forms.deleteDraftForm(updatedForm.ID, updatedForm.createdDateTime, 204);
    });

    it("shouldn't allow to update form field rules order with non-existing rule", async function () {
      // @ts-expect-error TS18048
      let expectedOrder = testFormField.rules.map(({ ID }) => ID);

      const [, secondRuleID, ...rest] = expectedOrder;
      // @ts-expect-error TS18048
      expectedOrder = [secondRuleID, "non-existing-rule-ID", ...rest];
      const updateBody = {
        ruleIDs: expectedOrder,
      };
      const { body } = await Forms.updateFormFieldRulesOrder(
        testForm.ID,
        testFormField.ID,
        testForm.createdDateTime,
        updateBody,
        400,
      );
      expect(body.errorMessage).to.include("Invalid ruleIDs");

      // Delete a draft form
      await Forms.deleteDraftForm(testForm.ID, testForm.createdDateTime, 204);
    });

    it("shouldn't allow to update form field rules order with missing rule", async function () {
      // @ts-expect-error TS18048
      const expectedOrder = [testFormField.rules[0].ID];
      const updateBody = {
        ruleIDs: expectedOrder,
      };
      const { body } = await Forms.updateFormFieldRulesOrder(
        testForm.ID,
        testFormField.ID,
        testForm.createdDateTime,
        updateBody,
        400,
      );
      expect(body.errorMessage).to.include("Invalid ruleIDs");

      // Delete a draft form
      await Forms.deleteDraftForm(testForm.ID, testForm.createdDateTime, 204);
    });

    it("shouldn't allow to update form field rules order with excess rule", async function () {
      // @ts-expect-error TS18048
      let expectedOrder = testFormField.rules.map(({ ID }) => ID);

      const [firstRuleID, secondRuleID, , ...rest] = expectedOrder;
      // @ts-expect-error TS2322
      expectedOrder = [secondRuleID, "non-existing-rule-ID", firstRuleID, ...rest];
      const updateBody = {
        ruleIDs: expectedOrder,
      };
      const { body } = await Forms.updateFormFieldRulesOrder(
        testForm.ID,
        testFormField.ID,
        testForm.createdDateTime,
        updateBody,
        400,
      );
      expect(body.errorMessage).to.include("Invalid ruleIDs");

      // Delete a draft form
      await Forms.deleteDraftForm(testForm.ID, testForm.createdDateTime, 204);
    });

    it("shouldn't allow to update form field rules order without rules", async function () {
      const updateBody = {
        ruleIDs: [],
      };
      const { body } = await Forms.updateFormFieldRulesOrder(
        testForm.ID,
        testFormField.ID,
        testForm.createdDateTime,
        updateBody,
        400,
      );
      expect(body.errorMessage).to.include("Invalid ruleIDs");

      // Delete a draft form
      await Forms.deleteDraftForm(testForm.ID, testForm.createdDateTime, 204);
    });
  });

  describe("DELETE /v3.0/{formID}/fields/{fieldID}", { sequential: true }, () => {
    it("should allow to add and delete form fields", async function () {
      const formsResponse = await Forms.getForms(200);
      expect(formsResponse.body.length).to.not.equal(0);

      // get existing org fields
      const orgFieldsResponse = await Fields.getAll(200);
      expect(orgFieldsResponse.body.length).to.not.equal(0);

      const [testForm] = formsResponse.body;
      // Add first field
      const { lockedFields, fields, ID: formID, createdDateTime } = testForm;

      const existingFormFields = new Set(fields.map(({ ID }) => ID));

      const testOrgFields: IField[] = orgFieldsResponse.body.filter(
        ({ ID }) => !lockedFields.includes(ID) && !existingFormFields.has(ID),
      );

      // @ts-expect-error TS2532
      const firstFormField: Partial<IFormField> = { referenceID: testOrgFields[0].ID };

      const { body: updatedForm } = await Forms.addFormField(
        formID,
        createdDateTime,
        firstFormField,
        200,
      );

      // @ts-expect-error TS2532
      const firstFormFieldID = (updatedForm.fields as IFormField[]).at(-1).ID;

      // Add second field

      // @ts-expect-error TS2532
      const secondFormField: Partial<IFormField> = { referenceID: testOrgFields[1].ID };
      let response = await Forms.addFormField(
        formID,
        updatedForm.createdDateTime,
        secondFormField,
        200,
      );

      // @ts-expect-error TS2532
      const secondFormFieldID = (response.body.fields as IFormField[]).at(-1).ID;

      expect(response.body.fields.length).to.equal(fields.length + 2);
      // Remove first field
      await Forms.removeFormField(formID, response.body.createdDateTime, firstFormFieldID, 200);
      const { body: updatedForm2 } = await Forms.getByID(formID, 200, true);

      expect(updatedForm2.fields.length).to.equal(fields.length + 1);

      // @ts-expect-error TS2532
      expect((updatedForm2.fields as IFormField[]).at(-1).ID).to.equal(secondFormFieldID);

      // Remove second field
      await Forms.removeFormField(formID, response.body.createdDateTime, secondFormFieldID, 200);
      response = await Forms.getByID(formID, 200, true);

      expect(response.body.fields.length).to.equal(fields.length);

      await TestUtils.clearFormFields(response.body, ctx);
      // Delete a draft form
      await Forms.deleteDraftForm(response.body.ID, response.body.createdDateTime, 204);
    });
  });

  describe("PUT /v3.0/{formID}/status", { sequential: true }, () => {
    it("should allow to publish form", async function () {
      const formsResponse = await Forms.getForms(200);
      expect(formsResponse.body.length).to.not.equal(0);

      // get existing org fields
      const orgFieldsResponse = await Fields.getAll(200);
      expect(orgFieldsResponse.body.length).to.not.equal(0);

      const [testForm] = formsResponse.body;

      const { lockedFields, fields, ID: formID, createdDateTime } = testForm;

      const existingFormFields = new Set(fields.map(({ ID }) => ID));

      const testOrgField: IField[] = orgFieldsResponse.body.find(
        ({ ID }) => !lockedFields.includes(ID) && !existingFormFields.has(ID),
      );
      // Add first field

      // @ts-expect-error TS2339
      const firstFormField: Partial<IFormField> = { referenceID: testOrgField.ID };
      const { body: draftForm } = await Forms.addFormField(
        formID,
        createdDateTime,
        firstFormField,
        200,
      );
      // Check draft form

      expect(draftForm.fields.length).to.equal(fields.length + 1);
      // Check active form
      const { body: activeForm } = await Forms.getByID(formID, 200);

      expect(activeForm.fields.length).to.equal(fields.length);

      // Publish form
      const { body: activeForm2 } = await Forms.publishForm(formID, draftForm.createdDateTime, 200);

      expect(activeForm2.fields.length).to.equal(fields.length + 1);
      // Check draft form
      await Forms.getByID(formID, 404, true);
    });
  });

  describe("PUT /v3.0/{formID}/order", { sequential: true }, () => {
    it("should NOT save fields order if not configurable fields in the request", async function () {
      const formsResponse = await Forms.getForms(200);
      expect(formsResponse.body.length).to.not.equal(0);

      // get existing org fields
      const orgFieldsResponse = await Fields.getAll(200);
      expect(orgFieldsResponse.body.length).to.not.equal(0);

      const testForm: IForm = formsResponse.body.find(
        (form) => form.name === "General Expense Form",
      );

      // @ts-expect-error TS18048
      const expectedOrder = testForm.fields.map(({ ID }) => ID);

      // @ts-expect-error TS2322
      [expectedOrder[0], expectedOrder[1]] = [expectedOrder[1], expectedOrder[0]];

      const updateBody = {
        fieldIDs: expectedOrder,
      };
      const errorResponse = await Forms.updateFieldOrder(
        testForm.ID,
        testForm.createdDateTime,
        updateBody,
        400,
      );
      expect(errorResponse.body.errorMessage).to.equal(
        "Invalid request. Request has not configurable field.",
      );
    });

    it("should save fields order", async function () {
      const formsResponse = await Forms.getForms(200);
      expect(formsResponse.body.length).to.not.equal(0);

      // get existing org fields
      const orgFieldsResponse = await Fields.getAll(200);
      expect(orgFieldsResponse.body.length).to.not.equal(0);

      const testForm: IForm = formsResponse.body.find(
        (form) => form.name === "General Expense Form",
      );

      const notConfigurableFieldsID = notConfigurableFields(orgFieldsResponse.body);

      // @ts-expect-error TS18048
      const filteredTestForm = testForm.fields.filter(
        (field) => !notConfigurableFieldsID.includes(field.ID),
      );
      const expectedOrder = filteredTestForm.map(({ ID }) => ID);

      // @ts-expect-error TS2322
      [expectedOrder[0], expectedOrder[1]] = [expectedOrder[1], expectedOrder[0]];
      const updateBody = {
        fieldIDs: expectedOrder,
      };
      await Forms.updateFieldOrder(testForm.ID, testForm.createdDateTime, updateBody, 200);

      const { body: updatedForm2 } = await Forms.getByID(testForm.ID, 200, true);

      // @ts-expect-error TS18048
      expect(updatedForm2.fields.length).to.equal(testForm.fields.length);

      // order of configurable fields should be correct
      const updatedFieldOrder = updatedForm2.fields.map(({ ID }) => ID);
      updatedFieldOrder.splice(0, notConfigurableFieldsID.length);
      expect(updatedFieldOrder).to.have.deep.equal(expectedOrder);

      // Delete a draft form
      await Forms.deleteDraftForm(updatedForm2.ID, updatedForm2.createdDateTime, 204);
    });
  });

  describe("DELETE /v3.0/{formID}", { sequential: true }, () => {
    it("should remove draft form", async function () {
      const formsResponse = await Forms.getForms(200);
      expect(formsResponse.body.length).to.not.equal(0);

      // get existing org fields
      const { body: orgFields } = await Fields.getAll(200);
      expect(orgFields.length).to.not.equal(0);

      const [testForm] = formsResponse.body;
      const { lockedFields, fields, createdDateTime, ID: formID } = testForm;

      const existingFormFields = new Set(fields.map(({ ID }) => ID));

      const testOrgField: IField = orgFields.find(
        ({ ID }) => !lockedFields.includes(ID) && !existingFormFields.has(ID),
      );

      await Forms.addFormField(formID, createdDateTime, testOrgField, 200);

      // Check draft form
      const { body: draftForm } = await Forms.getByID(formID, 200, true);

      expect(draftForm.fields.length).to.equal(fields.length + 1);

      // Delete draft form
      await Forms.deleteDraftForm(formID, draftForm.createdDateTime, 204);

      // Check active form
      const { body: activeForm2 } = await Forms.getByID(formID, 200);

      expect(activeForm2.fields.length).to.equal(fields.length);
      // Check draft form
      await Forms.getByID(formID, 404, true);
    });
  });

  describe("PUT /v3.0/{formID}/fields/{fieldID}", { sequential: true }, () => {
    it("should update default behavior of the field", async function () {
      const formsResponse = await Forms.getForms(200);
      expect(formsResponse.body.length).to.not.equal(0);

      // get existing org fields
      const { body: orgFields } = await Fields.getAll(200);
      expect(orgFields.length).to.not.equal(0);
      const [testForm] = formsResponse.body;
      const { lockedFields, fields, ID: formID, createdDateTime } = testForm;

      const existingFormFields = new Set(fields.map(({ ID }) => ID));

      const testOrgField: IField = orgFields.find(
        ({ ID }) => !lockedFields.includes(ID) && !existingFormFields.has(ID),
      );
      const { body: updatedDraftForm } = await Forms.addFormField(
        formID,
        createdDateTime,
        testOrgField,
        200,
      );
      await Forms.publishForm(updatedDraftForm.ID, updatedDraftForm.createdDateTime, 200);

      // Check active form
      const { body: activeForm } = await Forms.getByID(formID, 200);

      const testOrgFormFields = activeForm.fields.find((f) => f.referenceID === testOrgField.ID);

      expect(activeForm.fields.length).to.equal(fields.length + 1);
      const updatedProperties = {
        isRequired: !testOrgFormFields.isRequired,
        isVisible: !testOrgFormFields.isVisible,
      };

      // Update default behavior of form field
      const { body: updatedDraftForm2 } = await Forms.updateFormField(
        formID,
        activeForm.fields.find((f) => f.referenceID === testOrgField.ID).ID,
        updatedDraftForm.createdDateTime,
        updatedProperties,
        200,
      );
      const updatedTestOrgFormFields = updatedDraftForm2.fields.find(
        (f) => f.referenceID === testOrgField.ID,
      );
      expect(updatedTestOrgFormFields.isRequired).to.equal(updatedProperties.isRequired);
      expect(updatedTestOrgFormFields.isVisible).to.equal(updatedProperties.isVisible);

      await Forms.publishForm(formID, updatedDraftForm2.createdDateTime, 200);
      // Check active form
      const { body: activeForm2 } = await Forms.getByID(formID, 200);

      expect(activeForm2.fields.length).to.equal(fields.length + 1);
      const activeTestOrgFormField = activeForm2.fields.find(
        (f) => f.referenceID === testOrgField.ID,
      );
      expect(activeTestOrgFormField.isRequired).to.equal(updatedProperties.isRequired);
      expect(activeTestOrgFormField.isVisible).to.equal(updatedProperties.isVisible);
    });
  });

  describe("PATCH /v3.0/{formID}/fields/{fieldID}/decorations", { sequential: true }, () => {
    it("should update decoration property of the field", async function () {
      const formsResponse = await Forms.getForms(200);
      // get existing org fields
      const { body: orgFields } = await Fields.getAll(200);
      const [testForm] = formsResponse.body;
      const { lockedFields, fields, ID: formID, createdDateTime } = testForm;

      const existingFormFields = new Set(fields.map(({ ID }) => ID));

      const testOrgField: IField = orgFields.find(
        ({ ID }) => !lockedFields.includes(ID) && !existingFormFields.has(ID),
      );

      const { body: updatedDraftForm } = await Forms.addFormField(
        formID,
        createdDateTime,
        testOrgField,
        200,
      );
      await Forms.publishForm(updatedDraftForm.ID, updatedDraftForm.createdDateTime, 200);

      // Check active form
      const { body: activeForm } = await Forms.getByID(formID, 200);

      expect(activeForm.fields.length).to.equal(fields.length + 1);
      const updatedProperties = {
        defaultValue: "Default value",
      };
      const activeTestOrgFormField = activeForm.fields.find(
        (f) => f.referenceID === testOrgField.ID,
      );

      expect(activeTestOrgFormField.decorations).to.not.exist;
      // Update default behavior of form field
      const { body: updatedDraftForm2 } = await Forms.updateFormFieldDecorations(
        formID,
        activeForm.fields.find((f) => f.referenceID === testOrgField.ID).ID,
        updatedDraftForm.createdDateTime,
        updatedProperties,
        200,
      );
      const updatedTestOrgFormField = updatedDraftForm2.fields.find(
        (f) => f.referenceID === testOrgField.ID,
      );
      expect(updatedTestOrgFormField.decorations.defaultValue).to.equal(
        updatedProperties.defaultValue,
      );

      await Forms.publishForm(formID, updatedDraftForm2.createdDateTime, 200);
      // Check active form
      const { body: activeForm2 } = await Forms.getByID(formID, 200);

      expect(activeForm2.fields.length).to.equal(fields.length + 1);
      const activeTestOrgFormField2 = activeForm2.fields.find(
        (f) => f.referenceID === testOrgField.ID,
      );
      expect(activeTestOrgFormField2.decorations.defaultValue).to.equal(
        updatedProperties.defaultValue,
      );
    });
  });
});
