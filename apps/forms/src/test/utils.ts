import parse from "csv-parse";
import _, { type Dictionary } from "lodash";
import { expect } from "vitest";

import { BookingType } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";
import { Mocks, testLog } from "@core/test-utils";

import type { IForm, IFormRecord } from "../Forms";
import { FormFieldItemType, formsFieldsTableName, standardItemsOrgID } from "../Snapshots";
import { bookingSection } from "../standard-items/bookingSection";
import { exportExpenseForm } from "../standard-items/exportExpenseForm";
import { forexDetailsSection } from "../standard-items/forexDetailsSection";
import { generalExpenseForm } from "../standard-items/generalExpenseForm";
import { mileageDetailsSection } from "../standard-items/mileageDetailsSection";
import { mileageExpenseForm } from "../standard-items/mileageExpenseForm";
import { OOPDetailsSection } from "../standard-items/OOPDetailsSection";
import { personalExpenseForm } from "../standard-items/personalExpenseForm";
import { AIRFARE_SECTION } from "../standard-items/sections/airfare.section";
import { CAR_RENTAL_SECTION } from "../standard-items/sections/carRental.section";
import { HOTEL_SECTION } from "../standard-items/sections/hotel.section";
import { standardActions } from "../standard-items/standardActions";
import { standardFields } from "../standard-items/standardFields";
import { standardMessages } from "../standard-items/standardMessages";
import { tripDetailsSection } from "../standard-items/tripDetailsSection";
import { StandardItemsUtils, type FieldsMap, type SectionsMap } from "../standard-items/utils";
import type { IFieldRecord, IFormField, ISectionRecord, ISectionTemplate } from "../Types";
import { LocalElasticClient } from "./external-services";

const parser = parse.bind(parse);

const creatorID = "UNIT_TEST";

(Mocks.S3.prototype as any).getSignedUrlPromise = Mocks.S3.prototype.getSignedUrl.bind(this);

(Mocks.S3.prototype as any).deleteObject = Mocks.S3.prototype.deleteObject.bind(this);

export const TestUtils = {
  pushStandardItems: async (ctx) => {
    const testForms = [
      generalExpenseForm,
      personalExpenseForm,
      mileageExpenseForm,
      exportExpenseForm,
    ];
    const testSections = [
      mileageDetailsSection,
      tripDetailsSection,
      bookingSection,
      forexDetailsSection,
      AIRFARE_SECTION,
      HOTEL_SECTION,
      CAR_RENTAL_SECTION,
      OOPDetailsSection,
    ];

    const fieldRecords = new Array<IFieldRecord>();
    const sectionRecords = new Array<ISectionRecord>();
    for (const field of standardFields) {
      const fieldRecord = StandardItemsUtils.createFieldRecord(
        standardItemsOrgID,
        field,
        creatorID,
      );
      if (!_.isEmpty(fieldRecord.name)) {
        fieldRecords.push(fieldRecord);
      }
      await ctx.params.dbClient.write({
        tableName: formsFieldsTableName,
        itemToPut: fieldRecord,
      });
    }
    for (const message of standardMessages) {
      const fieldRecord = StandardItemsUtils.createMessageRecord(
        standardItemsOrgID,
        message,
        creatorID,
      );
      if (!_.isEmpty(fieldRecord.name)) {
        fieldRecords.push(fieldRecord);
      }
      await ctx.params.dbClient.write({
        tableName: formsFieldsTableName,
        itemToPut: fieldRecord,
      });
    }

    for (const actionRecord of standardActions) {
      actionRecord.action.ID = Utils.newID();
      actionRecord.action.orgID = standardItemsOrgID;
      await ctx.params.dbClient.write({
        tableName: formsFieldsTableName,
        itemToPut: actionRecord.action,
      });
    }

    const standardFieldsMap: FieldsMap = _.keyBy(fieldRecords, "property");

    for (const section of testSections) {
      section.ID = Utils.newID();
    }
    const standardSectionsTemplate: Partial<ISectionTemplate> = _.keyBy(testSections, "name");
    const standardActionsMap = _.keyBy(standardActions, "action.property");

    for (const section of testSections) {
      const standardSection = StandardItemsUtils.createStandardForm({
        formOrSection: _.cloneDeep(section),
        standardFieldsMap,
        creatorID,
        standardSectionsMap: standardSectionsTemplate,
        standardActionsMap,
      }) as ISectionRecord;

      if (!_.isEmpty(standardSection.name)) {
        sectionRecords.push(standardSection);
      }
      await ctx.params.dbClient.write({
        tableName: formsFieldsTableName,
        itemToPut: standardSection,
      });
    }

    const standardSectionsMap: SectionsMap = _.keyBy(sectionRecords, "name");

    for (const form of testForms) {
      const standardForm = StandardItemsUtils.createStandardForm({
        formOrSection: _.cloneDeep(form),
        standardFieldsMap,
        creatorID,
        standardSectionsMap,
        standardActionsMap,
      });

      if (standardForm.type === FormFieldItemType.EXPORT_FORM && !_.isEmpty(fieldRecords)) {
        const formFields = standardForm.fields as IFormField[];

        // @ts-expect-error TS2532
        formFields[0].decorations = {
          // TODO: set this using Form update endpoint
          description: "My Little Field",
        };
      }
      await ctx.params.dbClient.write({
        tableName: formsFieldsTableName,
        itemToPut: standardForm,
      });
    }

    return { fields: fieldRecords };
  },

  addListItemsToFields: async (fields: IFieldRecord[], ctx) => {
    const standardFieldsMap = _.keyBy(standardFields, "property");
    for (const field of fields) {
      const values = _.get(standardFieldsMap[field.property], "values");
      if (!_.isNil(values)) {
        await LocalElasticClient.AddListItems({
          orgID: standardItemsOrgID,
          values,
          fieldID: field.ID,
          ctx,
        });
      }
    }
  },

  setFormFields: async (form: IForm, fields: IFormField[], ctx: IContext): Promise<void> => {
    const keyValuePairs = {
      ID: form.ID,
    };

    // @ts-expect-error TS18048
    const forms: IFormRecord[] = await ctx.params.dbClient.read(
      formsFieldsTableName,
      null,
      keyValuePairs,
    );
    if (!forms?.length) {
      throw new Error(`Form with ID ${form.ID} not found.`);
    }
    const updatedForm = forms.find((item) => item.createdDateTime === form.createdDateTime);

    // @ts-expect-error TS18048
    updatedForm.fields = fields;

    // @ts-expect-error TS18048
    await ctx.params.dbClient.write({
      tableName: formsFieldsTableName,
      itemToPut: updatedForm,
    });
  },

  clearFormFields: async (form: IForm, ctx: IContext): Promise<void> => {
    await TestUtils.setFormFields(form, [], ctx);
  },

  getBucketName: () => {
    return "cid-dev-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f";
  },

  // export function getOrg(api: any, orgID: string = null, ctx: any) {
  // 	let request = new Mock.LambdaRequest(api, "GET", organization, ctx);
  // 	if (orgID) request.pathParams = { organizationID: orgID };
  // 	return request;
  // }
  forEachBatch: async (array: any[], callback: (items: any[]) => Promise<any>) => {
    const count = Math.ceil(array.length / 1000);
    let handledCount = 0;
    while (handledCount < count) {
      const items = array.slice(handledCount * 1000, (handledCount + 1) * 1000);
      await callback(items);
      handledCount += 1;
    }
  },

  compareSectionFields: (orgSection, standardSection, newItem?) => {
    let newItemFound = false;
    // unchanged field should have the same value in update
    for (let i = 1; i < standardSection.fields.length; i++) {
      const standardField = standardSection.fields[i];
      const updatedField = orgSection.fields[i];

      expect(updatedField.isEnabled).to.equal(standardField.isEnabled);
      expect(updatedField.isRequired).to.equal(standardField.isRequired);
      expect(updatedField.isVisible).to.equal(standardField.isVisible);
      // omit IDs on rules
      if (updatedField.rules) {
        const updatedRulesWithoutID = updatedField.rules.map((obj) => _.omit(obj, "ID"));
        const standardRulesWithoutID = standardField.rules.map((obj) => _.omit(obj, "ID"));
        expect(updatedRulesWithoutID).to.deep.equal(standardRulesWithoutID);
      }
      expect(updatedField.ID).to.exist;

      // should not update name/property
      expect(updatedField.name).to.equal(undefined);
      expect(updatedField.property).to.equal(undefined);

      if (updatedField.referenceID === newItem?.ID) {
        newItemFound = true;
      }
    }
    if (newItem) {
      expect(newItemFound).to.be.true;
    }
  },
};

export class S3 {
  static async getObject(params) {
    return new Promise((resolve, reject) => {
      const s3 = new Mocks.S3({ region: "us-west-2" });
      s3.getObject(params, (err, data) => {
        return err ? reject(err) : resolve(data);
      });
    });
  }

  static async putObject(params) {
    return new Promise((resolve, reject) => {
      const s3 = new Mocks.S3({ region: "us-west-2" });
      s3.putObject(params, (err) => {
        return err ? reject(err) : resolve(true);
      });
    });
  }

  static putJSONFIle = (ctx, params, body) => {
    return new Promise((resolve, reject) => {
      // not an official S3 function
      const s3 = new Mocks.S3({});
      s3.putJSONFile(params, body, (err, result) => {
        if (err) return reject(err);
        return resolve(result);
      });
    });
  };
}

export const parseFileData = (fileBody): string[] => {
  // @ts-expect-error TS2740
  const parseData: string[][] = parser(fileBody, {
    trim: true,
    relax: true,
    relax_column_count: true,
    delimiter: ",",
    skip_empty_lines: true,
  });

  // @ts-expect-error TS2322
  return _.map(parseData, _.head.bind(this));
};

/*
	Parses response from POST /v3.0/expense/evaluation
	and converts to field maps based on sections
*/
type TravelFieldsUtilMap = {
  airfareDetails?: Dictionary<any>;
  bookingDetails?: Dictionary<any>;
  carDetails?: Dictionary<any>;
  expenseDetails?: Dictionary<any>;
  lodgingDetails?: Dictionary<any>;
  parent?: Dictionary<any>;
  tripDetails?: Dictionary<any>;
};

const propertyMapper = (f) => f.property || f.name || "undefined";

export const getFieldsMap = (body): TravelFieldsUtilMap => {
  const {
    ["Expense Details"]: expenseDetailsSection,
    ["Trip Details"]: travelDetailsSection,
    ...parent
  } = _.keyBy(body?.fields || [], propertyMapper);

  const expenseDetailsSectionFieldsMap = _.keyBy(
    expenseDetailsSection?.fields || [],
    propertyMapper,
  );

  const { ["Booking"]: bookingDetailsSection, ...travelDetailsSectionFieldsMap } = _.keyBy(
    travelDetailsSection?.fields || [],
    propertyMapper,
  );

  const {
    ["Airfare"]: airfareSection,
    ["Car rental"]: carSection,
    ["Lodging"]: lodgingSection,
    ...bookingDetailsSectionFieldsMap
  } = _.keyBy(bookingDetailsSection?.fields || [], propertyMapper);

  return {
    expenseDetails: expenseDetailsSectionFieldsMap,
    tripDetails: travelDetailsSectionFieldsMap,
    bookingDetails: bookingDetailsSectionFieldsMap,
    airfareDetails: _.keyBy(airfareSection?.fields || [], propertyMapper),
    carDetails: _.keyBy(carSection?.fields || [], propertyMapper),
    lodgingDetails: _.keyBy(lodgingSection?.fields || [], propertyMapper),
    parent,
  };
};

export const assertFieldProps = (scenario, field, { isRequired, isEnabled, isVisible }) => {
  try {
    expect(field?.isRequired, `${scenario} ${field?.property}'s isRequired`).to.equal(isRequired);
    expect(field?.isEnabled, `${scenario} ${field?.property}'s isEnabled`).to.equal(isEnabled);
    expect(field?.isVisible, `${scenario} ${field?.property}'s isVisible`).to.equal(isVisible);
  } catch (err) {
    testLog(`Failure on ${scenario} - ${JSON.stringify(field)} \n`, JSON.stringify(err));

    // @ts-expect-error TS2345
    throw new Error(err);
  }
};

export const fieldPropsCombinations = {
  invisible: {
    isRequired: false,
    isEnabled: false,
    isVisible: false,
  },
  readOnly: {
    isRequired: false,
    isEnabled: false,
    isVisible: true,
  },
  editableNotRequired: {
    isRequired: false,
    isEnabled: true,
    isVisible: true,
  },
  editableRequired: {
    isRequired: true,
    isEnabled: true,
    isVisible: true,
  },
};

export const defaultTravelDetailFields = {
  // @ts-expect-error TS18048
  [BookingType.airfare]: AIRFARE_SECTION.fields.filter((e) => e.isRequired === true),

  // @ts-expect-error TS18048
  [BookingType.vehicleRental]: CAR_RENTAL_SECTION.fields.filter((e) => e.isRequired === true),

  // @ts-expect-error TS18048
  [BookingType.hotel]: HOTEL_SECTION.fields.filter((e) => e.isRequired === true),
};
