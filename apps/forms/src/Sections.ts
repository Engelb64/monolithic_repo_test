import _ from "lodash";

import { ApiResponse, Time, type IContext } from "@core/common";

import { FormFieldItemType, Snapshots, standardItemsOrgID } from "./Snapshots";
import {
  FieldUIType,
  type IActionRecord,
  type IEvaluatedFormField,
  type IEvaluatedFormSection,
  type IFieldRecord,
  type IFormField,
  type IMessageRecord,
  type ISectionRecord,
} from "./Types";

export class Sections {
  static async getByOrgID({
    orgID,
    ctx,
    showDeleted = false,
    showCenterManagedFields = false,
    standardSectionsSync,
    ignoreStandardItems,
  }: {
    ctx: IContext;
    orgID: string;
    ignoreStandardItems?: boolean;
    showCenterManagedFields?: boolean;
    showDeleted?: boolean;
    standardSectionsSync?: boolean;
  }): Promise<ISectionRecord[]> {
    const snapshotData = await Snapshots.getAllBy({
      orgID,
      includeDeletedFields: showDeleted,
      includeCenterManagedFields: showCenterManagedFields,
      ctx,
      // @ts-expect-error TS2345
      filter: null,
      standardSectionsSync,
      ignoreStandardItems,
    });

    const sections = (snapshotData[FormFieldItemType.SECTION] as ISectionRecord[]) || [];

    ctx.logger.verbose(`Found ${sections.length} fields in orgID ${orgID}`);
    return sections;
  }

  static async getByID(
    ctx: IContext,
    ID: string,
    orgID: string = ctx.user.orgID,
  ): Promise<ISectionRecord> {
    const sections = (await Snapshots.getItemsBy({
      itemID: ID,
      ctx,
      // @ts-expect-error TS2345
      status: null,
      standardOrgID: standardItemsOrgID,
      orgID,
    })) as ISectionRecord[];

    // @ts-expect-error TS2322
    if (_.isEmpty(sections)) return null;

    ctx.logger.verbose(`Found ${sections.length} sections by ID: ${ID}`);
    const orgSections = sections.filter((form) => form?.orgID === orgID);

    // @ts-expect-error TS2322
    return orgSections.length ? orgSections[0] : sections[0];
  }

  static async create({
    ctx,
    orgID,
    section,
    creatorID = ctx.user.ID,
    dryRun = false,
  }: {
    ctx: IContext;
    orgID: string;
    section: ISectionRecord;
    creatorID?: string;
    dryRun?: boolean;
  }): Promise<ISectionRecord> {
    section.creatorID = creatorID;
    section.orgID = orgID;
    section.createdDateTime = Time.now();
    if (!dryRun) {
      ctx.logger.verbose("Creating section: ", { sectionID: section.ID });

      await Snapshots.writeEventAndSnapshot({
        orgID: section.orgID,
        entityType: "section",
        eventType: "create",
        item: section,
        // @ts-expect-error TS2345
        snapshot: null,
        ctx,
      });
    }

    return section;
  }

  static async update({
    ctx,
    orgID,
    section,
    updates,
    eventType,
    updaterID,
  }: {
    ctx: IContext;
    eventType: string;
    orgID: string;
    section: ISectionRecord;
    updates: Record<string, any>;
    updaterID?: string;
  }): Promise<ISectionRecord> {
    let snapshot: ISectionRecord = _.cloneDeep(section);

    snapshot = {
      ...snapshot,
      ...updates,
      updatedDateTime: Time.now(),
      updaterID: updaterID || ctx.user.orgID,
    };

    ctx.logger.verbose("Updating section: ", { sectionID: section.ID });
    //Finally, write the event to the event store.
    await Snapshots.writeEventAndSnapshot({
      orgID,
      entityType: "section",
      eventType,
      item: section as ISectionRecord,
      snapshot,
      ctx,
    });

    return snapshot;
  }

  static async delete(ctx: IContext, section: ISectionRecord): Promise<void> {
    const { orgID } = section;
    await Sections.update({
      ctx,
      orgID,
      section,
      updates: { isDeleted: true },
      eventType: "delete",
    });
  }

  static async updateSectionFieldState({
    ctx,
    orgID,
    fieldID,
    section,
    updatedProps,
  }: {
    ctx: IContext;
    fieldID: string;
    orgID: string;
    section: ISectionRecord;
    updatedProps: Partial<IFormField>;
  }) {
    const availableProps = ["isRequired"];
    const fields = _.cloneDeep(section.fields);

    // @ts-expect-error TS18048
    const fieldForUpdate = fields.find((f) => f.ID === fieldID || f.referenceID === fieldID);
    // When nothing to update
    if (availableProps.every((item) => !(item in updatedProps))) {
      throw ApiResponse.invalidRequest("Invalid request.");
    }

    availableProps.forEach((item) => {
      // @ts-expect-error TS18048
      fieldForUpdate[item] = updatedProps[item];
    });

    if (!_.isEmpty(fieldForUpdate?.rules)) {
      // @ts-expect-error TS2769
      _.set(fieldForUpdate, "rules", fieldForUpdate.rules);
    }

    return await Sections.update({ ctx, orgID, section, updates: { fields }, eventType: "update" });
  }

  static convertRecordsToAnApiObjects(
    section: ISectionRecord,
    fieldsAndSections: (ISectionRecord | IFieldRecord | IActionRecord | IMessageRecord)[],
    includeOrgIDs = false,
  ): IEvaluatedFormSection {
    const fieldsMap = _.keyBy(fieldsAndSections, "ID");

    // @ts-expect-error TS2322
    const evaluatedFields: IEvaluatedFormField[] = section.fields
      .map((field) => ({
        field: field as IFormField,
        fieldRecord: _.get(fieldsMap, field.referenceID || field.ID),
      }))
      .filter((x) => x.fieldRecord?.isDeleted === false)
      .map((x) => ({
        ...x.field,
        isEnabled: x.field.isEnabled ?? false,
        isUserDefined: x.field.isUserDefined ?? false,
        // Sometimes we need to merge items in an opposite way. In that case field itself will have 'name' and 'property`
        name: x.fieldRecord.name || x.field.name,
        property: x.fieldRecord.property || x.field.property,
        type: x.field.type ?? FormFieldItemType.FIELD,
        uiType: x.field.uiType ?? FieldUIType.textField,
      }));
    const apiSection = {
      ID: section.ID,
      name: section.name,
      description: section.description,
      uiType: section.uiType,
      lockedFields: section.lockedFields,
      createdDateTime: section.createdDateTime,
      fields: evaluatedFields,
      isDeleted: section.isDeleted,
      isUserDefined: section.isUserDefined,
      isCenterManaged: section.isCenterManaged,
      type: section.type,
      canBeUsedOn: section.canBeUsedOn,
      status: section.status,
      placeholderValue: section.placeholderValue,
    };

    if (section.property) {
      _.set(apiSection, "property", section.property);
    }
    if (includeOrgIDs) {
      _.set(apiSection, "orgID", section.orgID);
    }
    return apiSection;
  }
}
