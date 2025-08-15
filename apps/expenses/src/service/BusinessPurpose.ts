import { orderBy, sortBy } from "lodash";

import { Forms, type IField } from "@core/center-sdk";
import { Time, type IContext } from "@core/common";
import { ConditionOperator } from "@core/rule-builder";

export type IBusinessPurpose = {
  ID: string;
  isDeleted: boolean;
  lastExpenseTimeStamp: string;
  name: string;
  ruleIDs: string[];
};

export const PURPOSE_FIELD_PROPERTY_NAME = "purpose";

export class BusinessPurpose {
  static async getItems(ctx: IContext, returnObjects: boolean, userID: string) {
    const { orgID } = ctx.user;
    if (!orgID) throw new Error("No orgID specified on the calling user's profile.");

    try {
      const [purposeField]: IField[] = await Forms.getExpenseFields(ctx, {
        filter: `property[eq]:${PURPOSE_FIELD_PROPERTY_NAME}`,
        insertListItems: false,
        showDeleted: true,
        orgID,
        showCenterManagedFields: false,
        insertVisibilityRules: true,
      });

      const userRulesIDs = purposeField!.visibilityRules
        ?.filter(
          (rule) =>
            rule.conditions[0]?.property === "userID" &&
            rule.conditions[0].value === userID &&
            rule.conditions[0].operator === ConditionOperator.EQ,
        )
        ?.map((rule) => rule.ID);

      if (userRulesIDs?.length === 0) {
        return {
          recent: [],
          suggested: [],
          recentFields: [],
          suggestedFields: [],
        };
      }

      const {
        items,
      }: {
        items: IBusinessPurpose[];
      } = await Forms.getListItemsListByFieldID(ctx, {
        // @ts-expect-error TS18048
        fieldID: purposeField.ID,
        body: {
          ruleids: userRulesIDs,
          limit: 1000,
        },
        orgID,
      });

      const recentPurposeNames: string[] = [];
      const recentPurposes: IBusinessPurpose[] = [];
      const suggestedPurposeNames: string[] = [];
      const suggestedPurposes: IBusinessPurpose[] = [];

      orderBy(
        items.filter((item) => !item.isDeleted),
        (o) => (o.lastExpenseTimeStamp ? new Date(o.lastExpenseTimeStamp) : false),
        ["desc"],
      ).forEach((item, index) => {
        if (index < 5) {
          recentPurposeNames.push(item.name);
          recentPurposes.push(item);
        } else {
          suggestedPurposeNames.push(item.name);
          suggestedPurposes.push(item);
        }
      });

      return returnObjects
        ? {
            recentFields: recentPurposes,
            suggestedFields: sortBy(suggestedPurposes, ["name"]),
          }
        : {
            recent: recentPurposeNames,
            suggested: sortBy(suggestedPurposeNames),
          };
    } catch (error) {
      ctx.logger.error("Error in getting Business Purpose", { error });
      throw error;
    }
  }

  static async upsert(ctx: IContext, userID: string, purposeName: string) {
    const { orgID } = ctx.user;
    if (!orgID) throw new Error("No orgID specified on the calling user's profile.");

    try {
      const [purposeField]: IField[] = await Forms.getExpenseFields(ctx, {
        filter: `property[eq]:${PURPOSE_FIELD_PROPERTY_NAME}`,
        insertListItems: false,
        showDeleted: true,
        orgID,
      });

      ctx.logger.verbose(`Looking for an existing purpose with the name '${purposeName}'...`);
      const [oldPurposeListItem] = await Forms.searchListItems(ctx, {
        searchParams: [{ property: PURPOSE_FIELD_PROPERTY_NAME, listItems: [purposeName] }],
        showDeleted: true,
      });

      const condition = {
        operator: ConditionOperator.EQ,
        property: "userID",
        value: userID,
      };

      if (oldPurposeListItem) {
        ctx.logger.verbose(
          `Updating existing purpose ${purposeName}, with ID ${oldPurposeListItem.ID}...`,
        );

        if (oldPurposeListItem.isDeleted) {
          ctx.logger.verbose(`Purpose ${purposeName} was deactivated. Re-activating...`);
          await Forms.reactiveListItems(ctx, {
            // @ts-expect-error TS18048
            fieldID: purposeField.ID,
            listItemIDs: [oldPurposeListItem.ID],
            isDeleted: false,
            orgID,
          });
          ctx.logger.verbose(`Purpose ${purposeName} re-activated successfully.`);
        }

        ctx.logger.verbose(`Updating lastExpenseTimeStamp for ${purposeName} purpose...`);
        await Forms.updateListItem(ctx, {
          // @ts-expect-error TS18048
          fieldID: purposeField.ID,
          listItemID: oldPurposeListItem.ID,
          body: {
            lastExpenseTimeStamp: Time.now(),
          },
          orgID,
        });
        ctx.logger.verbose(`lastExpenseTimeStamp for ${purposeName} purpose updated successfully.`);

        const requestBody = {
          conditions: [condition],
          if: "all",
          listItems: [oldPurposeListItem.ID],
        };

        ctx.logger.verbose(`Creating an visibility rule for user ${userID}...`);
        await Forms.addOrReplaceFieldVisibilityRule(ctx, {
          // @ts-expect-error TS18048
          fieldID: purposeField.ID,
          body: requestBody,
          orgID,
        });
        ctx.logger.verbose(`Visibility rule for user ${userID} created successfully.`);
      } else {
        ctx.logger.verbose(`Purpose not found. Creating new one for '${purposeName}'...`);

        const data = await Forms.createListItems(ctx, {
          // @ts-expect-error TS18048
          fieldID: purposeField.ID,
          values: [
            {
              name: purposeName,
              lastExpenseTimeStamp: Time.now(),
            },
          ],
          orgID,
        });

        if (data.appliedChanges.length === 0) {
          ctx.logger.warn(
            `Purpose '${purposeName}' not found by search but it is already exists. Need to check this purpose.`,
          );
        } else {
          ctx.logger.verbose(
            `Purpose '${purposeName}' created successfully. Creating an visibility rule for user ${userID}...`,
          );
          const requestBody = {
            conditions: [condition],
            if: "all",
            listItems: [data.appliedChanges[0].ID],
          };

          await Forms.addOrReplaceFieldVisibilityRule(ctx, {
            // @ts-expect-error TS18048
            fieldID: purposeField.ID,
            body: requestBody,
            orgID,
          });
          ctx.logger.verbose(`Visibility rule for user ${userID} created successfully.`);
        }
      }
    } catch (error) {
      ctx.logger.error("Error in purpose upsert", { error });
      throw error;
    }
  }

  static async findUserRuleID(
    ctx: IContext,
    {
      fieldID,
      listItemID,
      userID,
      orgID,
    }: {
      fieldID: string;
      listItemID: string;
      orgID: string;
      userID: string;
    },
  ) {
    const field = await Forms.getExpenseFieldByID(ctx, fieldID, orgID);
    const listItem = await Forms.getListItemByID(ctx, {
      listItemID,
      fieldID,
      showDeleted: true,
    });

    return field.visibilityRules
      .filter((rule) => listItem.ruleIDs.includes(rule.ID))
      .find((rule) => {
        return rule.conditions.find(
          (condition) =>
            condition.property === "userID" &&
            condition.value === userID &&
            condition.operator === ConditionOperator.EQ,
        );
      });
  }

  static async remove(
    ctx: IContext,
    {
      fieldID,
      listItemID,
      userID,
    }: {
      fieldID: string;
      listItemID: string;
      userID: string;
    },
  ) {
    const { orgID } = ctx.user;
    if (!orgID) throw new Error("No orgID specified on the calling user's profile.");

    try {
      const rule = await BusinessPurpose.findUserRuleID(ctx, {
        fieldID,
        listItemID,
        userID,
        orgID,
      });

      if (!rule) throw new Error("Visibility rule for the user not found.");

      await Forms.deleteFieldVisibilityRule(ctx, {
        fieldID,
        listItemID,
        ruleID: rule.ID,
      });
      const listItem = await Forms.getListItemByID(ctx, {
        listItemID,
        fieldID,
        showDeleted: true,
      });

      if (!listItem.ruleIDs || listItem.ruleIDs.length === 0) {
        ctx.logger.verbose(`Deactivate list item ${listItem.ID} of the field ${fieldID}`);

        // Deactivate list item if it has no ruleIDs
        await Forms.reactiveListItems(ctx, {
          fieldID,
          listItemIDs: [listItem.ID],
          isDeleted: true,
          orgID,
        });
      }

      return listItem;
    } catch (error) {
      ctx.logger.error("Error in removing Business Purpose", { error });
      throw error;
    }
  }
}
