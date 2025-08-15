import _ from "lodash";

import { FormFieldItemType, Status, type StandardField } from "@core/center-sdk";
import { ApiResponse, CIDError, Time, Utils, type Api, type IContext } from "@core/common";

import { Fields } from "./Fields";
import { Forms, type IForm } from "./Forms";
import { Sections } from "./Sections";
import { Snapshots, standardItemsOrgID } from "./Snapshots";
import { bookingSection as standardBookingSection } from "./standard-items/bookingSection";
import { generalExpenseForm } from "./standard-items/generalExpenseForm";
import { AIRFARE_SECTION } from "./standard-items/sections/airfare.section";
import { CAR_RENTAL_SECTION } from "./standard-items/sections/carRental.section";
import { HOTEL_SECTION } from "./standard-items/sections/hotel.section";
import { actionAddBooking } from "./standard-items/standardActions";
import { tripDetailsSection as standardTripDetailsSection } from "./standard-items/tripDetailsSection";
import {
  SectionName,
  type IActionRecord,
  type IField,
  type IFieldRecord,
  type IFormField,
  type IFormFieldTemplate,
  type IFormSection,
  type IMessageRecord,
  type ISection,
  type ISectionRecord,
  type ISectionTemplate,
} from "./Types";

export const fieldPropertiesToInclude = [
  "decorations",
  "isEnabled",
  "isRequired",
  "isVisible",
  "isUserDefined",
  "isInline",
  "referenceID",
  "isRuleManagementAllowedWhenLocked",
  "definitionParams",
  "isInteractive",
  "data",
  "rules",
  "ID",
];

export const formSectionPropertiedToInclude = [
  "ID",
  "name",
  "description",
  "isDeleted",
  "isUserDefined",
  "isCenterManaged",
  "formSelectionConditions",
  "placeholderValue",
];

const generalExpenseFormName = generalExpenseForm.name;

export const travelSectionsForms = [
  SectionName.BOOKING,
  SectionName.TRIP_DETAILS,
  SectionName.AIRFARE,
  SectionName.LODGING,
  SectionName.CAR_RENTAL,
  generalExpenseFormName,
];

const standardSectionsForms = [
  standardBookingSection,
  standardTripDetailsSection,
  AIRFARE_SECTION,
  HOTEL_SECTION,
  CAR_RENTAL_SECTION,
  generalExpenseForm,
];

export type UpdateSectionAndFormsResponse = {
  ID: string;
  name: string;
  updates: Partial<ISectionUpdates> | Partial<IFormUpdates>;
  warnings?: string[];
};

type IFormFieldOrSection = IFormField | IFormSection;

type ISectionUpdates = {
  updatedFields: Record<string, IFormFieldOrSection>[];
  updatedSectionOrFormFields: Record<string, IFormFieldOrSection>[];
} & Omit<ISection, "field">;

type IFormUpdates = {
  updatedFields: Record<string, IFormFieldOrSection>[];
  updatedSectionOrFormFields: Record<string, IFormFieldOrSection>[];
} & Omit<IForm, "field">;

type IFieldsSync = {
  order: boolean;
  values: boolean;
};

const processID = "STANDARD_SECTION_SYNC";

export class StandardItemsSync {
  static async getSections(orgID: string, ctx: IContext): Promise<IFormSection[]> {
    // ignore standard org sections on get sections for standard sections sync

    const allItems = await Snapshots.getAllBy({
      orgID,
      includeDeletedFields: false,
      includeCenterManagedFields: true,
      ctx,
      // @ts-expect-error TS2345
      filter: null,
      standardSectionsSync: true,
      ignoreStandardItems: false,
    });
    const allSections = allItems[FormFieldItemType.SECTION] as ISectionRecord[];
    const allFields = allItems[FormFieldItemType.FIELD] as IFieldRecord[];
    const allActionFields = allItems[FormFieldItemType.ACTION] as IActionRecord[];
    const allMessageFields = allItems[FormFieldItemType.MESSAGE] as IMessageRecord[];

    return allSections.map((section) =>
      Sections.convertRecordsToAnApiObjects(
        section,
        [...allFields, ...allActionFields, ...allMessageFields, ...allSections],
        true,
      ),
    ) as IFormSection[];
  }

  static async getForms(orgID: string, ctx: IContext) {
    const forms = await Forms.getByOrgID({
      ctx,
      orgID,
      type: FormFieldItemType.FORM,
      embedFieldProperties: true,
      includeDeletedFields: false,
      includeCenterManagedFields: true,
      // @ts-expect-error TS2345
      filter: null,
      standardSectionsSync: true,
    });

    return Forms.convertRecordsToAnApiObjects(forms, true);
  }

  static async updateForm({
    update,
    formID,
    createdDateTime,
    ctx,
  }: {
    createdDateTime: string;
    ctx: IContext;
    formID: string;
    orgID: string;
    update: Partial<ISection>;
  }) {
    const existingForm = await Forms.pickDraftFormAndCleanup({
      orgID: ctx.user.orgID,
      formID,
      createdDateTime,
      ctx,
    });
    if (!existingForm) {
      ctx.logger.warn("Not found. Invalid formID.", { formID });
      throw ApiResponse.notFound("Invalid formID.");
    }

    const updates = Forms.getUpdates(existingForm, update, true);

    if (updates) {
      ctx.logger.verbose("Request would change data on the form.", { updates });
    } else {
      ctx.logger.verbose(
        "Request would not change any values. We will not write an event to the database.",
      );
      return ApiResponse.noContent();
    }

    ctx.logger.verbose(`Updating form ${existingForm.ID}...`);

    return await Forms.update({
      orgID: ctx.user.orgID,
      form: existingForm,
      updates,
      eventType: "update",
      ctx,
    });
  }

  static async getAndSyncStandardSectionsForms(request: Api.IRequest, ctx: IContext) {
    const orgID = _.get(request, "queryParams.orgid", standardItemsOrgID) as string;

    const dryRun = Utils.asBool(_.get(request, "queryParams.dryRun", true));
    let orgSections;
    let orgGeneralExpenseForm;
    const sectionAndFormUpdates = [];
    const createdSections = [];
    const errors = [];

    ctx.logger.verbose(`Syncing sections/forms for org: ${orgID}`, {
      fields: standardSectionsForms[0]?.fields,
    });

    try {
      orgSections = await StandardItemsSync.getSections(orgID, ctx);
    } catch (err) {
      ctx.logger.error(`Failed to get sections for org: ${orgID}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      return ApiResponse.serverError(err);
    }

    try {
      const orgForms = await StandardItemsSync.getForms(orgID, ctx);
      if (!_.isEmpty(orgForms)) {
        orgGeneralExpenseForm = orgForms.filter((form) => form.name === "General Expense Form");

        if (orgGeneralExpenseForm.length > 1) {
          ctx.logger.warn(`More than one GE form found for ${orgID}`);
        }
      }
    } catch (err) {
      ctx.logger.error(`Failed to get forms for ${orgID}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      return ApiResponse.serverError(err);
    }

    const orgSectionsAndForms: (IForm | ISection)[] = [...orgSections, ...orgGeneralExpenseForm];

    for (const sectionFormName of travelSectionsForms) {
      const standardItemsSectionForm = _.find(standardSectionsForms, (key) => {
        return key.name === sectionFormName;
      });
      // We will get items from the standard org 0000 if the current org doesn't have any
      let orgSectionOrForm = _.filter(orgSectionsAndForms, (key) => {
        return key.name === sectionFormName;
      });

      const sectionOrForm = orgSectionOrForm[0] as unknown as ISectionRecord;
      // Create travel sections if missing
      if (
        sectionOrForm &&
        sectionOrForm.type === FormFieldItemType.SECTION &&
        sectionOrForm.orgID === standardItemsOrgID
      ) {
        ctx.logger.verbose(`No section/form: ${sectionFormName} found for org: ${orgID}`);
        sectionOrForm.orgID = orgID;
        sectionOrForm.status = Status.Active;
        sectionOrForm.type = FormFieldItemType.SECTION;

        const sectionToCreate = _.cloneDeep(sectionOrForm);

        // @ts-expect-error TS18048
        sectionToCreate.fields = sectionToCreate.fields.map((field) => {
          return _.pick(field, fieldPropertiesToInclude);
        }) as unknown as IFormField[];

        const newSection = await Sections.create({
          ctx,
          orgID,
          section: sectionToCreate,
          creatorID: processID,
          dryRun,
        });
        if (!_.isEmpty(newSection)) {
          // @ts-expect-error TS2345
          createdSections.push({
            ID: newSection.ID,
            name: newSection.name,
          });
        }
        // Replacing standard org 0000 section with the new one belonging to the org in orgID
        orgSectionOrForm = [sectionOrForm];
      }

      if (orgSectionOrForm.length > 1) {
        ctx.logger.warn(`More than one section/form: ${sectionFormName} found for org: ${orgID}`);
        // sort orgs so most recent is first
        orgSectionOrForm.sort((a, b) => b.createdDateTime.localeCompare(a.createdDateTime));

        // @ts-expect-error TS18048
        if (standardItemsSectionForm.type === FormFieldItemType.SECTION) {
          for (let i = 1; i < orgSectionOrForm.length; i++) {
            ctx.logger.verbose(
              // @ts-expect-error TS2532
              `Deleting section ${orgSectionOrForm[i].ID} from ${orgID} as duplicate of ${orgSectionOrForm[0].ID}`,
            );

            // @ts-expect-error TS2532
            const sectionID = orgSectionOrForm[i].ID;
            ctx.logger.verbose(`Getting section ${sectionID}...`);
            const section = await Sections.getByID(ctx, sectionID);

            await Sections.delete(ctx, section);
          }
        }
      } else {
        let response;
        try {
          response = await StandardItemsSync.checkDifferencesAndUpdateSectionAndForms({
            ctx,
            // @ts-expect-error TS2345
            standardSectionOrForm: standardItemsSectionForm,
            // @ts-expect-error TS2345
            existingOrgSectionOrForm: orgSectionOrForm[0],
            orgSections,
            orgID,
            dryRun,
          });
          if (!_.isEmpty(response.updates)) {
            // @ts-expect-error TS2345
            sectionAndFormUpdates.push(response);
          }
        } catch (e) {
          ctx.logger.error("Error updating section/form", { error: e });

          errors.push(
            // @ts-expect-error TS2345
            `Error updating section/form ${sectionFormName} ID: ${orgSectionOrForm[0].ID}`,
          );
        }
      }
    }
    return ApiResponse.ok({
      dryRun,
      ...(sectionAndFormUpdates.length > 0 ? { sectionAndFormUpdates } : {}),
      ...(createdSections.length > 0 ? { createdSections } : {}),
      ...(errors.length > 0 ? { errors } : {}),
    });
  }

  static async checkDifferencesAndUpdateSectionAndForms({
    ctx,
    standardSectionOrForm,
    existingOrgSectionOrForm,
    orgSections,
    orgID,
    dryRun,
  }: {
    ctx: IContext;
    dryRun: boolean;
    existingOrgSectionOrForm: IForm | ISection;
    orgID: string;
    orgSections: ISection[];
    standardSectionOrForm: Partial<ISectionTemplate>;
  }): Promise<UpdateSectionAndFormsResponse> {
    const updates: Partial<IFormUpdates> | Partial<ISectionUpdates> = {};
    const detailedLockedFieldsUpdates = [];
    const detailedFieldsUpdates = [];
    const updatedFields = [];
    const changedLockedFields = false;
    const warnings = [];

    ctx.logger.verbose(
      `Checking difference on section/form ${existingOrgSectionOrForm.name}: ${existingOrgSectionOrForm.ID}`,
      { existingOrgSectionOrForm },
    );

    // @ts-expect-error TS18048
    if (standardSectionOrForm.fields.length > 0) {
      if (standardSectionOrForm.name === generalExpenseFormName) {
        await StandardItemsSync.updateGETravelFormFields({
          ctx,
          standardSectionOrForm,
          generalExpenseForm: existingOrgSectionOrForm,
          orgSections,
          orgID,
          updates,
          updatedFields,
          warnings,
          detailedFieldsUpdates,
        });
      } else {
        try {
          await StandardItemsSync.checkSectionFormFields({
            ctx,
            standardSectionOrForm,
            existingOrgSectionOrForm,
            orgSections,
            orgID,
            updates,
            updatedFields,
            warnings,
            detailedFieldsUpdates,
          });
        } catch (e) {
          ctx.logger.error("Error checking section/form fields", { error: e });
        }
      }
    }

    try {
      await StandardItemsSync.checkSectionFormLockedFields({
        ctx,
        orgID,
        standardSectionOrForm,
        existingOrgSectionOrForm,
        updates,
        detailedLockedFieldsUpdates,
        changedLockedFields,
      });
    } catch (e) {
      ctx.logger.error("Error checking section/form locked fields", { error: e });
    }

    const checkOtherFields = StandardItemsSync.checkDifference(
      ctx,
      _.pick(standardSectionOrForm, formSectionPropertiedToInclude),
      _.pick(existingOrgSectionOrForm, formSectionPropertiedToInclude),
    );

    if (!_.isEmpty(checkOtherFields)) {
      Object.keys(checkOtherFields).forEach((property) => {
        updates[property] = checkOtherFields[property];
      });
    }

    if (!_.isEmpty(updates) && !dryRun) {
      try {
        if (standardSectionOrForm.type === FormFieldItemType.FORM) {
          const { createdDateTime, ID } = existingOrgSectionOrForm;
          await StandardItemsSync.updateForm({
            update: updates,
            formID: ID,
            orgID,
            createdDateTime,
            ctx,
          });
          await Forms.activateForm({
            formID: ID,
            orgID,
            createdDateTime,
            ctx,
            standardSectionsSync: true,
          });
        } else if (standardSectionOrForm.type === FormFieldItemType.SECTION) {
          const section = await Sections.getByID(ctx, existingOrgSectionOrForm.ID, orgID);
          if (section.orgID !== orgID) {
            section.createdDateTime = Time.now();
            section.orgID = orgID;
          }
          await Sections.update({
            ctx,
            orgID,
            section,
            updates,
            eventType: "update",
            updaterID: processID,
          });
        }
      } catch (e) {
        ctx.logger.error(`Error updating section/form ${existingOrgSectionOrForm.ID}`, {
          error: e,
        });
      }
    }

    const { fields, ...updatesWithoutFields } = updates;

    return {
      ID: existingOrgSectionOrForm.ID,
      name: existingOrgSectionOrForm.name,
      updates: {
        ...updatesWithoutFields,
        ...(_.isEmpty(updatedFields) ? {} : { updatedFields: [...updatedFields] }),
        ...(_.isEmpty(detailedFieldsUpdates)
          ? {}
          : { updatedSectionOrFormFields: [...detailedFieldsUpdates] }),
        ...(changedLockedFields ? { lockedFields: [...detailedLockedFieldsUpdates] } : {}),
      },
      ...(warnings.length > 0 ? { warnings } : {}),
    };
  }

  static formatSectionOrFormFieldUpdates = (
    standardField,
    currentField,
    setReferenceID,
  ): IFormFieldOrSection => {
    const updatedField = { ...standardField };

    // @ts-expect-error TS2322
    if (!currentField) return null;

    if (setReferenceID) {
      updatedField.ID = Utils.newID();
      updatedField.referenceID = currentField.ID;
    } else {
      updatedField.ID = currentField.ID;
      const { referenceID } = currentField as any;
      if (referenceID) {
        updatedField.referenceID = referenceID;
      }
    }
    // add IDs to rules if they don't exist
    if (!_.isEmpty(standardField.rules)) {
      standardField.rules.forEach((rule) => {
        if (_.isEmpty(rule.ID)) rule.ID = Utils.newID();
      });
    }
    return updatedField;
  };

  static async updateGETravelFormFields({
    ctx,
    standardSectionOrForm,
    generalExpenseForm: genExpenseForm,
    orgSections,
    orgID,
    updates,
    updatedFields,
    warnings,
    detailedFieldsUpdates,
  }: {
    ctx: IContext;
    detailedFieldsUpdates: Record<string, Partial<IField>>[];
    generalExpenseForm: IForm | ISection;
    orgID: string;
    orgSections: ISection[];
    standardSectionOrForm: Partial<ISectionTemplate>;
    updatedFields: any[];
    updates: Partial<IFormUpdates>;
    warnings: string[];
  }) {
    // @ts-expect-error TS2322
    const updatedFormFields: IFormFieldOrSection[] = _.cloneDeep(genExpenseForm.fields);
    // Keep track of order of fields and values of fields in sync
    const areFieldsInSync: IFieldsSync = { order: true, values: true };

    StandardItemsSync.addTripDetailsSectionToGeneralExpenseForm({
      ctx,
      standardSectionOrForm,
      generalExpenseForm: genExpenseForm,
      orgSections,
      orgID,
      updatedFields,
      updatedFormFields,
      areFieldsInSync,
      warnings,
    });

    try {
      await StandardItemsSync.addActionsToGeneralExpenseForm({
        ctx,
        standardSectionOrForm,
        generalExpenseForm: genExpenseForm,
        updatedFields,
        updatedFormFields,
        areFieldsInSync,
        warnings,
      });
    } catch (e) {
      ctx.logger.error(`Error adding actions to GE form ${genExpenseForm.ID}`, { error: e });
    }

    // format updated fields before adding to updates
    const formattedUpdatedFormFields = updatedFormFields.map((field) => {
      return _.pick(field, fieldPropertiesToInclude) as IFormFieldOrSection;
    });

    if (!areFieldsInSync.values) {
      updates.fields = formattedUpdatedFormFields;
    }
    if (!areFieldsInSync.order) {
      updatedFormFields.forEach((obj) => {
        const fieldNameOrProperty = obj.property || obj.name;
        const detailedFieldUpdate = {};

        // @ts-expect-error TS2538
        detailedFieldUpdate[fieldNameOrProperty] = _.pick(obj, fieldPropertiesToInclude);
        detailedFieldsUpdates.push(detailedFieldUpdate);
      });
      updates.fields = formattedUpdatedFormFields;
    }
  }

  static addTripDetailsSectionToGeneralExpenseForm({
    ctx,
    standardSectionOrForm,
    generalExpenseForm: genExpenseForm,
    orgSections,
    orgID,
    updatedFields,
    updatedFormFields,
    areFieldsInSync,
    warnings,
  }: {
    areFieldsInSync: IFieldsSync;
    ctx: IContext;
    generalExpenseForm: IForm | ISection;
    orgID: string;
    orgSections: ISection[];
    standardSectionOrForm: Partial<ISectionTemplate>;
    updatedFields: IFormFieldOrSection[];
    updatedFormFields: IFormFieldOrSection[];
    warnings: string[];
  }) {
    // @ts-expect-error TS2322
    const tripDetailsSectionInForm: IFormSection | IFormField = genExpenseForm.fields.find(
      (field) => field.name === SectionName.TRIP_DETAILS,
    );

    // @ts-expect-error TS2322
    const tripDetailsSectionInOrg: ISection | IFormField = orgSections.find(
      (field) => (field.name as SectionName) === SectionName.TRIP_DETAILS,
    );

    // @ts-expect-error TS18048
    const standardFieldTripDetailsSection = standardSectionOrForm.fields.find(
      (field) => field.name === SectionName.TRIP_DETAILS,
    );
    let updatedTripDetailsSection;

    updatedTripDetailsSection = StandardItemsSync.formatSectionOrFormFieldUpdates(
      standardFieldTripDetailsSection,
      tripDetailsSectionInForm,
      false,
    );
    if (!updatedTripDetailsSection) {
      updatedTripDetailsSection = StandardItemsSync.formatSectionOrFormFieldUpdates(
        standardFieldTripDetailsSection,
        tripDetailsSectionInOrg,
        true,
      );
    }

    const orgTripDetailsSection = tripDetailsSectionInForm || tripDetailsSectionInOrg;
    // should be created already by CV3-24205 so should not get in error
    if (_.isEmpty(orgTripDetailsSection)) {
      warnings.push(
        `Could not find org Trip Details section. Please verify that it exists for org: ${orgID}`,
      );
      return;
    }

    const checkDifferencesFields = StandardItemsSync.checkDifference(
      ctx,

      // @ts-expect-error TS2345
      standardFieldTripDetailsSection,
      orgTripDetailsSection,
    );

    if (!_.isEmpty(checkDifferencesFields)) {
      areFieldsInSync.values = false;
      updatedFields.push(updatedTripDetailsSection);
      for (let i = 0; i < updatedFormFields.length; i++) {
        // @ts-expect-error TS2532
        if (updatedFormFields[i].name === SectionName.TRIP_DETAILS) {
          updatedFormFields[i] = updatedTripDetailsSection;
        }
      }
    }

    // @ts-expect-error TS2322
    const orgTransactionDetailsSection: IFormSection | IFormField = genExpenseForm.fields.find(
      (field) => field.name === SectionName.TRANSACTION_DETAILS,
    );

    // @ts-expect-error TS18048
    let orgTransactionDetailsSectionIndex = genExpenseForm.fields.indexOf(
      orgTransactionDetailsSection,
    );
    const orgTripDetailsSectionIndex =
      // @ts-expect-error TS18048
      tripDetailsSectionInForm && genExpenseForm.fields.indexOf(tripDetailsSectionInForm);

    if (_.isEmpty(orgTransactionDetailsSection)) {
      // if trip details section exits on GE form - update
      if (orgTripDetailsSectionIndex !== -1) {
        updatedFormFields.splice(orgTripDetailsSectionIndex, 1, updatedTripDetailsSection);
      }
      warnings.push(
        `Could not find org Transaction Details section. Please verify that it exists on the GE form: ${genExpenseForm.ID} for org: ${orgID}`,
      );
    } else {
      // Check if the Trip Details section is position +1 index after Transaction Details section and if not reorder only the Trip Details section

      const fieldFollowingTransactionDetails =
        // @ts-expect-error TS18048
        genExpenseForm.fields[orgTransactionDetailsSectionIndex + 1];

      // @ts-expect-error TS18048
      if (fieldFollowingTransactionDetails.name !== SectionName.TRIP_DETAILS) {
        areFieldsInSync.order = false;
        if (!_.isEmpty(tripDetailsSectionInForm)) {
          updatedFormFields.splice(orgTripDetailsSectionIndex, 1);
          orgTransactionDetailsSectionIndex = updatedFormFields.findIndex(
            (field) => field.name === SectionName.TRANSACTION_DETAILS,
          );
        }
        updatedFormFields.splice(
          orgTransactionDetailsSectionIndex + 1,
          0,
          updatedTripDetailsSection,
        );
      }
    }
  }

  static async addActionsToGeneralExpenseForm({
    ctx,
    standardSectionOrForm,
    generalExpenseForm: genExpenseForm,
    updatedFields,
    updatedFormFields,
    areFieldsInSync,
    warnings,
  }: {
    areFieldsInSync: IFieldsSync;
    ctx: IContext;
    generalExpenseForm: IForm | ISection;
    standardSectionOrForm: Partial<ISectionTemplate>;
    updatedFields: any[];
    updatedFormFields: IFormFieldOrSection[];
    warnings: string[];
  }) {
    // Action fields array should be in order desired in the form
    const actionFields = [actionAddBooking.action.property];

    for (const actionProperty of actionFields) {
      // Determine if action field is in form already

      // @ts-expect-error TS18048
      const actionFieldInGeneralExpenseForm = genExpenseForm.fields.find(
        (field) => field.property === actionProperty,
      );
      // Field from standard-items

      // @ts-expect-error TS18048
      const standardFormActionField = standardSectionOrForm.fields.find(
        (field) => field.property === actionProperty,
      );
      // If its not in form already add to form
      if (_.isEmpty(actionFieldInGeneralExpenseForm)) {
        // Field from standard org
        const standardOrgActionField = _.get(
          // @ts-expect-error TS2345
          await Fields.getByProperty(standardItemsOrgID, actionProperty, ctx),
          "[0]",
          undefined,
        );

        if (_.isEmpty(standardOrgActionField) || _.isEmpty(standardFormActionField)) {
          warnings.push(
            "Could not find standard action field. Please verify that it exists on standard org",
          );
          return;
        }
        // If action is not in field consider the order of fields out of sync
        areFieldsInSync.order = false;
        areFieldsInSync.values = false;
        const actionField = StandardItemsSync.formatSectionOrFormFieldUpdates(
          standardFormActionField,
          standardOrgActionField,
          true,
        );
        // insert at the last field index
        updatedFormFields.push(actionField);
        updatedFields.push(actionField);
      } else {
        // Check difference and update if needed
        const checkDifferencesFields = StandardItemsSync.checkDifference(
          ctx,

          // @ts-expect-error TS2345
          standardFormActionField,
          actionFieldInGeneralExpenseForm,
        );

        if (!_.isEmpty(checkDifferencesFields)) {
          areFieldsInSync.values = false;
          const updatedActionField = StandardItemsSync.formatSectionOrFormFieldUpdates(
            standardFormActionField,
            actionFieldInGeneralExpenseForm,
            false,
          );
          // update form fields
          for (let i = 0; i < updatedFormFields.length; i++) {
            // @ts-expect-error TS2532
            if (updatedFormFields[i].property === actionProperty) {
              updatedFormFields[i] = updatedActionField;
            }
          }
          // add to updated fields in the utils response
          updatedFields.push(updatedActionField);
        }
      }
    }
  }

  static async checkSectionFormFields({
    ctx,
    standardSectionOrForm,
    existingOrgSectionOrForm,
    orgSections,
    updates,
    updatedFields,
    warnings,
    detailedFieldsUpdates,
  }: {
    ctx: IContext;
    detailedFieldsUpdates: Record<string, IFormFieldOrSection>[];
    existingOrgSectionOrForm: IForm | ISection;
    orgID: string;
    orgSections: ISection[];
    standardSectionOrForm: Partial<ISectionTemplate>;
    updatedFields: IFormFieldOrSection[];
    updates: Partial<ISectionUpdates> | Partial<IFormUpdates>;
    warnings: string[];
  }) {
    // order of fields reflects on forms so if changes in fields are detected we  update entire fields property
    const existingOrgSectionOrFormFields = _.cloneDeep(existingOrgSectionOrForm.fields);
    let allFieldsInSync = true;
    const updatedSectionOrFormFields = [];
    let index = 0;

    // @ts-expect-error TS18048
    for (const standardField of standardSectionOrForm.fields) {
      let checkDifferencesFields = {};
      let propertyOrNameEqual: boolean;
      let fieldsInSync = false;
      let standardOrgField;

      // @ts-expect-error TS18048
      const currentOrgField = existingOrgSectionOrFormFields[index];
      let fieldID: string;
      let existingProperty;

      if (currentOrgField) {
        if ("property" in standardField) {
          existingProperty = (currentOrgField as any).property;
          propertyOrNameEqual = standardField.property === existingProperty;
        } else if (standardField.name) {
          propertyOrNameEqual = standardField.name === currentOrgField.name;
        }

        // @ts-expect-error TS2454
        if (propertyOrNameEqual) {
          checkDifferencesFields = StandardItemsSync.checkDifference(
            ctx,
            standardField,
            currentOrgField,
          );
        }

        // @ts-expect-error TS2454
        fieldsInSync = _.isEmpty(checkDifferencesFields) && propertyOrNameEqual;
      }

      if (fieldsInSync) {
        // @ts-expect-error TS2345
        updatedSectionOrFormFields.push(currentOrgField);
        index++;
      } else {
        // @ts-expect-error TS2454
        if (propertyOrNameEqual) {
          const updatedField = this.formatSectionOrFormFieldUpdates(
            standardField,
            currentOrgField,
            false,
          );

          // @ts-expect-error TS2345
          updatedSectionOrFormFields.push(updatedField);
          updatedFields.push(updatedField);
          allFieldsInSync = false;
          index++;
        } else {
          // @ts-expect-error TS18048
          const orgFieldInSectionOrForm = existingOrgSectionOrFormFields.filter((field) => {
            if (field.name || field.property) {
              return field.name
                ? field.name === standardField.name
                : field.property === standardField.property;
            } else {
              return false;
            }
          });

          if (_.isEmpty(orgFieldInSectionOrForm)) {
            let standardOrgSections = [];
            // Only lookup expense fields if standard field has a property
            // If it doesn't check sections on org and standard org
            if (standardField.property) {
              try {
                standardOrgField = await Fields.getByProperty(
                  standardItemsOrgID,
                  standardField.property,
                  ctx,
                );
              } catch (err) {
                // @ts-expect-error TS18046
                if (err.statusCode === 404) {
                  ctx.logger.verbose(
                    // @ts-expect-error TS2454
                    `No standard field found by property ${fieldID} - continue checking for sections`,
                  );
                  standardOrgField = [];
                } else {
                  ctx.logger.error(
                    `Error getting expense field by property: ${standardField.property}`,
                    { error: err },
                  );
                }
              }
            }

            if (_.isEmpty(standardOrgField)) {
              try {
                // @ts-expect-error TS2322
                standardOrgSections = await StandardItemsSync.getSections(standardItemsOrgID, ctx);
              } catch (err) {
                ctx.logger.error("Error getting sections on standard org", { error: err });
              }
            }

            const sectionField = [...orgSections, ...standardOrgSections].filter(
              (section) => section.name === standardField.name,
            );
            const field = _.defaultTo(_.get(sectionField, "[0]"), _.get(standardOrgField, "[0]"));

            if (_.isEmpty(field)) {
              ctx.logger.warn(
                `Could not find field ${standardField.name || standardField.property}`,
              );
              warnings.push(
                `Could not find org section or standard org field for ${standardField.property}. Please run sync standard fields in org first or add manually`,
              );
            } else {
              allFieldsInSync = false;

              updatedSectionOrFormFields.push(
                // @ts-expect-error TS2345
                this.formatSectionOrFormFieldUpdates(standardField, field, true),
              );
              index++;
            }
          } else {
            allFieldsInSync = false;
            updatedSectionOrFormFields.push(
              // @ts-expect-error TS2345
              this.formatSectionOrFormFieldUpdates(
                standardField,
                orgFieldInSectionOrForm[0],
                false,
              ),
            );
            index++;
          }
        }
      }
    }

    if (!_.isEmpty(updatedSectionOrFormFields) && !allFieldsInSync) {
      updatedSectionOrFormFields.forEach((obj) => {
        // @ts-expect-error TS2339
        const fieldNameOrProperty = obj.property || obj.name;
        const detailedFieldUpdate = {};
        detailedFieldUpdate[fieldNameOrProperty] = _.pick(obj, fieldPropertiesToInclude);
        detailedFieldsUpdates.push(detailedFieldUpdate);
      });
      // format updated fields before adding to updates
      updatedSectionOrFormFields.forEach((obj, i) => {
        // @ts-expect-error TS2322
        updatedSectionOrFormFields[i] = _.pick(obj, fieldPropertiesToInclude);
      });
      updates.fields = updatedSectionOrFormFields;
    }
  }

  static async checkSectionFormLockedFields({
    ctx,
    orgID,
    standardSectionOrForm,
    existingOrgSectionOrForm,
    updates,
    detailedLockedFieldsUpdates,
    changedLockedFields,
  }: {
    changedLockedFields;
    ctx: IContext;
    detailedLockedFieldsUpdates;
    existingOrgSectionOrForm: IForm | ISection;
    orgID: string;
    standardSectionOrForm: Partial<ISectionTemplate>;
    updates: Partial<ISection>;
  }) {
    let isChangedLockedFields = changedLockedFields;
    // @ts-expect-error TS18048
    if (standardSectionOrForm.lockedFields.length > 0) {
      const uncheckedOrgLockedFields = new Set(existingOrgSectionOrForm.lockedFields);
      const updatedLockedFields = [];

      // @ts-expect-error TS18048
      for (const standardLockedField of standardSectionOrForm.lockedFields) {
        const existingStandardOrgField = _.get(
          await Fields.getByProperty(standardItemsOrgID, standardLockedField, ctx),
          "[0]",
        );
        let existingField;
        if (orgID === standardItemsOrgID) {
          existingField = existingStandardOrgField;
        } else {
          const existingOrgField = _.get(
            await Fields.getByProperty(orgID, standardLockedField, ctx),
            "[0]",
          );
          existingField = existingOrgField || existingStandardOrgField;
        }
        if (_.isEmpty(existingField)) {
          ctx.logger.warn(`Could not find field for ${standardLockedField}`);
        } else {
          // @ts-expect-error TS2345
          updatedLockedFields.push(existingField.ID);
          detailedLockedFieldsUpdates.push(`${existingField.ID}:  ${existingField.property}`);
          if (uncheckedOrgLockedFields.has(existingField.ID)) {
            uncheckedOrgLockedFields.delete(existingField.ID);
          } else {
            isChangedLockedFields = true;
          }
        }
      }

      if (uncheckedOrgLockedFields.size > 0) {
        isChangedLockedFields = true;
      }

      if (isChangedLockedFields) {
        updates.lockedFields = updatedLockedFields;
      }
      // @ts-expect-error TS18048
    } else if (existingOrgSectionOrForm.lockedFields.length > 0) {
      updates.lockedFields = [];
    }
  }

  static checkDifference(
    ctx: IContext,
    standardFieldFormSection: StandardField | Partial<ISectionTemplate> | IFormFieldTemplate,
    existingOrgFieldFormSection: Partial<IField> | Partial<IForm>,
  ) {
    let difference = false;
    const updates: Partial<IField> = {};
    const removeNestedIds = (obj) =>
      _.mapValues(obj, (val) => (_.isObject(val) ? removeNestedIds(_.omit(val, "ID")) : val));
    for (const property in standardFieldFormSection) {
      const existingOrgValue = _.cloneDeep(existingOrgFieldFormSection[property]);
      difference =
        property === "rules" || property === "conditions"
          ? !_.isEqual(
              removeNestedIds(existingOrgValue),
              removeNestedIds(standardFieldFormSection[property]),
            )
          : !_.isEqual(standardFieldFormSection[property], existingOrgValue);

      if (difference) {
        // add IDs to rules if they don't exist
        if (property === "rules" && Array.isArray(standardFieldFormSection[property])) {
          // @ts-expect-error TS2532
          standardFieldFormSection[property].map((rule) => {
            if (rule.ID) rule.ID = Utils.newID();
            return rule;
          });
        }
        ctx.logger.verbose(
          `Found difference in property: ${property} ID: ${existingOrgFieldFormSection.ID}`,
          {
            original: existingOrgValue,
            updated: standardFieldFormSection[property],
          },
        );
        updates[property] = standardFieldFormSection[property];
      }
    }

    // Check if rules don't exist on standard record but do on existing record
    if (
      _.isUndefined(standardFieldFormSection["rules"]) &&
      !_.isEmpty(existingOrgFieldFormSection["rules"])
    ) {
      updates.rules = [];
    }

    return updates;
  }
}
