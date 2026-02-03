import { Utils, type IContext } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { formsFieldsTableName, standardItemsOrgID } from "@core/forms/src/Snapshots";
import type {
  IFieldRecord,
  IFormField,
  IFormMessage,
  IFormSection,
  ISectionRecord,
} from "@core/forms/src/Types";

import { setupCtx } from "./dependencies";
import type { ScriptInput } from "./types";
import { createBackup, readInputSetup } from "./util";

function getReimbursementField(reimbursementFieldID) {
  return (field: IFormField | IFormSection | IFormMessage) =>
    field.ID === reimbursementFieldID && (field as IFormField).decorations?.defaultValue > 0;
}

function filterMileageSections(reimbursementFieldID) {
  return (dbMileageSection: ISectionRecord) =>
    dbMileageSection.fields?.find(getReimbursementField(reimbursementFieldID));
}

const publishForm = async (
  ctx: IContext,
  formID: string,
  createddatetime: string,
  logStat: string,
  // eslint-disable-next-line max-params
): Promise<void> => {
  try {
    ctx.logger.info(`${logStat} Publishing form for OrgID '${ctx.user.orgID}'`, { user: ctx.user });
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "PUT",
      "/v3.0/{formID}/status",
      ctx,
      {
        httpOptions: {
          timeout: 30000,
        },
      },
    );
    request.pathParams = {
      formID,
    };
    request.queryParams = {
      createddatetime,
    };
    await request.send();
  } catch (error) {
    ctx.logger.error(`Error Publishing form for OrgID '${ctx.user.orgID}'`, { error });
    throw error;
  }
};

const resetFormField = async (
  ctx: IContext,
  mileageSection: ISectionRecord,
  fieldID: string,
  logStat: string,
  // eslint-disable-next-line max-params
): Promise<string> => {
  try {
    ctx.user.orgID = mileageSection.orgID;
    ctx.logger.info(`${logStat} Resetting form field for OrgID '${mileageSection.orgID}'`, {
      user: ctx.user,
    });
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "PATCH",
      "/v3.0/{formID}/fields/{fieldID}/decorations",
      ctx,
      {
        httpOptions: {
          timeout: 30000,
        },
      },
    );
    request.pathParams = {
      formID: mileageSection.ID,
      fieldID,
    };
    request.queryParams = {
      createddatetime: mileageSection.createdDateTime,
      embedfieldproperties: true,
    };
    request.body = {
      defaultValue: "0",
    };

    const response = await request.send();
    const { createdDateTime: sectionLatestCreatedDateTime } = response;
    return sectionLatestCreatedDateTime;
  } catch (error) {
    ctx.logger.error(`Error Resetting form field for OrgID '${mileageSection.orgID}'`, { error });
    throw error;
  }
};

const main = async (): Promise<void> => {
  const input: ScriptInput = readInputSetup();

  const dbClient = new DynamoDBClient();
  const ctx = setupCtx(input);
  dbClient.setCtx(ctx);
  ctx.logger.info(`Environment ${ctx.env}`);
  try {
    ctx.logger.info(
      `Resetting reimbursement mileage field in ${ctx.env} ${input.dryRun ? "(dryRun)" : ""}...`,
    );
    const reimbursementFieldFilter = {
      orgID: standardItemsOrgID,
      property: "fields.mileage.reimbursementRate",
      type: "Field",
      isDeleted: false,
      status: "active",
    };
    const reimbursementFields = await dbClient.read<IFieldRecord>(formsFieldsTableName, {
      key: {
        ID: input.reimbursementFieldID,
      },
      filter: reimbursementFieldFilter,
    });

    if (reimbursementFields.length === 0) {
      ctx.logger.error(`ReimbursementField ${input.reimbursementFieldID} not found`);
      return;
    }

    const reimbursementField = reimbursementFields[0]!;

    const dbMileageSections = await dbClient.read<ISectionRecord>(formsFieldsTableName, {
      key: {
        ID: input.mileageSectionID,
      },
      filter: {
        orgID: { "<>": standardItemsOrgID },
        name: "Mileage Details",
        type: "Section",
        isDeleted: false,
        status: "active",
      },
    });
    ctx.logger.info(`mileageSections got from DB: ${dbMileageSections.length}`);
    const mileageSections = dbMileageSections.filter(
      filterMileageSections(input.reimbursementFieldID),
    );
    ctx.logger.info(`mileageSections with custom values to reset: ${mileageSections.length}`);

    if (!input.dryRun) {
      const backupDir = createBackup(reimbursementField, mileageSections, input.env);
      ctx.logger.info(`Backup saved into folder: ${backupDir});`);
      if (reimbursementField.defaultValue > 0) {
        reimbursementField.defaultValue = 0;
        await dbClient.write({
          tableName: formsFieldsTableName,
          itemToPut: reimbursementField,
          conditions: {
            ID: reimbursementField.ID,
            createdDateTime: reimbursementField.createdDateTime,
            ...reimbursementFieldFilter,
          },
        });
        ctx.logger.info("ReimbursementField has been reset");
      } else {
        ctx.logger.info("No need to reset ReimbursementField");
      }

      let count = 1;
      for (const mileageSection of mileageSections) {
        const sectionLatestCreatedDateTime = await resetFormField(
          ctx,
          mileageSection,
          input.reimbursementFieldID,
          `(${count}/${mileageSections.length})  - (1/2)`,
        );
        await publishForm(
          ctx,
          mileageSection.ID,
          sectionLatestCreatedDateTime,
          `(${count}/${mileageSections.length})  - (2/2)`,
        );
        count++;
      }
    }

    ctx.logger.info("Process Completed");
  } catch (err) {
    ctx.logger.error("Failed to reset reimbursement mileage fields", err);
  }
};

void main();
