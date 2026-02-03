import _ from "lodash";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { DEFAULT_SIZE_LIMIT } from "../Elastic";
import { CanBeUsedOnType } from "../Snapshots";
import { FieldUIType, type IField } from "../Types";
import { Fields, Forms, setup } from "./setup-unit-tests";

describe("Fields tests", { timeout: 30_000 }, () => {
  beforeAll(setup);

  describe("GET /v3.0/fields", () => {
    it("should get list of standard fields", async () => {
      // @ts-expect-error TS2345
      const response = await Fields.getAll(200, null, "description[asc]");
      expect(response.body).to.be.not.empty;

      const responseWithManaged = await Fields.getAll(
        200,
        null,
        // @ts-expect-error TS2345
        "description[asc]",
        "true",
        "true",
      );
      expect(
        responseWithManaged.body.length,
        "responseWithManaged length should be more than",
      ).to.be.greaterThan(response.body.length);
    });

    it("should get list of standard fields in 0000 org", async () => {
      const responseWithManaged = await Fields.getAll(
        200,
        null,
        // @ts-expect-error TS2345
        "description[asc]",
        "true",
        "true",
        "false",
        "0000",
      );
      expect(responseWithManaged.body).to.be.not.empty;

      const response = await Fields.getAll(
        200,
        null,
        // @ts-expect-error TS2345
        "description[asc]",
        "true",
        "false",
        "false",
        "0000",
      );
      expect(
        responseWithManaged.body.length,
        "responseWithManaged length should be more than",
      ).to.be.greaterThan(response.body.length);
    });

    it("should get paginated list of standard fields", async () => {
      // @ts-expect-error TS2345
      const response = await Fields.getAll(200, null, "description[asc]", "true", "false", "true");
      expect(response.body.pagination).to.exist;
      expect(response.body.items).to.exist;
    });

    it("should get standard field by ID", async () => {
      // @ts-expect-error TS2345
      const response = await Fields.getAll(200, null, "description[asc]");
      expect(response.body.length).to.not.equal(0);
      const resp = await Fields.getByID(response.body[0].ID, 200);
      const standardField: IField = resp.body;

      expect(standardField).to.exist;
    });

    it("standard field should have 'canBeUsedOn' property and should be an array", async () => {
      // use getAll

      // @ts-expect-error TS2345
      const response = await Fields.getAll(200, null, "description[asc]");
      expect(response.body.length).to.not.equal(0);
      let [standardField] = response.body;

      expect(standardField).to.exist;
      expect(standardField.canBeUsedOn).to.exist;
      expect(standardField.canBeUsedOn).to.be.an("array");

      // use get by ID
      const resp = await Fields.getByID(response.body[1].ID, 200);
      standardField = resp.body;

      expect(standardField).to.exist;
      expect(standardField.canBeUsedOn).to.exist;
      expect(standardField.canBeUsedOn).to.be.an("array");
    });

    it("standard field should have 'values' and 'defaultValue' properties", async () => {
      const properties = ["paymentType", "fields.mileage.distanceUnits"];

      const response = await Fields.getAll(200);
      expect(response.body.length).to.not.equal(0);
      properties.forEach((property) => {
        const field = response.body.find((item) => item.property === property);
        expect(field).to.exist;
        expect(field.values).to.be.an("array");
        expect(field.defaultValue).to.exist;
      });
    });
  });

  describe("POST /v3.0/fields", () => {
    it("should accept the 'values' property when the field is of type 'dropdown'.", async () => {
      const fieldBody = {
        values: [
          {
            name: "Test 1",
          },
          {
            name: "Test 2",
          },
          {
            name: "Test 3",
          },
        ],
        name: "A dropdown",
        uiType: FieldUIType.list,
      };

      const newFieldResponse = await Fields.create(fieldBody, 200);

      const newFieldID = newFieldResponse.body.ID;
      const resp = await Fields.getByID(newFieldID, 200);
      const newField: IField = resp.body;
      expect(newField.property).to.include("customFields");

      // @ts-expect-error TS18048
      expect(newField.values.length).to.equal(fieldBody.values.length);
    });

    it("should accept the 'values' and 'defaultValues' properties for field", async () => {
      const fieldBody = {
        name: "Custom field with values",
        uiType: FieldUIType.list,
        values: [{ name: "Option 1" }, { name: "Option 2" }, { name: "Option 3" }],
        defaultValue: "Option 1",
      };

      const newFieldResponse = await Fields.create(fieldBody, 200);

      const newFieldID = newFieldResponse.body.ID;
      const { body: newField } = await Fields.getByID(newFieldID, 200);

      expect(newField.property).to.be.equal(
        `customFields.${_.camelCase(fieldBody.name)}_${newFieldResponse.body.ID}`,
      );
      expect(newField.values.length).to.equal(fieldBody.values.length);
      expect(
        newField.values.map((value) => {
          return { name: value.name };
        }),
      ).to.have.deep.members(fieldBody.values);
      expect(newField.defaultValue).to.be.equal(fieldBody.defaultValue);

      await Fields.delete(newField.ID, 204);
    });

    it("should return a 400 if duplicate value names are provided", async () => {
      const fieldBody = {
        name: "Duplicate Name Values",
        uiType: FieldUIType.list,
        values: [
          { name: "Option 1" },
          { name: "Option 2" },
          { name: "Option 3" },
          { name: "Option 2" },
        ],
        defaultValue: "Option 1",
      };

      const response = await Fields.create(fieldBody, 400);

      expect(response.body.errorMessage).to.include("List items duplicated.");
    });

    it("should return a 400 if duplicate value external IDs are provided", async () => {
      const fieldBody = {
        name: "Duplicate Name Values",
        uiType: FieldUIType.list,
        values: [
          { name: "Option 1", externalID: "O1" },
          { name: "Option 2", externalID: "O2" },
          { name: "Option 3", externalID: "O3" },
          { name: "Option 4", externalID: "O2" },
        ],
        defaultValue: "Option 1",
      };

      const response = await Fields.create(fieldBody, 400);

      expect(response.body.errorMessage).to.include("List items duplicated.");
    });

    it("should not return an error on duplicate name field", async () => {
      const fieldBody = {
        name: "Cost Center",
        uiType: FieldUIType.textField,
      };

      await Fields.create(fieldBody, 200);
    });

    it("should return error on wrong field type", async () => {
      const fieldBody = {
        name: "Cost Center",
        uiType: "WrongFieldType",
      };

      const response = await Fields.create(fieldBody, 400);
      expect(response.body.errorMessage).to.include("is not one of enum values:");
    });

    it("should properly set canBeUsedOn property when uiType is input-dropdown-list-search", async () => {
      const fieldBody = {
        name: "Cost Center",
        uiType: "input-dropdown-list-search",
        values: [
          {
            name: "p1",
          },
          {
            name: "p2",
          },
          {
            name: "p3",
          },
        ],
      };

      const createResponse = await Fields.create(fieldBody, 200);

      const getResponse = await Fields.getByID(createResponse.body.ID, 200);
      expect(getResponse.body.canBeUsedOn).to.exist;
      expect(getResponse.body.canBeUsedOn).to.be.an("array");
      expect(getResponse.body.canBeUsedOn).to.include(CanBeUsedOnType.ExpenseDetails);
      expect(getResponse.body.canBeUsedOn).to.include(CanBeUsedOnType.Export);
      expect(getResponse.body.canBeUsedOn).to.include(CanBeUsedOnType.VisibilityRule);
      expect(getResponse.body.canBeUsedOn).to.include(CanBeUsedOnType.ApprovalRule);
      expect(getResponse.body.canBeUsedOn).to.include(CanBeUsedOnType.SearchCriteria);
      expect(getResponse.body.canBeUsedOn).to.include(CanBeUsedOnType.Insights);
    });

    it("should properly set canBeUsedOn property for free-form text custom field", async () => {
      const fieldBody = {
        name: "Cost Center",
        uiType: FieldUIType.textField,
      };

      const createResponse = await Fields.create(fieldBody, 200);

      const getResponse = await Fields.getByID(createResponse.body.ID, 200);
      expect(getResponse.body.canBeUsedOn).to.exist;
      expect(getResponse.body.canBeUsedOn).to.be.an("array");
      expect(getResponse.body.canBeUsedOn).to.include(CanBeUsedOnType.ExpenseDetails);
      expect(getResponse.body.canBeUsedOn).to.include(CanBeUsedOnType.Export);
      expect(getResponse.body.canBeUsedOn).to.not.include(CanBeUsedOnType.VisibilityRule);
      expect(getResponse.body.canBeUsedOn).to.not.include(CanBeUsedOnType.SearchCriteria);
      expect(getResponse.body.canBeUsedOn).to.not.include(CanBeUsedOnType.Insights);
    });

    it("should sanitize property if name has non-alphanumeric characters", async () => {
      const fieldBody = {
        name: "Cost-Center!!!",
        uiType: FieldUIType.textField,
      };

      const createResponse = await Fields.create(fieldBody, 200);
      const getResponse = await Fields.getByID(createResponse.body.ID, 200);

      expect(getResponse.body.property).to.be.equal(
        `customFields.${_.camelCase(fieldBody.name).replace(/[\W_]+/g, "")}_${
          createResponse.body.ID
        }`,
      );
    });

    it("should create an error if 'property' is part of the create body", async () => {
      const fieldBody = {
        property: "Prop",
        name: "Expense Type",
        uiType: FieldUIType.textField,
      };

      await Fields.create(fieldBody, 400);
    });

    it("should add a new field to all forms of organizations", async () => {
      const fieldBody = {
        name: "A dropdown 2",
        uiType: FieldUIType.list,
      };
      const { body: formsBefore } = await Forms.getForms(200);
      const { body: exportFormsBefore } = await Forms.getExportForms(200);
      const allFormsBefore = [...formsBefore, ...exportFormsBefore];

      const newFieldResponse = await Fields.create(fieldBody, 200);
      const { body: formsAfter } = await Forms.getForms(200);
      const { body: exportFormsAfter } = await Forms.getExportForms(200);
      const allFormsAfter = [...formsAfter, ...exportFormsAfter];

      allFormsAfter.forEach((form) => {
        const oldFormState = allFormsBefore.find(({ ID }) => ID === form.ID);
        expect(oldFormState.fields.some((field) => field.ID === newFieldResponse.body.ID)).to.be
          .false;
        expect(form.fields.length).to.equal(oldFormState.fields.length + 1);
        expect(
          form.fields.some((field) => {
            return field.referenceID === newFieldResponse.body.ID;
          }),
        ).to.be.true;
      });
    });

    it("should get values for all list fields", async () => {
      const testValues1 = [];
      for (let i = 0; i < 10; i++) {
        // @ts-expect-error TS2345
        testValues1.push({ name: `testValues1: ${i}` });
      }

      const fieldBody1 = {
        name: "Values Test Field1",
        uiType: "input-dropdown-list-search",
        values: testValues1,
      };

      await Fields.create(fieldBody1, 200);

      const testValues2 = [];
      for (let i = 0; i < 10; i++) {
        // @ts-expect-error TS2345
        testValues2.push({ name: `testValues2: ${i}` });
      }

      const fieldBody2 = {
        name: "Values Test Field2",
        uiType: "input-dropdown-list-search",
        values: testValues2,
      };

      await Fields.create(fieldBody2, 200);

      const response = await Fields.getAll(200);

      response.body.forEach((field) => {
        if (field.name === fieldBody1.name || field.name === fieldBody2.name) {
          expect(!_.isEmpty(field.values));
        }
      });
    });

    it("should accept properties for external ERP.", async () => {
      const fieldBody = {
        name: "A field",
        uiType: FieldUIType.textField,
        connectorID: "456",
        connectorTypeCode: "intacct",
        connectorDimension: "projects",
      };

      const newFieldResponse = await Fields.create(fieldBody, 200);

      const newFieldID = newFieldResponse.body.ID;
      const resp = await Fields.getByID(newFieldID, 200);
      const newField: IField = resp.body;
      expect(newField.createdDateTime).to.exist;
      expect(newField.updatedDateTime).to.exist;
      expect(newField.connectorID).to.exist;
      expect(newField.connectorTypeCode).to.exist;
      expect(newField.connectorDimension).to.exist;
    });
  });

  describe("POST /v3.0/fields/{fieldID}/values/list", () => {
    it("should be able to paginate when 'dropdown-list' response is too large and search should work.", async () => {
      const sheepsArray = [];
      const additionalItems = DEFAULT_SIZE_LIMIT + 20;
      for (let i = 0; i < DEFAULT_SIZE_LIMIT + additionalItems; i++) {
        // @ts-expect-error TS2345
        sheepsArray.push({ name: `${i} fluffy sheeps` });
      }
      const sortedSheeps = _.sortBy(sheepsArray, ["name"]);

      const fieldBody = {
        name: "Fluffy McSheep",
        uiType: "input-dropdown-list-search",
        values: sheepsArray,
      };

      const createResponse = await Fields.create(fieldBody, 200);
      const fieldID = createResponse.body.ID;

      const getResponse = await Fields.getByID(createResponse.body.ID, 200);
      expect(getResponse.body.canBeUsedOn).to.exist;

      expect(getResponse.body.offset).to.include(
        // @ts-expect-error TS2532
        encodeURIComponent(sortedSheeps[DEFAULT_SIZE_LIMIT - 1].name),
      );
      expect(getResponse.body.canBeUsedOn).to.be.an("array");
      expect(getResponse.body.values.length).to.equal(DEFAULT_SIZE_LIMIT);

      // Should get second page
      let paginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        fieldID,
        DEFAULT_SIZE_LIMIT,
        getResponse.body.offset,
      );

      expect(paginatedResponse.body.pagination.offset).to.include(
        // @ts-expect-error TS2532
        encodeURIComponent(sortedSheeps[DEFAULT_SIZE_LIMIT * 2 - 1].name),
      );

      expect(paginatedResponse.body.pagination.previousOffset).to.include(
        // @ts-expect-error TS2532
        encodeURIComponent(sortedSheeps[DEFAULT_SIZE_LIMIT].name),
      );
      expect(paginatedResponse.body.pagination.totalItems).to.equal(sheepsArray.length);
      expect(paginatedResponse.body.items).to.be.an("array");
      expect(paginatedResponse.body.items.length).to.equal(DEFAULT_SIZE_LIMIT);

      // Should get last page
      paginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        fieldID,
        DEFAULT_SIZE_LIMIT,
        paginatedResponse.body.pagination.offset,
      );
      expect(paginatedResponse.body.pagination.offset).to.equal(null);

      expect(paginatedResponse.body.pagination.previousOffset).to.include(
        // @ts-expect-error TS2532
        encodeURIComponent(sortedSheeps[DEFAULT_SIZE_LIMIT * 2].name),
      );
      expect(paginatedResponse.body.pagination.totalItems).to.equal(sheepsArray.length);
      expect(paginatedResponse.body.items).to.be.an("array");
      expect(paginatedResponse.body.items.length).to.equal(20);

      // Should get second page using previousOffset
      paginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        fieldID,
        DEFAULT_SIZE_LIMIT,
        paginatedResponse.body.pagination.previousOffset,
      );

      expect(paginatedResponse.body.pagination.offset).to.include(
        // @ts-expect-error TS2532
        encodeURIComponent(sortedSheeps[DEFAULT_SIZE_LIMIT * 2 - 1].name),
      );

      expect(paginatedResponse.body.pagination.previousOffset).to.include(
        // @ts-expect-error TS2532
        encodeURIComponent(sortedSheeps[DEFAULT_SIZE_LIMIT].name),
      );
      expect(paginatedResponse.body.pagination.totalItems).to.equal(sheepsArray.length);
      expect(paginatedResponse.body.items).to.be.an("array");
      expect(paginatedResponse.body.items.length).to.equal(DEFAULT_SIZE_LIMIT);

      // Should get first page using previousOffset
      paginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        fieldID,
        DEFAULT_SIZE_LIMIT,
        paginatedResponse.body.previousOffset,
      );

      expect(paginatedResponse.body.pagination.offset).to.include(
        // @ts-expect-error TS2532
        encodeURIComponent(sortedSheeps[DEFAULT_SIZE_LIMIT - 1].name),
      );
      expect(paginatedResponse.body.pagination.previousOffset).to.equal(null);
      expect(paginatedResponse.body.pagination.totalItems).to.equal(sheepsArray.length);
      expect(paginatedResponse.body.items).to.be.an("array");
      expect(paginatedResponse.body.items.length).to.equal(DEFAULT_SIZE_LIMIT);

      let searchPaginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        fieldID,
        // @ts-expect-error TS2345
        null,
        null,
        "22",
      );
      expect(searchPaginatedResponse.body.pagination.offset).to.equal(null);
      expect(searchPaginatedResponse.body.pagination.totalItems).to.equal(2);
      expect(searchPaginatedResponse.body.items).to.be.an("array");
      expect(searchPaginatedResponse.body.items.length).to.equal(2);

      // Should get all fields when contains is empty string

      searchPaginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        fieldID,
        // @ts-expect-error TS2345
        null,
        null,
        "",
      );

      expect(getResponse.body.offset).to.include(
        // @ts-expect-error TS2532
        encodeURIComponent(sortedSheeps[DEFAULT_SIZE_LIMIT - 1].name),
      );
      expect(searchPaginatedResponse.body.pagination.totalItems).to.equal(sortedSheeps.length);
      expect(searchPaginatedResponse.body.items).to.be.an("array");
      expect(searchPaginatedResponse.body.items.length).to.equal(DEFAULT_SIZE_LIMIT);
    });

    it("should return just active values", async () => {
      const fieldBody = {
        name: "Will be deleted field",
        uiType: "input-dropdown-list-search",
        values: [
          {
            name: "Item 1",
          },
          {
            name: "Item 2",
          },
          {
            name: "Item 3",
          },
        ],
      };

      const createResponse = await Fields.create(fieldBody, 200);
      const fieldID = createResponse.body.ID;
      const { body: createdField } = await Fields.getByID(createResponse.body.ID, 200);
      await Fields.updateListItemValuesStatus(
        fieldID,
        {
          listItemIDs: [createdField.values[0].ID],
          isDeleted: true,
        },
        204,
      );

      // Should get second page

      const paginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        fieldID,
        DEFAULT_SIZE_LIMIT,
        // @ts-expect-error TS2345
        null,
        null,
        null,
        false,
      );
      expect(paginatedResponse.body.pagination.offset).to.equal(null);
      expect(paginatedResponse.body.pagination.previousOffset).to.equal(null);
      expect(paginatedResponse.body.pagination.totalItems).to.equal(2);
      expect(paginatedResponse.body.items).to.not.deep.include(createdField.values[0]);
      expect(paginatedResponse.body.items).to.be.an("array");
      expect(paginatedResponse.body.items.length).to.equal(2);
    });

    it("should return only size", async () => {
      const fieldBody = {
        name: "Will be deleted field",
        uiType: "input-dropdown-list-search",
        values: [
          {
            name: "Item 1",
          },
          {
            name: "Item 2",
          },
          {
            name: "Item 3",
          },
        ],
      };

      const createResponse = await Fields.create(fieldBody, 200);
      const fieldID = createResponse.body.ID;
      const { body: updatedField } = await Fields.getByID(fieldID, 200);

      const requestedBody = {
        listItemIDs: [updatedField.values[0].ID],
        isDeleted: true,
      };

      await Fields.updateListItemValuesStatus(updatedField.ID, requestedBody, 204);

      const countResponse = await Fields.getPaginatedItemsForAField(
        200,
        fieldID,
        0,
        // @ts-expect-error TS2345
        null,
        null,
        null,
        null,
        null,
        null,
        true,
      );

      expect(countResponse.body).to.deep.equal({ totalCount: 3, deactivateItemsCount: 1 });
    });
  });

  describe("GET /v3.0/fields/{fieldID}/values/{listItemID}", () => {
    it("should return correct list item by ID", async () => {
      const fieldBody = {
        name: "Will be deleted field 2",
        uiType: "input-dropdown-list",
        values: [
          {
            name: "Item 1",
          },
          {
            name: "Item 2",
          },
          {
            name: "Item 3",
          },
        ],
      };

      const createResponse = await Fields.create(fieldBody, 200);
      const fieldID = createResponse.body.ID;
      const { body: createdField } = await Fields.getByID(createResponse.body.ID, 200);
      expect(createdField.values.length).to.equal(3);
      expect(createdField.values[1].name).to.equal("Item 2");
      const listItemID = createdField.values[1].ID;

      // Should get second page
      const response = await Fields.getListItem(200, fieldID, listItemID);
      expect(response.body.ID).to.equal(listItemID);
      expect(response.body.name).to.equal("Item 2");
    });
  });

  describe("PUT /v3.0/fields/{fieldID}/values/{listItemID}", () => {
    it("should update a list item", async () => {
      // Field to test on
      const fieldBody = {
        name: "List Field",
        uiType: "input-dropdown-list",
        values: [
          {
            name: "Item 1",
            externalID: "I-1",
          },
          {
            name: "Item 2",
            externalID: "I-2",
          },
          {
            name: "Item 3",
            externalID: "I-3",
          },
        ],
      };

      // Create field to test on
      const {
        body: { ID: fieldID },
      } = await Fields.create(fieldBody, 200);
      let fieldResponse = await Fields.getByID(fieldID, 200);
      const [value1, value2, value3] = fieldResponse.body.values;

      // Updates
      const value1Update = { ...value1, name: "Item One" }; // update name
      const value2Update = { ...value2, externalID: "I-two" }; // update external ID
      const value3Update = { ...value3, name: "Item Three", externalID: "I-three" }; // update name and external ID

      // Make updates and check responses
      let updatedResponse = await Fields.updatedListItem(200, fieldID, value1.ID, value1Update);
      expect(updatedResponse.body).to.deep.equal(value1Update);

      updatedResponse = await Fields.updatedListItem(200, fieldID, value2.ID, value2Update);
      expect(updatedResponse.body).to.deep.equal(value2Update);

      updatedResponse = await Fields.updatedListItem(200, fieldID, value3.ID, value3Update);
      expect(updatedResponse.body).to.deep.equal(value3Update);

      // Get field and make sure updates were applied
      fieldResponse = await Fields.getByID(fieldID, 200);
      const { values } = fieldResponse.body;
      expect(values).to.deep.include(value1Update);
      expect(values).to.deep.include(value2Update);
      expect(values).to.deep.include(value3Update);
      expect(values.length).to.equal(3);
    });

    it("should not update an external ID or name if it would be a duplicate", async () => {
      // Field to test on
      const fieldBody = {
        name: "List Field",
        uiType: "input-dropdown-list",
        values: [
          {
            name: "Item 1",
            externalID: "I-1",
          },
          {
            name: "Item 2",
            externalID: "I-2",
          },
          {
            name: "Item 3",
            externalID: "I-3",
          },
        ],
      };

      // Create field to test on
      const {
        body: { ID: fieldID },
      } = await Fields.create(fieldBody, 200);
      let fieldResponse = await Fields.getByID(fieldID, 200);
      const [value1, value2, value3] = fieldResponse.body.values;

      // Updates
      const value1Update = { ...value1, name: "Item 3" }; // duplicate name
      const value2Update = { ...value2, externalID: "I-1" }; // duplicate external ID
      const value3Update = { ...value3, name: "Item 2", externalID: "I-1" }; // duplicate name and external ID

      // Make updates and check responses
      let updatedResponse = await Fields.updatedListItem(400, fieldID, value1.ID, value1Update);
      expect(updatedResponse.body.errorMessage).to.include("already exists");

      updatedResponse = await Fields.updatedListItem(400, fieldID, value2.ID, value2Update);
      expect(updatedResponse.body.errorMessage).to.include("already exists");

      updatedResponse = await Fields.updatedListItem(400, fieldID, value3.ID, value3Update);
      expect(updatedResponse.body.errorMessage).to.include("already exists");

      // Get field and make sure updates were not applied
      fieldResponse = await Fields.getByID(fieldID, 200);
      const { values } = fieldResponse.body;
      expect(values).to.not.deep.include(value1Update);
      expect(values).to.not.deep.include(value2Update);
      expect(values).to.not.deep.include(value3Update);
      expect(values.length).to.equal(3);
    });
  });

  describe("DELETE /v3.0/fields/{fieldID}/values/{listItemID}", () => {
    it("should soft delete list item by ID", async () => {
      const fieldBody = {
        name: "Will be deleted field 2",
        uiType: "input-dropdown-list",
        values: [
          {
            name: "Item 1",
          },
          {
            name: "Item 2",
          },
          {
            name: "Item 3",
          },
        ],
      };
      const createResponse = await Fields.create(fieldBody, 200);
      const fieldID = createResponse.body.ID;
      const { body: createdField } = await Fields.getByID(createResponse.body.ID, 200);
      expect(createdField.values.length).to.equal(3);
      expect(createdField.values[1].name).to.equal("Item 2");
      const listItemID = createdField.values[1].ID;

      await Fields.deleteListItemByID({ expectedStatusCode: 204, fieldID, listItemID });
      const { body: field } = await Fields.getByID(createResponse.body.ID, 200);
      expect(field.values.length).to.equal(3);
      const values = field.values.filter((value) => !value.isDeleted);
      expect(values.length).to.equal(2);
      expect(values[0].name).to.equal("Item 1");
      expect(values[1].name).to.equal("Item 3");
    });

    it("should hard delete list item by ID as CR using hardDelete query parameter", async () => {
      const fieldBody = {
        name: "Will be deleted field 3",
        uiType: "input-dropdown-list",
        values: [
          {
            name: "Item 1",
          },
          {
            name: "Item 2",
          },
          {
            name: "Item 3",
          },
        ],
      };
      const createResponse = await Fields.create(fieldBody, 200);
      const fieldID = createResponse.body.ID;
      const { body: createdField } = await Fields.getByID(createResponse.body.ID, 200);
      expect(createdField.values.length).to.equal(3);
      expect(createdField.values[1].name).to.equal("Item 2");
      const listItemID = createdField.values[1].ID;

      await Fields.deleteListItemByID({
        expectedStatusCode: 204,
        fieldID,
        listItemID,
        hardDelete: true,
      });
      const { body: field } = await Fields.getByID(createResponse.body.ID, 200);
      const { values } = field;
      expect(values.length).to.equal(2);
      expect(values[0].name).to.equal("Item 1");
      expect(values[1].name).to.equal("Item 3");
    });
  });

  describe("GET /v3.0/values/{listItemID}", () => {
    it("should return correct list item by item ID", async () => {
      const fieldBody = {
        name: "Get item by itemID",
        uiType: "input-dropdown-list",
        values: [
          {
            name: "Item 1",
          },
          {
            name: "Item 2",
          },
          {
            name: "Item 3",
          },
        ],
      };

      const { body: createResponse } = await Fields.create(fieldBody, 200);
      const { body: createdField } = await Fields.getByID(createResponse.ID, 200);
      expect(createdField.values.length).to.equal(3);
      expect(createdField.values[1].name).to.equal("Item 2");
      const listItemID = createdField.values[1].ID;

      // Should get second page
      const response = await Fields.getListItemByItemID(200, listItemID);
      expect(response.body.ID).to.equal(listItemID);
      expect(response.body.name).to.equal("Item 2");
    });

    it("should return error 'Missing required parameter'", async () => {
      // @ts-expect-error TS2345
      const response = await Fields.getListItemByItemID(400, undefined);
      expect(response.body.errorMessage).to.include("Missing required parameter");
      expect(response.body.errorMessage).to.include("listItemID");
    });
  });

  describe("POST /v3.0/fields/{fieldID}/values", () => {
    let testField: IField;

    beforeEach(async () => {
      const fieldBody = {
        name: "Coolest field for values, like ever",
        uiType: "input-dropdown-list-search",
      };

      const createResponse = await Fields.create(fieldBody, 200);
      const fieldID = createResponse.body.ID;
      const { body: createdField } = await Fields.getByID(fieldID, 200);
      testField = createdField;
    });

    it("Add list items into a list field", async () => {
      const valuesToCreate: any = {
        values: [
          {
            name: "Item 1",
          },
          {
            name: "Item 2",
          },
          {
            name: "Item 3",
          },
        ],
      };

      const { body: result } = await Fields.addListItemsValues(testField.ID, valuesToCreate, 200);
      expect(result.appliedChanges).to.be.an("array");
      expect(result.appliedChanges.length).to.equal(3);
      expect(result.notAppliedChanges).to.be.an("array");
      expect(result.notAppliedChanges.length).to.equal(0);
    });

    it("Should not add list items into a list field if values contain duplicate names", async () => {
      const valuesToCreate: any = {
        values: [
          {
            name: "Item 1",
          },
          {
            name: "item 1",
          },
          {
            name: "Item 2",
          },
        ],
      };

      const { body: result } = await Fields.addListItemsValues(testField.ID, valuesToCreate, 400);
      expect(result.errorMessage).to.include("List items duplicated");
    });

    it("Should not add list items into a list field if values contain duplicate external IDs", async () => {
      // Field to test on
      const valuesToCreate: any = {
        values: [
          {
            name: "Item 1",
            externalID: "external item 1",
          },
          {
            name: "item 2",
            externalID: "external item 2",
          },
          {
            name: "Item 3",
            externalID: "external item 2",
          },
        ],
      };

      // create field and check status
      const { body: result } = await Fields.addListItemsValues(testField.ID, valuesToCreate, 400);
      expect(result.errorMessage).to.include("List items duplicated");
    });

    it("Should add only those elements that do not contain duplicate names in the field", async () => {
      const fieldBody = {
        name: "Coolest field for values, like ever2",
        uiType: "input-dropdown-list-search",
        values: [
          {
            name: "Item 1",
          },
          {
            name: "Item 2",
          },
        ],
      };

      const createResponse = await Fields.create(fieldBody, 200);
      const { body: createdField } = await Fields.getByID(createResponse.body.ID, 200);
      testField = createdField;

      const valuesToCreate: any = {
        values: [
          {
            name: "ITEM 1",
          },
          {
            name: "item 2",
          },
          {
            name: "Item 3",
          },
        ],
      };

      const { body: result } = await Fields.addListItemsValues(testField.ID, valuesToCreate, 200);
      expect(result.appliedChanges).to.be.an("array");
      expect(result.appliedChanges.length).to.equal(1);
      expect(result.notAppliedChanges).to.be.an("array");
      expect(result.notAppliedChanges.length).to.equal(2);
    });

    it("Should add only those elements that do not contain duplicate external IDs in the field", async () => {
      // Field to test on
      const fieldBody = {
        name: "Coolest field for values, like ever2",
        uiType: "input-dropdown-list-search",
        values: [
          {
            name: "Item 1",
            externalID: "item-1",
          },
          {
            name: "Item 2",
            externalID: "ITEM-2",
          },
        ],
      };

      // create field
      const createResponse = await Fields.create(fieldBody, 200);
      const { body: createdField } = await Fields.getByID(createResponse.body.ID, 200);
      testField = createdField;

      // values to add
      const valuesToCreate: any = {
        values: [
          {
            name: "Item 3",
            externalID: "ITEM-2",
          },
          {
            name: "Item 4",
            externalID: "item-1",
          },
          {
            name: "Item 5",
            externalID: "item-3",
          },
        ],
      };

      // add values and check response
      const { body: result } = await Fields.addListItemsValues(testField.ID, valuesToCreate, 200);
      expect(result.appliedChanges).to.be.an("array");
      expect(result.appliedChanges.length).to.equal(1);
      expect(result.notAppliedChanges).to.be.an("array");
      expect(result.notAppliedChanges.length).to.equal(2);
    });
  });

  describe("PUT /v3.0/fields/{fieldID}/values", () => {
    it("Rename list item in a list field", async () => {
      const fieldBody = {
        name: "Coolest field, like ever",
        uiType: "input-dropdown-list-search",
        values: [
          {
            name: "Item 100",
          },
          {
            name: "Item 200",
          },
          {
            name: "Item 300",
          },
        ],
      };

      const createResponse = await Fields.create(fieldBody, 200);
      const fieldID = createResponse.body.ID;
      const { body: createdField } = await Fields.getByID(createResponse.body.ID, 200);
      const newName = "Item T-1000";
      const listItemID = createdField.values[0].ID;
      await Fields.renameListItemsValues(
        fieldID,
        {
          listItems: [{ ID: listItemID, name: newName }],
        },
        200,
      );

      // @ts-expect-error TS2345
      const { body: listItems } = await Fields.getPaginatedItemsForAField(200, fieldID, 10, null);
      expect(_.find(listItems.items, (item) => item.ID === listItemID).name === newName);
      const { body: updatedField } = await Fields.getByID(createResponse.body.ID, 200);
      expect(_.find(updatedField.values, (item) => item.ID === listItemID).name === newName);
    });

    it("Rename list item with changing case of letters", async () => {
      const fieldBody = {
        name: "Coolest field, like ever",
        uiType: "input-dropdown-list-search",
        values: [
          {
            name: "Item 100",
          },
          {
            name: "Item 200",
          },
          {
            name: "Item 300",
          },
        ],
      };

      const createResponse = await Fields.create(fieldBody, 200);
      const fieldID = createResponse.body.ID;
      const { body: createdField } = await Fields.getByID(createResponse.body.ID, 200);
      const newName = "ITEM 200";
      const listItemID = createdField.values[1].ID;
      await Fields.renameListItemsValues(
        fieldID,
        {
          listItems: [{ ID: listItemID, name: newName }],
        },
        200,
      );

      // @ts-expect-error TS2345
      const { body: listItems } = await Fields.getPaginatedItemsForAField(200, fieldID, 10, null);
      expect(_.find(listItems.items, (item) => item.ID === listItemID).name === newName);
      const { body: updatedField } = await Fields.getByID(createResponse.body.ID, 200);
      expect(_.find(updatedField.values, (item) => item.ID === listItemID).name === newName);
    });

    it("Rename many list items in a list field", async () => {
      const fieldBody = {
        name: "Coolest field, like ever",
        uiType: "input-dropdown-list-search",
        values: [
          {
            name: "Item 100",
          },
          {
            name: "Item 200",
          },
          {
            name: "Item 300",
          },
        ],
      };

      const createResponse = await Fields.create(fieldBody, 200);
      const fieldID = createResponse.body.ID;
      const { body: createdField } = await Fields.getByID(createResponse.body.ID, 200);

      const listItem1ID = createdField.values[0].ID;
      const listItem2ID = createdField.values[1].ID;
      const listItem3ID = createdField.values[2].ID;

      const newName1 = "Item T-1000";
      const newName2 = "Item T-2000";
      const newName3 = "Item T-3000";

      const changes = [
        { ID: listItem1ID, name: newName1 },
        { ID: listItem2ID, name: newName2 },
        { ID: listItem3ID, name: newName3 },
      ];
      await Fields.renameListItemsValues(fieldID, { listItems: changes }, 200);

      // @ts-expect-error TS2345
      const { body: listItems } = await Fields.getPaginatedItemsForAField(200, fieldID, 10, null);
      expect(_.find(listItems.items, (item) => item.ID === listItem1ID).name === newName1);
      expect(_.find(listItems.items, (item) => item.ID === listItem2ID).name === newName2);
      expect(_.find(listItems.items, (item) => item.ID === listItem3ID).name === newName3);

      const { body: updatedField } = await Fields.getByID(createResponse.body.ID, 200);

      expect(_.find(updatedField.values, (item) => item.ID === listItem1ID).name === newName1);
      expect(_.find(updatedField.values, (item) => item.ID === listItem2ID).name === newName2);
      expect(_.find(updatedField.values, (item) => item.ID === listItem3ID).name === newName3);
    });

    it("Should not apply changes to list items in a list field if changes contain duplicate names", async () => {
      const fieldBody = {
        name: "Coolest field, like ever",
        uiType: "input-dropdown-list-search",
        values: [
          {
            name: "Item 100",
          },
          {
            name: "Item 200",
          },
          {
            name: "Item 300",
          },
        ],
      };

      const createResponse = await Fields.create(fieldBody, 200);
      const fieldID = createResponse.body.ID;
      const { body: createdField } = await Fields.getByID(createResponse.body.ID, 200);

      const listItem1ID = createdField.values[0].ID;
      const listItem2ID = createdField.values[1].ID;
      const listItem3ID = createdField.values[2].ID;

      const newName1 = "Item T-1000";
      const newName2 = "Item T-1000";
      const newName3 = "Item T-3000";

      const changes = [
        { ID: listItem1ID, name: newName1 },
        { ID: listItem2ID, name: newName2 },
        { ID: listItem3ID, name: newName3 },
      ];
      const { body } = await Fields.renameListItemsValues(fieldID, { listItems: changes }, 400);
      expect(body.errorMessage).to.include("List items duplicated");
    });

    it("Should not apply changes to list items in a list field if changes contain duplicate external IDs", async () => {
      // Field to test on
      const fieldBody = {
        name: "Coolest field, like ever",
        uiType: "input-dropdown-list-search",
        values: [
          {
            name: "Item 100",
            externalID: "100",
          },
          {
            name: "Item 200",
            externalID: "200",
          },
          {
            name: "Item 300",
            externalID: "300",
          },
        ],
      };

      const createResponse = await Fields.create(fieldBody, 200);
      const fieldID = createResponse.body.ID;
      const { body: createdField } = await Fields.getByID(createResponse.body.ID, 200);

      const listItem1ID = createdField.values[0].ID;
      const listItem2ID = createdField.values[1].ID;
      const listItem3ID = createdField.values[2].ID;

      const changes = [
        { ID: listItem1ID, externalID: "1000" }, // conflict!
        { ID: listItem2ID, externalID: "1000" }, // conflict!
        { ID: listItem3ID, externalID: "3000" }, // ok
      ];
      const { body } = await Fields.renameListItemsValues(fieldID, { listItems: changes }, 400);
      expect(body.errorMessage).to.include("List items duplicated");
    });

    it("Should rename only those elements that do not contain duplicates in the field", async () => {
      const fieldBody = {
        name: "Coolest field, like ever",
        uiType: "input-dropdown-list-search",
        values: [
          {
            name: "Item 100",
          },
          {
            name: "Item 200",
          },
          {
            name: "Item 300",
          },
          {
            name: "Item 400",
          },
        ],
      };

      const createResponse = await Fields.create(fieldBody, 200);
      const fieldID = createResponse.body.ID;
      const { body: createdField } = await Fields.getByID(createResponse.body.ID, 200);

      const listItem1ID = createdField.values[0].ID;
      const listItem2ID = createdField.values[1].ID;
      const listItem3ID = createdField.values[2].ID;

      const newName1 = "ITEM 200";
      const newName2 = "Item 300";
      const newName3 = "Item T-3000";

      const changes = [
        { ID: listItem1ID, name: newName1 },
        { ID: listItem2ID, name: newName2 },
        { ID: listItem3ID, name: newName3 },
      ];
      const { body } = await Fields.renameListItemsValues(fieldID, { listItems: changes }, 200);

      // check applied changes from response
      expect(body.appliedChanges).to.be.an("array");
      expect(body.appliedChanges.length).to.equal(1);
      expect(body.appliedChanges).to.deep.include(changes[2]);
      // check notAppliedChanges
      expect(body.notAppliedChanges).to.be.an("array");
      expect(body.notAppliedChanges.length).to.equal(2);
      expect(body.notAppliedChanges[0].changes).to.deep.equal(changes[0]);
      expect(body.notAppliedChanges[0].reason).to.include("already exists");
      expect(body.notAppliedChanges[1].changes).to.deep.equal(changes[1]);
      expect(body.notAppliedChanges[1].reason).to.include("already exists");

      // @ts-expect-error TS2345
      const { body: listItems } = await Fields.getPaginatedItemsForAField(200, fieldID, 10, null);

      expect(
        _.find(listItems.items, (item) => item.ID === listItem1ID).name ===
          // @ts-expect-error TS2532
          fieldBody.values[0].name,
      );

      expect(
        _.find(listItems.items, (item) => item.ID === listItem2ID).name ===
          // @ts-expect-error TS2532
          fieldBody.values[1].name,
      );
      expect(_.find(listItems.items, (item) => item.ID === listItem3ID).name === newName3);

      const { body: updatedField } = await Fields.getByID(createResponse.body.ID, 200);

      expect(
        _.find(updatedField.values, (item) => item.ID === listItem1ID).name ===
          // @ts-expect-error TS2532
          fieldBody.values[0].name,
      );

      expect(
        _.find(updatedField.values, (item) => item.ID === listItem2ID).name ===
          // @ts-expect-error TS2532
          fieldBody.values[1].name,
      );
      expect(_.find(updatedField.values, (item) => item.ID === listItem3ID).name === newName3);
    });

    it("Should rename default value when the corresponding element is renamed", async () => {
      const fieldBody = {
        name: "Rename default value",
        uiType: "input-dropdown-list-search",
        defaultValue: "Item 100",
        values: [
          {
            name: "Item 100",
          },
          {
            name: "Item 200",
          },
          {
            name: "Item 300",
          },
        ],
      };

      const createResponse = await Fields.create(fieldBody, 200);
      const fieldID = createResponse.body.ID;
      const { body: createdField } = await Fields.getByID(createResponse.body.ID, 200);
      const newName = "Item T-1000";
      const listItemID = createdField.values[0].ID;
      await Fields.renameListItemsValues(
        fieldID,
        {
          listItems: [{ ID: listItemID, name: newName }],
        },
        200,
      );

      // @ts-expect-error TS2345
      const { body: listItems } = await Fields.getPaginatedItemsForAField(200, fieldID, 10, null);
      const renamedListItem = _.find(listItems.items, (item) => item.ID === listItemID);
      expect(renamedListItem.name).to.equal(newName);
      const { body: updatedField } = await Fields.getByID(createResponse.body.ID, 200);
      expect(_.find(updatedField.values, (item) => item.ID === listItemID).name === newName);
      expect(updatedField.defaultValue).to.equal(newName);
    });
  });

  describe("GET /v3.0/values", () => {
    it("Get items by field property", async () => {
      const fieldBody = {
        name: "Get item by field property",
        uiType: "input-dropdown-list",
        values: [
          {
            name: "1",
          },
          {
            name: "2",
          },
          {
            name: "3",
          },
          {
            name: "4",
          },
          {
            name: "5",
          },
        ],
      };
      const createResponse = await Fields.create(fieldBody, 200);
      const fieldID = createResponse.body.ID;
      const fieldProperty = `customFields.getItemByFieldProperty_${fieldID}`;
      const params = {
        limit: 4,
        fieldID,
        property: fieldProperty,
      };
      const firstPageListItems = await Fields.getListItemsByProperty(params, 200);
      expect(firstPageListItems.body.items.length).to.equal(4);
      expect(firstPageListItems.body.pagination.pages).to.equal(2);
      const { offset } = firstPageListItems.body.pagination;
      params["offset"] = offset;
      const secondPageListItems = await Fields.getListItemsByProperty(params, 200);
      expect(secondPageListItems.body.items.length).to.equal(1);
    });
    it("Should get the error with one offset segments", async () => {
      const fieldBody = {
        name: "Get item by field property",
        uiType: "input-dropdown-list",
        values: [
          {
            name: "1",
          },
          {
            name: "2",
          },
          {
            name: "3",
          },
          {
            name: "4",
          },
          {
            name: "5",
          },
        ],
      };
      const createResponse = await Fields.create(fieldBody, 200);
      const fieldID = createResponse.body.ID;
      const fieldProperty = `customFields.getItemByFieldProperty_${fieldID}`;
      const params = {
        limit: 4,
        fieldID,
        property: fieldProperty,
      };
      const firstPageListItems = await Fields.getListItemsByProperty(params, 200);
      expect(firstPageListItems.body.items.length).to.equal(4);
      expect(firstPageListItems.body.pagination.pages).to.equal(2);
      const { offset } = firstPageListItems.body.pagination;
      const [firstOffsetSegment] = offset?.split("|") || [];
      params["offset"] = firstOffsetSegment;
      const secondPageListItems = await Fields.getListItemsByProperty(params, 400);
      expect(secondPageListItems.body.errorMessage).to.equal(
        "Invalid request. Offset must contains at least 2 segments",
      );
    });
  });

  describe("DELETE /v3.0/fields", () => {
    it("DELETE fields", async () => {
      const fieldBody = {
        name: "Expense Type",
        uiType: FieldUIType.textField,
      };

      const newFieldResponse = await Fields.create(fieldBody, 200);
      const newFieldID = newFieldResponse.body.ID;

      await Fields.delete(newFieldID, 204);
      await Fields.getByID(newFieldID, 200);
      const resp2 = await Fields.getAll(200, null, null, "false");
      const fieldsArray: IField[] = resp2.body;
      fieldsArray.forEach((field) => {
        expect(field.ID).to.not.equal(newFieldID);
      });
    });

    it("a deactivated field should appear with name on an export form", async () => {
      const fieldBody = {
        name: "A dropdown 3",
        uiType: FieldUIType.list,
      };

      const { body: exportFormsBefore } = await Forms.getExportForms(200);

      const { body: newField } = await Fields.create(fieldBody, 200);

      const { body: exportForms } = await Forms.getExportForms(200, "true");

      exportForms.forEach((form) => {
        const oldFormState = exportFormsBefore.find(({ ID }) => ID === form.ID);
        expect(oldFormState.fields.some((field) => field.ID === newField.ID)).to.be.false;
        expect(form.fields.length).to.equal(oldFormState.fields.length + 1);
        expect(form.fields.some((field) => field.referenceID === newField.ID)).to.be.true;

        const newFormField = form.fields.find(({ referenceID }) => referenceID === newField.ID);
        expect(newFormField.name).to.equal(fieldBody.name);
      });

      await Fields.delete(newField.ID, 204);

      // The field should still be available in export forms
      const exportFormsAfterDeleteResponse = await Forms.getExportForms(200, "true");

      exportFormsAfterDeleteResponse.body.forEach((form) => {
        const newFormField = form.fields.find(({ referenceID }) => referenceID === newField.ID);
        expect(newFormField.name).to.equal(fieldBody.name);
      });
    });
  });

  describe("PUT /v3.0/fields/{fieldID}", () => {
    it("should update a field", async () => {
      const fieldBody = {
        name: "Notes field",
        uiType: FieldUIType.textField,
      };

      const newFieldResponse = await Fields.create(fieldBody, 200);

      const updateBody: any = {
        name: "Just Notes",
      };
      await Fields.update(newFieldResponse.body.ID, updateBody, 204);

      const updatedFieldBody = await Fields.getByID(newFieldResponse.body.ID, 200);

      expect(updatedFieldBody.body.description).to.equal(updateBody.description);

      const bodyWithCROnlyUpdate: any = {
        name: "Just Notes",
        property: "Property",
        uiType: FieldUIType.numericField,
      };
      await Fields.update(newFieldResponse.body.ID, bodyWithCROnlyUpdate, 204);

      const updatedFieldCROnlyProperties = await Fields.getByID(newFieldResponse.body.ID, 200);

      expect(updatedFieldCROnlyProperties.body.property).to.not.equal(
        bodyWithCROnlyUpdate.property,
      );

      const badBody: any = {
        name: "Just Notes",
        uiType: FieldUIType.numericField,
        creatorID: "John",
      };
      await Fields.update(newFieldResponse.body.ID, badBody, 400);
    });

    it("Elastic on:should update 'values' properties of field", async () => {
      const fieldBody = {
        defaultValue: "mi",
        values: [{ name: "mi" }, { name: "km" }],
        name: "Distance Units",
        uiType: FieldUIType.list,
      };
      const { body: createdField } = await Fields.create(fieldBody, 200);

      const updateBody: any = {
        values: [{ name: "ft" }, { name: "yd" }, { name: "mi" }],
      };
      const { body: result } = await Fields.addListItemsValues(createdField.ID, updateBody, 200);
      expect(result.appliedChanges).to.be.an("array");
      expect(result.appliedChanges.length).to.equal(2);
      expect(result.notAppliedChanges).to.be.an("array");
      expect(result.notAppliedChanges.length).to.equal(1);
      expect(result.notAppliedChanges[0].reason).to.include("Duplicated.");
      expect(result.notAppliedChanges[0].reason).to.include(
        `Item with name '${updateBody.values[2].name}' already exists.`,
      );

      const { body: updatedField } = await Fields.getByID(createdField.ID, 200);

      expect(updatedField).to.exist;
      expect(updatedField.property).to.be.equal(
        `customFields.${_.camelCase(fieldBody.name)}_${createdField.ID}`,
      );
      expect(updatedField.values.length).to.equal(4);

      await Fields.delete(updatedField.ID, 204);
    });

    it("should update 'defaultValue' properties of field", async () => {
      const fieldBody = {
        defaultValue: "mi",
        values: [{ name: "mi" }, { name: "km" }],
        name: "Distance Units",
        uiType: FieldUIType.list,
      };
      const { body: createdField } = await Fields.create(fieldBody, 200);

      const updateBody: any = {
        defaultValue: "km",
      };
      await Fields.update(createdField.ID, updateBody, 204);

      const { body: updatedField } = await Fields.getByID(createdField.ID, 200);

      expect(updatedField).to.exist;
      expect(updatedField.property).to.be.equal(
        `customFields.${_.camelCase(fieldBody.name)}_${createdField.ID}`,
      );
      expect(updatedField.defaultValue).to.be.equal(updateBody.defaultValue);

      await Fields.delete(updatedField.ID, 204);
    });

    it("should delete 'defaultValue' properties of field", async () => {
      const fieldBody = {
        defaultValue: "mi",
        values: [{ name: "mi" }, { name: "km" }],
        name: "Distance Units",
        uiType: FieldUIType.list,
      };
      const { body: createdField } = await Fields.create(fieldBody, 200);

      const updateBody: any = {
        defaultValue: null,
      };
      await Fields.update(createdField.ID, updateBody, 204);

      const { body: updatedField } = await Fields.getByID(createdField.ID, 200);

      expect(updatedField).to.exist;
      expect(updatedField.property).to.be.equal(
        `customFields.${_.camelCase(fieldBody.name)}_${createdField.ID}`,
      );
      expect(updatedField).to.not.have.property("defaultValue");

      await Fields.delete(updatedField.ID, 204);
    });

    it('should update "canBeUsedOn" property of field, turn on mapping rules', async () => {
      const fieldBody = {
        name: "Field list",
        uiType: FieldUIType.list,
      };
      const { body: createdField } = await Fields.create(fieldBody, 200);

      const updateBody: any = {
        useMultiSetMap: true,
      };
      await Fields.update(createdField.ID, updateBody, 204);

      const { body: updatedField } = await Fields.getByID(createdField.ID, 200);
      expect(updatedField).to.exist;
      expect(updatedField.canBeUsedOn).to.be.an("array");
      expect(updatedField.canBeUsedOn).to.include(CanBeUsedOnType.Export);
      expect(updatedField.canBeUsedOn).to.not.include(CanBeUsedOnType.ApprovalRule);
      expect(updatedField.canBeUsedOn).to.not.include(CanBeUsedOnType.VisibilityRule);
      expect(updatedField.canBeUsedOn).to.not.include(CanBeUsedOnType.ExpenseDetails);
      expect(updatedField.canBeUsedOn).to.not.include(CanBeUsedOnType.SearchCriteria);
      expect(updatedField.canBeUsedOn).to.not.include(CanBeUsedOnType.Insights);
      expect(updatedField.canBeUsedOn).to.not.include(CanBeUsedOnType.MappingConfiguration);

      await Fields.delete(updatedField.ID, 204);
    });

    it('should update "canBeUsedOn" property of field, turn off mapping rules', async () => {
      const fieldBody = {
        name: "Field list",
        uiType: FieldUIType.list,
      };
      const { body: createdField } = await Fields.create(fieldBody, 200);

      const updateBody: any = {
        useMultiSetMap: false,
      };
      await Fields.update(createdField.ID, updateBody, 204);

      const { body: updatedField } = await Fields.getByID(createdField.ID, 200);
      expect(updatedField).to.exist;
      expect(updatedField.canBeUsedOn).to.be.an("array");
      expect(updatedField.canBeUsedOn).to.include(CanBeUsedOnType.Export);
      expect(updatedField.canBeUsedOn).to.include(CanBeUsedOnType.ExpenseDetails);
      expect(updatedField.canBeUsedOn).to.include(CanBeUsedOnType.ApprovalRule);
      expect(updatedField.canBeUsedOn).to.include(CanBeUsedOnType.VisibilityRule);
      expect(updatedField.canBeUsedOn).to.include(CanBeUsedOnType.SearchCriteria);
      expect(updatedField.canBeUsedOn).to.include(CanBeUsedOnType.Insights);
      expect(updatedField.canBeUsedOn).to.include(CanBeUsedOnType.MappingConfiguration);

      await Fields.delete(updatedField.ID, 204);
    });
  });

  describe("PUT /v3.0/fields/{fieldID}/values/status", () => {
    let testField: IField;

    beforeEach(async () => {
      const fieldBody = {
        values: [{ name: "Item 1" }, { name: "Item 2" }, { name: "Item 3" }],
        name: "Test updating status of list item",
        uiType: FieldUIType.list,
      };
      const { body: createdField } = await Fields.create(fieldBody, 200);
      const { body: updatedField } = await Fields.getByID(createdField.ID, 200);
      testField = updatedField;

      // @ts-expect-error TS18048
      expect(testField.values[0].isDeleted).to.equal(false);

      // @ts-expect-error TS18048
      expect(testField.values[1].isDeleted).to.equal(false);

      // @ts-expect-error TS18048
      expect(testField.values[2].isDeleted).to.equal(false);
    });

    it("should allow to update status of list items", async () => {
      const requestedBody = {
        // @ts-expect-error TS18048
        listItemIDs: [testField.values[0].ID, testField.values[2].ID],
        isDeleted: true,
      };
      await Fields.updateListItemValuesStatus(testField.ID, requestedBody, 204);
      let updatedResponse = await Fields.getByID(testField.ID, 200);
      testField = updatedResponse.body;

      // @ts-expect-error TS18048
      expect(testField.values[0].isDeleted).to.equal(true);

      // @ts-expect-error TS18048
      expect(testField.values[1].isDeleted).to.equal(false);

      // @ts-expect-error TS18048
      expect(testField.values[2].isDeleted).to.equal(true);

      await Fields.updateListItemValuesStatus(
        testField.ID,
        {
          // @ts-expect-error TS18048
          listItemIDs: [testField.values[1].ID],
          isDeleted: true,
        },
        204,
      );
      updatedResponse = await Fields.getByID(testField.ID, 200);
      testField = updatedResponse.body;

      // @ts-expect-error TS18048
      expect(testField.values[0].isDeleted).to.equal(true);

      // @ts-expect-error TS18048
      expect(testField.values[1].isDeleted).to.equal(true);

      // @ts-expect-error TS18048
      expect(testField.values[2].isDeleted).to.equal(true);

      await Fields.updateListItemValuesStatus(
        testField.ID,
        {
          // @ts-expect-error TS18048
          listItemIDs: [testField.values[0].ID, testField.values[1].ID, testField.values[2].ID],
          isDeleted: true,
        },
        204,
      );
      updatedResponse = await Fields.getByID(testField.ID, 200);
      testField = updatedResponse.body;

      // @ts-expect-error TS18048
      expect(testField.values[0].isDeleted).to.equal(true);

      // @ts-expect-error TS18048
      expect(testField.values[1].isDeleted).to.equal(true);

      // @ts-expect-error TS18048
      expect(testField.values[2].isDeleted).to.equal(true);

      await Fields.updateListItemValuesStatus(
        testField.ID,
        {
          // @ts-expect-error TS18048
          listItemIDs: [testField.values[0].ID, testField.values[1].ID, testField.values[2].ID],
          isDeleted: false,
        },
        204,
      );
      updatedResponse = await Fields.getByID(testField.ID, 200);
      testField = updatedResponse.body;

      // @ts-expect-error TS18048
      expect(testField.values[0].isDeleted).to.equal(false);

      // @ts-expect-error TS18048
      expect(testField.values[1].isDeleted).to.equal(false);

      // @ts-expect-error TS18048
      expect(testField.values[2].isDeleted).to.equal(false);
    });

    it("should not allow to update isDeleted property of list items with invalid body", async () => {
      const requestedBody = {
        // @ts-expect-error TS18048
        listItemIDs: [testField.values[0].ID, testField.values[2].ID],
      };
      await Fields.updateListItemValuesStatus(testField.ID, requestedBody, 400);
      await Fields.updateListItemValuesStatus(
        testField.ID,
        { listItemIDs: [], isDeleted: false },
        400,
      );
      await Fields.updateListItemValuesStatus(testField.ID, { isDeleted: false }, 400);
    });
  });
});
