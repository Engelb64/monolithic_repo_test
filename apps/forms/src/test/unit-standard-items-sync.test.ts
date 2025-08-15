import * as _ from "lodash";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { BookingType, FormFieldItemType } from "@core/center-sdk";
import { Utils } from "@core/common";
import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

import { Fields } from "../Fields";
import { Sections } from "../Sections";
import { CanBeUsedOnType, Snapshots, standardItemsOrgID } from "../Snapshots";
import { bookingSection as standardBookingSection } from "../standard-items/bookingSection";
import { generalExpenseForm as standardGeneralExpenseForm } from "../standard-items/generalExpenseForm";
import {
  fieldPropertiesToInclude,
  StandardItemsSync,
  travelSectionsForms,
} from "../standardItemsSync";
import { SectionName, type ISection, type ISectionRecord } from "../Types";
import { ctx, Forms, Utils as FormsUtils, setup } from "./setup-unit-tests";
import { TestUtils } from "./utils";

const generalExpenseFormName = standardGeneralExpenseForm.name;

describe("Utils tests", function () {
  beforeAll(setup);

  describe("POST /v3.0/utils/standard-items", function () {
    it("should sync standard fields, messages and actions", async function () {
      const fieldsToCreate = [
        "fields.travel.travelerID",
        "fields.travel.booking.type",
        "fields.travel.booking.allowedTypes",
        "fields.travel.booking.platform",
        "fields.reimbursement.status",
      ];

      const messagesToCreate = ["message.travel.waitForL2Airfare"];
      const actionsToCreate = ["action.travel.isBooking"];
      const itemsToCreate = [...fieldsToCreate, ...messagesToCreate, ...actionsToCreate];

      // Since we are auto-creating snapshots, we need to delete some fields beforehand
      await FormsUtils.hardDeleteRecordsByProperty(itemsToCreate, standardItemsOrgID);

      const itemsToSyncBody = {
        fields: fieldsToCreate,
        actions: actionsToCreate,
        messages: messagesToCreate,
      };

      const resp = await FormsUtils.syncStandardItems(itemsToSyncBody, 200);
      const syncedItems: any = resp.body;
      expect(syncedItems.fields.created).to.be.an("array");
      expect(syncedItems.fields.created.length).to.equal(itemsToSyncBody.fields.length);

      expect(syncedItems.actions.created).to.be.an("array");
      expect(syncedItems.actions.created.length).to.equal(itemsToSyncBody.actions.length);

      expect(syncedItems.messages.created).to.be.an("array");
      expect(syncedItems.messages.created.length).to.equal(itemsToSyncBody.messages.length);

      const syncedItemsArray: any[] = [
        ...syncedItems.fields.created,
        ...syncedItems.actions.created,
        ...syncedItems.messages.created,
      ];
      // Check items existence by ID
      for (const item of syncedItemsArray) {
        const fields = await Snapshots.getItemsBy({ itemID: item.ID, ctx });

        // @ts-expect-error TS2532
        expect(fields[0].ID).to.equal(item.ID);
        expect(fields.length).to.equal(1);
      }
    });

    it("should fail sync on non-existing properties", async function () {
      const itemsToSyncBody = {
        fields: ["non-existingField"],
        actions: ["non-existingAction"],
        messages: ["non-existingMessage"],
      };

      const resp = await FormsUtils.syncStandardItems(itemsToSyncBody, 200);
      const syncedItems: any = resp.body;

      expect(syncedItems.actions.failed.length).to.equal(1);
      expect(syncedItems.actions.failed[0]).to.equal(itemsToSyncBody.actions[0]);
      expect(syncedItems.fields.failed.length).to.equal(1);
      expect(syncedItems.fields.failed[0]).to.equal(itemsToSyncBody.fields[0]);
      expect(syncedItems.messages.failed.length).to.equal(1);
      expect(syncedItems.messages.failed[0]).to.equal(itemsToSyncBody.messages[0]);
    });

    it("should be able to sync only one kind of item", async function () {
      const messagesToCreate = ["message.travel.waitForL2Airfare"];

      // Since we are auto-creating snapshots, we need to delete some fields beforehand
      await FormsUtils.hardDeleteRecordsByProperty(messagesToCreate, standardItemsOrgID);

      const itemsToSyncBody = {
        messages: messagesToCreate,
      };

      const resp = await FormsUtils.syncStandardItems(itemsToSyncBody, 200);

      const syncedItems: any = resp.body;

      expect(syncedItems.messages.created).to.be.an("array");
      expect(syncedItems.messages.created.length).to.equal(itemsToSyncBody.messages.length);

      expect(syncedItems.actions).to.not.exist;
      expect(syncedItems.fields).to.not.exist;

      // Check items existence by ID
      for (const item of syncedItems.messages.created) {
        const fields = await Snapshots.getItemsBy({ itemID: item.ID, ctx });

        // @ts-expect-error TS2532
        expect(fields[0].ID).to.equal(item.ID);
        expect(fields.length).to.equal(1);
      }
    });

    it("should create only one record with the same ID", async function () {
      const messagesToCreate = ["message.travel.waitForL2Airfare"];
      const actionsToCreate = ["action.travel.isBooking"];
      const fieldsToCreate = ["fields.travel.booking.type"];

      // Since we are auto-creating snapshots, we need to delete some fields beforehand
      await FormsUtils.hardDeleteRecordsByProperty(
        [...fieldsToCreate, ...messagesToCreate, ...actionsToCreate],
        standardItemsOrgID,
      );

      const itemsToSyncBody = {
        fields: fieldsToCreate,
        actions: actionsToCreate,
        messages: messagesToCreate,
      };

      const resp = await FormsUtils.syncStandardItems(itemsToSyncBody, 200);
      const syncedItems: any = resp.body;

      expect(syncedItems.messages.created).to.be.an("array");
      expect(syncedItems.messages.created.length).to.equal(itemsToSyncBody.messages.length);

      // Check items existence by ID
      const syncedItemsArray: any[] = [
        ...syncedItems.fields.created,
        ...syncedItems.actions.created,
        ...syncedItems.messages.created,
      ];
      for (const item of syncedItemsArray) {
        const fields = await Snapshots.getItemsBy({ itemID: item.ID, ctx });

        // @ts-expect-error TS2532
        expect(fields[0].ID).to.equal(item.ID);
        expect(fields.length).to.equal(1);
      }

      const resp1 = await FormsUtils.syncStandardItems(itemsToSyncBody, 200);
      const updatedItems = resp1.body;

      // Check items existence by ID
      const createdItemsArray: any[] = [
        ...syncedItems.fields.created,
        ...syncedItems.actions.created,
        ...syncedItems.messages.created,
      ];
      for (const item of createdItemsArray) {
        const fields = await Snapshots.getItemsBy({ itemID: item.ID, ctx });

        // @ts-expect-error TS2532
        expect(fields[0].ID).to.equal(item.ID);
        expect(
          fields.length,
          `Item should be unique: ${JSON.stringify(fields[0], null, 2)}`,
        ).to.equal(1);
      }

      const updatedItemsArray: any[] = [
        ...updatedItems.fields.updated,
        ...updatedItems.actions.updated,
        ...updatedItems.messages.updated,
      ];
      for (const item of updatedItemsArray) {
        const fields = await Snapshots.getItemsBy({ itemID: item.ID, ctx });
        // @ts-expect-error TS2532
        expect(fields[0].ID).to.equal(item.ID);
        expect(
          fields.length,
          `Item should be unique: ${JSON.stringify(fields[0], null, 2)}`,
        ).to.equal(1);
      }
    });

    it("should be able to support multiple standard org IDs", async function () {
      // Sync some items to the standard org 0000
      const messagesToCreate = ["message.travel.waitForL2Airfare"];
      const actionsToCreate = ["action.travel.isBooking"];
      const fieldsToCreate = ["fields.travel.booking.type"];

      const itemsToCreate = [...fieldsToCreate, ...messagesToCreate, ...actionsToCreate];
      // Since we are auto-creating snapshots, we need to delete some fields beforehand
      await FormsUtils.hardDeleteRecordsByProperty(itemsToCreate, standardItemsOrgID);

      const itemsToSyncBody = {
        fields: fieldsToCreate,
        actions: actionsToCreate,
        messages: messagesToCreate,
      };

      await FormsUtils.syncStandardItems(itemsToSyncBody, 200);

      // Sync some items to the standard org 00001
      const newStandardOrgID = "0001";
      const resp = await FormsUtils.syncStandardItems(itemsToSyncBody, 200, newStandardOrgID);
      const syncedItemsTo0001Org: any = resp.body;

      // Check items existence by ID
      const createdItemsArray: any[] = [
        ...syncedItemsTo0001Org.fields.created,
        ...syncedItemsTo0001Org.actions.created,
        ...syncedItemsTo0001Org.messages.created,
      ];

      expect(createdItemsArray.length).to.equal(itemsToCreate.length);
      for (const item of createdItemsArray) {
        const fields = await Snapshots.getItemsBy({
          itemID: item.ID,
          ctx,
          // @ts-expect-error TS2345
          status: null,
          standardOrgID: newStandardOrgID,
        });

        // @ts-expect-error TS2532
        expect(fields[0].ID).to.equal(item.ID);
        expect(
          fields.length,
          `Item should be unique: ${JSON.stringify(fields[0], null, 2)}`,
        ).to.equal(1);
      }
    });
  });
});

describe("Syncing standard sections", function () {
  beforeAll(setup);

  let orgBookingSection;
  beforeEach(async function () {
    vi.restoreAllMocks();

    const orgSections = await StandardItemsSync.getSections(ctx.user.orgID, ctx);
    const tempOrgBookingSection = orgSections.find(
      (section) => section.name === SectionName.BOOKING,
    ) as ISection;

    // Re-syncing with default section
    await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: standardBookingSection,
      existingOrgSectionOrForm: tempOrgBookingSection,
      orgSections: [],
      orgID: ctx.user.orgID,
      dryRun: false,
    });
    const orgSectionsAfter = await StandardItemsSync.getSections(ctx.user.orgID, ctx);
    orgBookingSection = orgSectionsAfter.find((section) => section.name === SectionName.BOOKING);
  });

  it("should get standard org sections, make sure they get created in a new org", async function () {
    const newOrgID = Utils.newID();

    // Getting sections will always succeed because we substitute own org sections with standard org sections
    const orgItemsBeforeSync = await Snapshots.getAllBy({
      orgID: newOrgID,
      includeDeletedFields: true,
      includeCenterManagedFields: true,
      ctx,
    });
    const orgSectionsBeforeSync = orgItemsBeforeSync[
      FormFieldItemType.SECTION
    ] as unknown as ISectionRecord[];

    // Make sure there are no sections in the new org
    expect(orgSectionsBeforeSync.filter((section) => section.orgID === newOrgID).length).to.equal(
      0,
    );

    const response = await FormsUtils.syncStandardFormsAndSections(200, newOrgID);

    // Make sure there are sections in the response, minus GE form
    expect(response.body.createdSections.length).to.equal(travelSectionsForms.length - 1);
    const orgItemsAfterSync = await Snapshots.getAllBy({
      orgID: newOrgID,
      includeDeletedFields: true,
      includeCenterManagedFields: true,
      ctx,
    });

    // @ts-expect-error TS2532
    const orgSectionsAfterSync = orgItemsAfterSync[FormFieldItemType.SECTION].filter(
      (section) => section.orgID === newOrgID,
    ) as unknown as ISectionRecord[];

    // @ts-expect-error TS2532
    for (const field of orgSectionsAfterSync[0].fields) {
      // Make sure the field is in the standard org
      expect(field.name).to.not.exist;
      expect(field.property).to.not.exist;
    }

    // Make sure there are sections in the new org, minus GE form
    expect(orgSectionsAfterSync.length).to.equal(travelSectionsForms.length - 1);

    const responseNoUpdates = await FormsUtils.syncStandardFormsAndSections(200, newOrgID);
    expect(responseNoUpdates.body).to.deep.equal({ dryRun: false });
  });

  it("should update org booking section properties if it is out of date with standard items booking section properties", async function () {
    const updatedStandardSection = _.cloneDeep(standardBookingSection);
    const updatedOrgSection = _.cloneDeep(orgBookingSection);
    updatedStandardSection.description = "BooBoking Section Updated";
    updatedStandardSection.lockedFields = [];
    updatedOrgSection.isCenterManaged = false;
    await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: updatedStandardSection,
      existingOrgSectionOrForm: updatedOrgSection,
      orgSections: [],
      orgID: ctx.user.orgID,
      dryRun: false,
    });

    const sections = await Sections.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: true,
      showCenterManagedFields: true,
      standardSectionsSync: false,
      ignoreStandardItems: false,
    });
    const orgSection = sections.find(
      (section) => section.description === updatedStandardSection.description,
    );
    expect(orgSection).to.exist;

    // @ts-expect-error TS18048
    expect(orgSection.isCenterManaged).to.equal(true);
  });

  it("should update org section fields if it is out of date with standard items form fields", async function () {
    const updatedStandardSection = _.cloneDeep(standardBookingSection);
    const newCondition = {
      operator: ConditionOperator.INCLUDES,
      property: "toggles",
      value: "forms.travel.newConditionCheck",
    };
    _.set(updatedStandardSection, "fields[0].rules[0].conditions", [newCondition]);
    await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: updatedStandardSection,
      existingOrgSectionOrForm: orgBookingSection,
      orgSections: [],
      orgID: ctx.user.orgID,
      dryRun: false,
    });

    // updated field should have new condition

    // @ts-expect-error TS2345
    const section = await Sections.getByID(ctx, updatedStandardSection.ID);

    // @ts-expect-error TS18048
    const [updatedField] = section.fields;
    // const updates = Object.values(section.fields[0])[0];

    expect(updatedField.rules[0].conditions).to.deep.include(newCondition);

    // unchanged field should have the same value in update
    TestUtils.compareSectionFields(section, updatedStandardSection);
  });

  it("should update org section fields if field does not exist in org section but does exist on standard org", async function () {
    const [newField] = await Fields.getByProperty("0000", "fields.travel.isTrip", ctx);

    const updatedStandardSection = _.cloneDeep(standardBookingSection);

    // @ts-expect-error TS18048
    updatedStandardSection.fields.push({ ...newField, isRequired: false, isVisible: false });

    const sectionBeforeUpdate = await Sections.getByID(ctx, orgBookingSection.ID);
    await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: updatedStandardSection,
      existingOrgSectionOrForm: orgBookingSection,
      orgSections: [],
      orgID: ctx.user.orgID,
      dryRun: false,
    });

    // Actually checking section in DB
    const section = await Sections.getByID(ctx, orgBookingSection.ID);

    // @ts-expect-error TS18048
    expect(section.fields).to.have.length(sectionBeforeUpdate.fields.length + 1);

    // unchanged field should have the same value in update
    TestUtils.compareSectionFields(section, updatedStandardSection, newField);
  });

  it("should update org section fields if section field does not exist in org section but does exist on standard org", async function () {
    const newSection = {
      name: "TEST",
      type: FormFieldItemType.SECTION,
      ID: Utils.newID(),
      property: "fields.travel.booking.test",
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [
        {
          conditions: [
            {
              property: "fields.travel.booking.type",
              value: BookingType.airfare,
              operator: ConditionOperator.EQ,
            },
          ],
          if: LogicalOperator.All,
          actions: [
            {
              property: "isVisible",
              value: true,
              operator: "set",
            },
          ],
        },
      ],
    };

    const getFields = vi.spyOn(StandardItemsSync, "getSections");
    // @ts-expect-error TS18048
    getFields.mockImplementationOnce(() => {
      return [newSection];
    });

    const updatedStandardSection = _.cloneDeep(standardBookingSection);

    // @ts-expect-error TS18048
    updatedStandardSection.fields.push(newSection);

    await Sections.getByID(ctx, orgBookingSection.ID);

    await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: updatedStandardSection,
      existingOrgSectionOrForm: orgBookingSection,
      orgSections: [],
      orgID: ctx.user.orgID,
      dryRun: false,
    });

    // unchanged field should have the same value in update
    // Actually checking section in DB
    const section = await Sections.getByID(ctx, orgBookingSection.ID);
    TestUtils.compareSectionFields(section, updatedStandardSection, newSection);
  });

  it("should reorder org section fields if it is out of date with the order in standard items form fields", async function () {
    // @ts-expect-error TS18048
    vi.spyOn(Fields, "getByID").mockImplementation([]);
    const updatedStandardSection = _.cloneDeep(standardBookingSection);

    // @ts-expect-error TS18048
    const [originalIndex0, originalIndex1] = standardBookingSection.fields;

    updatedStandardSection.fields = [originalIndex1, originalIndex0];
    const response = await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: updatedStandardSection,
      existingOrgSectionOrForm: orgBookingSection,
      orgSections: [],
      orgID: ctx.user.orgID,
      dryRun: false,
    });

    expect(response.updates.updatedSectionOrFormFields).to.have.length(2);

    // should reverse the order to match order of standard fields

    // @ts-expect-error TS18048
    let j = response.updates.updatedSectionOrFormFields.length;

    // @ts-expect-error TS18048
    for (const updatedField of response.updates.updatedSectionOrFormFields) {
      const [responseField] = Object.values(updatedField);

      const mockField = updatedStandardSection.fields[j];

      // @ts-expect-error TS18048
      if (fieldPropertiesToInclude.includes(responseField.property)) {
        // @ts-expect-error TS18048
        expect(responseField.property).to.equal(mockField.property);
      }
      j--;
    }
  });

  it("should not update org section fields if the only difference is missing fields - should show warning instead", async function () {
    const updatedStandardSection = _.cloneDeep(standardBookingSection);
    const mockField = {
      name: "New Field",
      property: "fields.travel.booking.newField",
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [],
    };

    // @ts-expect-error TS18048
    const lastFieldIndex = updatedStandardSection.fields.length - 1;

    // @ts-expect-error TS18048
    const originalLastField = { ...updatedStandardSection.fields[lastFieldIndex] };

    // @ts-expect-error TS18048
    updatedStandardSection.fields[lastFieldIndex] = mockField;

    // @ts-expect-error TS18048
    updatedStandardSection.fields[lastFieldIndex + 1] = originalLastField;

    const response = await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: updatedStandardSection,
      existingOrgSectionOrForm: orgBookingSection,
      orgSections: [],
      orgID: ctx.user.orgID,
      dryRun: false,
    });

    expect(response.updates).to.deep.equal({});
    expect(response.warnings).to.have.length(1);
    expect(response.warnings).to.include(
      "Could not find org section or standard org field for fields.travel.booking.newField. Please run sync standard fields in org first or add manually",
    );
  });

  it("should not update locked fields when standard items and org locked fields are the same", async function () {
    const getExpenseFieldByID = vi.spyOn(Fields, "getByProperty");

    getExpenseFieldByID
      .mockImplementationOnce(() =>
        // @ts-expect-error TS18048
        Promise.resolve([{ ID: "123", property: "fields.travel.booking.type" }]),
      )
      .mockImplementationOnce(() =>
        // @ts-expect-error TS18048
        Promise.resolve([{ ID: "456", property: "fields.travel.booking.platform" }]),
      );

    const updatedStandardSection = _.cloneDeep(standardBookingSection);
    const updatedorgBookingSection = _.cloneDeep(orgBookingSection);
    updatedStandardSection.lockedFields = [
      "fields.travel.booking.type",
      "fields.travel.booking.platform",
    ];
    updatedorgBookingSection.lockedFields = ["123", "456"];

    const response = await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: updatedStandardSection,
      existingOrgSectionOrForm: updatedorgBookingSection,
      orgSections: [],
      orgID: standardItemsOrgID,
      dryRun: false,
    });

    expect(response.updates).to.deep.equal({});
  });

  it("should update locked fields when there is a difference between standard items and org locked fields", async function () {
    const getExpenseFieldsByProperty = vi.spyOn(Fields, "getByProperty");
    const bookingTypeField = { ID: "123", property: "fields.travel.booking.type" };
    const bookingPlatformField = { ID: "456", property: "fields.travel.booking.platform" };
    const bookingHotelField = { ID: "890", property: "fields.travel.booking.hotel" };

    getExpenseFieldsByProperty
      .mockImplementationOnce(() =>
        // @ts-expect-error TS18048
        Promise.resolve([bookingTypeField]),
      )
      .mockImplementationOnce(() =>
        // @ts-expect-error TS18048
        Promise.resolve([bookingPlatformField]),
      )
      .mockImplementationOnce(() =>
        // @ts-expect-error TS18048
        Promise.resolve([bookingHotelField]),
      );

    const updatedStandardSection = _.cloneDeep(standardBookingSection);
    const updatedorgBookingSection = _.cloneDeep(orgBookingSection);
    updatedStandardSection.lockedFields = [
      bookingTypeField.property,
      bookingPlatformField.property,
    ];
    updatedorgBookingSection.lockedFields = [
      bookingTypeField.ID,
      bookingPlatformField.ID,
      bookingHotelField.ID,
    ];

    const response = await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: updatedStandardSection,
      existingOrgSectionOrForm: updatedorgBookingSection,
      orgSections: [],
      orgID: standardItemsOrgID,
      dryRun: false,
    });

    // @ts-expect-error TS18048
    expect(response.updates.lockedFields.length).to.equal(2);
    expect(response.updates.lockedFields).to.deep.equal([
      bookingTypeField.ID,
      bookingPlatformField.ID,
    ]);
  });

  it("should not update sections if there is not difference in standard sections and org sections", async function () {
    // @ts-expect-error TS18048
    vi.spyOn(Fields, "getByID").mockImplementation(() => Promise.resolve([]));
    const response = await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: standardBookingSection,
      existingOrgSectionOrForm: orgBookingSection,
      orgSections: [],
      orgID: ctx.user.orgID,
      dryRun: false,
    });
    expect(response.updates).to.be.empty;
  });
});

describe("Syncing standard forms", function () {
  beforeAll(setup);

  let orgGEForm;
  beforeEach(async function () {
    vi.resetAllMocks(); // remove any existing spies or stubs

    const orgForms = await Snapshots.getAllBy({
      orgID: ctx.user.orgID,
      includeDeletedFields: true,
      includeCenterManagedFields: true,
      ctx,
    });

    // @ts-expect-error TS2532
    const tempOrgGEForm = orgForms[FormFieldItemType.FORM].find(
      (form) => form.name === generalExpenseFormName,
    );

    // Delete previous org form

    // @ts-expect-error TS18048
    if (tempOrgGEForm.orgID === ctx.user.orgID) {
      // @ts-expect-error TS2345
      await Snapshots.deleteRecord(tempOrgGEForm, ctx);
    }
    const standardOrgForms = await Snapshots.getAllBy({
      orgID: standardItemsOrgID,
      includeDeletedFields: true,
      includeCenterManagedFields: true,
      ctx,
    });

    // @ts-expect-error TS2532
    const standardOrgGEForm = standardOrgForms[FormFieldItemType.FORM].find(
      (form) => form.name === generalExpenseFormName,
    );

    // @ts-expect-error TS18048
    standardOrgGEForm.ID = Utils.newID();

    // @ts-expect-error TS18048
    standardOrgGEForm.orgID = ctx.user.orgID;

    await Snapshots.writeEventAndSnapshot({
      orgID: ctx.user.orgID,
      entityType: FormFieldItemType.FORM,
      eventType: "create",
      item: standardOrgGEForm!,
      // @ts-expect-error TS2345
      snapshot: null,
      ctx,
    });

    // @ts-expect-error TS18048
    const resp = await Forms.getByID(standardOrgGEForm.ID, 200, false, "true", "true");

    orgGEForm = resp.body;
  });

  it("should update org form properties if it is out of date with standard items form properties", async function () {
    const updatedStandardForm = _.cloneDeep(standardGeneralExpenseForm);
    const updatedOrgForm = _.cloneDeep(orgGEForm);

    updatedStandardForm.description = "GE Form Updated";
    const response = await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: updatedStandardForm,
      existingOrgSectionOrForm: updatedOrgForm,
      orgSections: [],
      orgID: ctx.user.orgID,
      dryRun: false,
    });
    expect(response.updates.description).to.equal(updatedStandardForm.description);

    const realForm = await Forms.getByID(updatedOrgForm.ID, 200);
    expect(realForm.body.description).to.equal(updatedStandardForm.description);
  });

  it("should update org form fields if it is out of date with standard items form fields", async function () {
    const updatedStandardForm = _.cloneDeep(standardGeneralExpenseForm);
    const updatedOrgForm = _.cloneDeep(orgGEForm);
    const newCondition = {
      operator: ConditionOperator.EQ,
      property: "testProperty",
      value: true,
    };
    const tripDetailsSectionStandardForm = updatedStandardForm.fields.find(
      (field) => field.name === SectionName.TRIP_DETAILS,
    );

    const tripDetailsSectionStandardFormIndex = updatedStandardForm.fields.indexOf(
      // @ts-expect-error TS2345
      tripDetailsSectionStandardForm,
    );

    _.set(
      updatedStandardForm,
      `fields[${tripDetailsSectionStandardFormIndex}].rules[0].conditions`,
      [
        // @ts-expect-error TS2532
        ...updatedStandardForm.fields[tripDetailsSectionStandardFormIndex].rules[0].conditions,
        newCondition,
      ],
    );

    const tripDetailsSection = updatedStandardForm.fields.find(
      (field) => field.name === SectionName.TRIP_DETAILS,
    );

    // @ts-expect-error TS2345
    const tripDetailsSectionIndex = updatedStandardForm.fields.indexOf(tripDetailsSection);
    updatedOrgForm.fields[tripDetailsSectionIndex].isVisible = false;

    const response = await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: updatedStandardForm,
      existingOrgSectionOrForm: updatedOrgForm,
      orgSections: [],
      orgID: ctx.user.orgID,
      dryRun: false,
    });
    // verify forms update
    expect(response.updates.updatedFields).to.have.length(1);

    // @ts-expect-error TS2532
    const [responseTripDetailsSections] = response.updates.updatedFields;

    expect(responseTripDetailsSections.rules[0].conditions).to.have.length(
      // @ts-expect-error TS2532
      updatedStandardForm.fields[tripDetailsSectionIndex].rules[0].conditions.length,
    );

    expect(responseTripDetailsSections.rules[0].conditions).to.include(newCondition);
  });

  it("should reorder org form fields if it is out of date with the order in standard items form fields", async function () {
    // stub(Fields, 'getByProperty').resolves([]);
    let mockTripDetailsSection;
    const updatedOrgForm = _.cloneDeep(orgGEForm);
    updatedOrgForm.fields = updatedOrgForm.fields.filter((field) => {
      if (field.name === SectionName.TRIP_DETAILS) {
        mockTripDetailsSection = field;
        return false;
      } else return true;
    });
    updatedOrgForm.fields.push(mockTripDetailsSection);

    const response = await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: standardGeneralExpenseForm,
      existingOrgSectionOrForm: updatedOrgForm,
      orgSections: [],
      orgID: ctx.user.orgID,
      dryRun: false,
    });

    expect(response.updates.updatedSectionOrFormFields).to.have.length(
      standardGeneralExpenseForm.fields.length,
    );

    // @ts-expect-error TS18048
    const responseTripDetailsSection = response.updates.updatedSectionOrFormFields.find(
      (field) => field[SectionName.TRIP_DETAILS],
    );
    // @ts-expect-error TS18048
    const responseTripDetailsSectionIndex = response.updates.updatedSectionOrFormFields.indexOf(
      // @ts-expect-error TS2345
      responseTripDetailsSection,
    );
    expect(responseTripDetailsSection).to.exist;

    // @ts-expect-error TS18048
    const responseTransactionDetailsSection = response.updates.updatedSectionOrFormFields.find(
      (field) => field[SectionName.TRANSACTION_DETAILS],
    );
    expect(responseTripDetailsSection).to.exist;

    expect(
      // @ts-expect-error TS18048
      response.updates.updatedSectionOrFormFields[responseTripDetailsSectionIndex - 1],
    ).to.equal(responseTransactionDetailsSection);
  });

  it("should show warning if Transaction Details and Trip Details section does not exist in org", async function () {
    let mockTripDetailsSection;
    const updatedStandardForm: any = _.cloneDeep(standardGeneralExpenseForm);
    const updatedGEForm = _.cloneDeep(orgGEForm);
    updatedStandardForm.lockedFields = [];
    updatedGEForm.lockedFields = [];
    updatedGEForm.fields = updatedGEForm.fields.filter((field) => {
      if (
        field.name === SectionName.TRANSACTION_DETAILS ||
        field.name === SectionName.TRIP_DETAILS
      ) {
        mockTripDetailsSection = field;
        return false;
      } else return true;
    });
    updatedGEForm.fields.push(mockTripDetailsSection);

    const response = await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: updatedStandardForm,
      existingOrgSectionOrForm: updatedGEForm,
      orgSections: [],
      orgID: ctx.user.orgID,
      dryRun: false,
    });

    // verify that the update forms was never called only the get request
    expect(response.updates).to.deep.equal({});
    // One warning for the missing section, another one for missing action
    expect(response.warnings).to.have.length(1);

    // @ts-expect-error TS18048
    expect(response.warnings[0]).to.include(
      "Could not find org Transaction Details section. Please verify that it exists on the GE form",
    );
  });

  it("should show warning if Transaction Details and update Trip Details section if it does exist", async function () {
    const updatedOrgForm = _.cloneDeep(orgGEForm);
    const updatedStandardForm = _.cloneDeep(standardGeneralExpenseForm);
    updatedStandardForm.lockedFields = [];
    updatedOrgForm.lockedFields = [];
    updatedOrgForm.fields = updatedOrgForm.fields.filter((field) => {
      return field.name !== SectionName.TRANSACTION_DETAILS;
    });

    const tripDetailsSectionStandardForm = updatedStandardForm.fields.find(
      (field) => field.name === SectionName.TRIP_DETAILS,
    );

    const tripDetailsSectionStandardFormIndex = updatedStandardForm.fields.indexOf(
      // @ts-expect-error TS2345
      tripDetailsSectionStandardForm,
    );

    // @ts-expect-error TS2532
    updatedStandardForm.fields[tripDetailsSectionStandardFormIndex].isRequired = false;

    const response = await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: updatedStandardForm,
      existingOrgSectionOrForm: updatedOrgForm,
      orgSections: [],
      orgID: ctx.user.orgID,
      dryRun: false,
    });

    expect(response.warnings).to.have.length(1);

    // @ts-expect-error TS18048
    expect(response.warnings[0]).to.include(
      "Could not find org Transaction Details section. Please verify that it exists on the GE form",
    );

    expect(response.updates.updatedFields).to.have.length(1);

    // @ts-expect-error TS18048
    expect(response.updates.updatedFields[0].ID).to.exist;

    // @ts-expect-error TS18048
    expect(response.updates.updatedFields[0].referenceID).to.exist;

    // @ts-expect-error TS18048
    delete response.updates.updatedFields[0].ID;

    // @ts-expect-error TS18048
    delete response.updates.updatedFields[0].referenceID;

    // @ts-expect-error TS18048
    expect(response.updates.updatedFields[0]).to.deep.equal(
      updatedStandardForm.fields[tripDetailsSectionStandardFormIndex],
    );

    const [responseTripDetailsSection] = response.updates.updatedFields;

    expect(responseTripDetailsSection.isRequired).to.equal(
      // @ts-expect-error TS2532
      updatedStandardForm.fields[tripDetailsSectionStandardFormIndex].isRequired,
    );

    expect(responseTripDetailsSection.isEnabled).to.equal(
      // @ts-expect-error TS2532
      updatedStandardForm.fields[tripDetailsSectionStandardFormIndex].isEnabled,
    );

    expect(responseTripDetailsSection.isInline).to.equal(
      // @ts-expect-error TS2532
      updatedStandardForm.fields[tripDetailsSectionStandardFormIndex].isInline,
    );

    expect(responseTripDetailsSection.isVisible).to.equal(
      // @ts-expect-error TS2532
      updatedStandardForm.fields[tripDetailsSectionStandardFormIndex].isVisible,
    );

    expect(responseTripDetailsSection.rules).to.deep.equal(
      // @ts-expect-error TS2532
      updatedStandardForm.fields[tripDetailsSectionStandardFormIndex].rules,
    );
  });

  it("should find section from org if it does not exist on the current org GE form", async function () {
    const updatedOrgForm = _.cloneDeep(orgGEForm);
    updatedOrgForm.fields = orgGEForm.fields.filter(
      (field) => field.name !== SectionName.TRIP_DETAILS,
    );
    const orgTripDetailsSection = {
      name: SectionName.TRIP_DETAILS,
      ID: "43434",
      isInline: false,
      isRequired: true,
      isVisible: true,
      isEnabled: false,
      createdDateTime: "",
      creatorID: "",
      description: "",
      isDeleted: false,
      isUserDefined: false,
      canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
      rules: [],
    };

    const response = await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: standardGeneralExpenseForm,
      existingOrgSectionOrForm: updatedOrgForm,
      orgSections: [orgTripDetailsSection],
      orgID: ctx.user.orgID,
      dryRun: false,
    });

    expect(response.updates.updatedSectionOrFormFields).to.have.length(
      standardGeneralExpenseForm.fields.length,
    );

    // @ts-expect-error TS18048
    const responseTripDetailsSection = response.updates.updatedSectionOrFormFields.find(
      (field) => field[SectionName.TRIP_DETAILS],
    );
    // @ts-expect-error TS18048
    const responseTripDetailsSectionIndex = response.updates.updatedSectionOrFormFields.indexOf(
      // @ts-expect-error TS2345
      responseTripDetailsSection,
    );
    expect(responseTripDetailsSection).to.exist;

    // @ts-expect-error TS18048
    const responseTransactionDetailsSection = response.updates.updatedSectionOrFormFields.find(
      (field) => field[SectionName.TRANSACTION_DETAILS],
    );
    expect(responseTripDetailsSection).to.exist;

    expect(
      // @ts-expect-error TS18048
      response.updates.updatedSectionOrFormFields[responseTripDetailsSectionIndex - 1],
    ).to.equal(responseTransactionDetailsSection);
  });
  it("should not update locked fields when standard items and org locked fields are the same", async function () {
    const getFields = vi.spyOn(Fields, "getByProperty");

    getFields
      .mockImplementationOnce(() =>
        // @ts-expect-error TS18048
        Promise.resolve([{ ID: "123", property: "fields.travel.booking.type" }]),
      )
      .mockImplementationOnce(() => Promise.resolve([]))
      .mockImplementationOnce(() =>
        // @ts-expect-error TS18048
        Promise.resolve([{ ID: "987", property: "fields.travel.booking.platform" }]),
      )
      .mockImplementationOnce(() => Promise.resolve([]));

    const updatedStandardForm = _.cloneDeep(standardGeneralExpenseForm);
    const updatedOrgForm = _.cloneDeep(orgGEForm);
    updatedStandardForm.lockedFields = [
      "fields.travel.booking.type",
      "fields.travel.booking.platform",
    ];
    updatedOrgForm.lockedFields = ["123", "987"];

    const response = await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: updatedStandardForm,
      existingOrgSectionOrForm: updatedOrgForm,
      orgSections: [],
      orgID: ctx.user.orgID,
      dryRun: false,
    });
    expect(response.updates).to.deep.equal({});
  });

  it("should update locked fields when there is a difference between standard items and org locked fields", async function () {
    const getFields = vi.spyOn(Fields, "getByProperty");
    const isPersonalField = { ID: "123", property: "isPersonal" };
    const expenseTypeIDField = { ID: "890", property: "expenseTypeID" };

    getFields
      .mockImplementationOnce(() =>
        // @ts-expect-error TS18048
        Promise.resolve([isPersonalField]),
      )
      .mockImplementationOnce(() => Promise.resolve([]))
      .mockImplementationOnce(() =>
        // @ts-expect-error TS18048
        Promise.resolve([{ ...expenseTypeIDField, ID: "111" }]),
      )
      // @ts-expect-error TS18048
      .mockImplementationOnce(() => Promise.resolve([expenseTypeIDField]));

    const updatedStandardForm = _.cloneDeep(standardGeneralExpenseForm);
    const updatedMockOrgForm = _.cloneDeep(orgGEForm);
    updatedStandardForm.lockedFields = [isPersonalField.property, expenseTypeIDField.property];
    updatedMockOrgForm.lockedFields = [isPersonalField.ID];

    const response = await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: updatedStandardForm,
      existingOrgSectionOrForm: updatedMockOrgForm,
      orgSections: [],
      orgID: ctx.user.orgID,
      dryRun: false,
    });

    // @ts-expect-error TS18048
    expect(response.updates.lockedFields.length).to.equal(2);
    // should default to org field if property exists in standard org and existing org
    expect(response.updates.lockedFields).to.deep.equal([
      isPersonalField.ID,
      expenseTypeIDField.ID,
    ]);
  });

  it("should not update forms if there is not difference in standard forms and org forms", async function () {
    const response = await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
      ctx,
      standardSectionOrForm: standardGeneralExpenseForm,
      existingOrgSectionOrForm: orgGEForm,
      orgSections: [],
      orgID: ctx.user.orgID,
      dryRun: false,
    });

    expect(response.updates).to.deep.equal({ lockedFields: [] });
  });
});
