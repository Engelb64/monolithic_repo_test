import _ from "lodash";

import { RoleCode, Time, Utils, type IContext } from "@core/common";

import {
  CanBeUsedOnType,
  FormFieldItemType,
  Snapshots,
  Status,
  type IFormOrFieldRecord,
} from "./Snapshots";
import { type ActionDefinition, type IActionRecord } from "./Types";

export class Actions {
  static async getByOrgID({
    orgID,
    ctx,
    showDeleted,
    showCenterManagedFields,
  }: {
    ctx: IContext;
    orgID: string;
    showCenterManagedFields: boolean;
    showDeleted: boolean;
  }): Promise<IActionRecord[]> {
    const snapshotsResult = await Snapshots.getAllBy({
      orgID,
      includeDeletedFields: showDeleted,
      includeCenterManagedFields: showCenterManagedFields,
      ctx,
    });

    const actions = (snapshotsResult[FormFieldItemType.ACTION] as IActionRecord[]) || [];

    ctx.logger.verbose(`Found ${actions.length} actions in orgID ${orgID}`);
    return actions;
  }

  static async getByID(ctx: IContext, ID: string): Promise<IActionRecord> {
    const actions = (await Snapshots.getItemsBy({ itemID: ID, ctx })) as IActionRecord[];

    // @ts-expect-error TS2322
    if (actions.length === 0) return null;
    ctx.logger.verbose(`Have been found ${actions.length} actions by ID: ${ID}`);
    const orgActions = actions.filter((form) => form?.orgID === ctx.user.orgID);

    // @ts-expect-error TS2322
    return orgActions.length ? orgActions[0] : actions[0];
  }

  static async create(action: IActionRecord, orgID: string, ctx: IContext): Promise<IActionRecord> {
    action.creatorID = ctx.user.ID;
    action.orgID = orgID;
    action.createdDateTime = Time.now();

    await Snapshots.writeEventAndSnapshot({
      orgID: action.orgID,
      entityType: "action",
      eventType: "create",
      item: action as IFormOrFieldRecord,
      // @ts-expect-error TS2345
      snapshot: null,
      ctx,
    });
    return action;
  }

  static async update({
    orgID,
    action,
    updates,
    eventType,
    ctx,
  }: {
    action: IActionRecord;
    ctx: IContext;
    eventType: string;
    orgID: string;
    updates: IActionRecord;
  }) {
    //orgID: string, field: IFieldRecord, updates: any, eventType: string, ctx: IContext
    let snapshot: IActionRecord = _.cloneDeep(action);
    snapshot = {
      ...snapshot,
      ...updates,
    };

    updates.ID = action.ID;

    ctx.logger.verbose("Updating action: ", { actionID: action.ID });
    //Finally, write the event to the event store.
    await Snapshots.writeEventAndSnapshot({
      orgID,
      entityType: "action",
      eventType,
      item: updates as IFormOrFieldRecord,
      snapshot: snapshot as IFormOrFieldRecord,
      ctx,
    });
  }

  static generateActionObject(body: IActionRecord, orgID: string, ctx: IContext): IActionRecord {
    const uniqueId = Utils.newID();
    let property;
    let isCenterManaged = false;
    let isUserDefined = true;
    let creatorID = ctx.user.ID;
    const { property: bodyProp, name, description, uiType } = body;
    if (ctx.user.hasRole("CR") && bodyProp) {
      property = bodyProp;
      isCenterManaged = _.get(body, "isCenterManaged", false);
      isUserDefined = _.get(body, "isUserDefined", true);
      creatorID = _.get(body, "creatorID", ctx.user.ID);
    } else {
      // Sanitize and format name, using `_` as delimited, as `.` might be resolved as a 'property of'
      property = `customAction.${_.camelCase(name).replace(/[\W_]+/g, "")}_${uniqueId}`;
    }

    const action: IActionRecord = {
      creatorID,
      name,
      description,
      createdDateTime: Time.now(),
      isDeleted: false,
      uiType,
      ID: uniqueId,
      orgID,
      isUserDefined,
      property,
      type: FormFieldItemType.ACTION,
      canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
      isCenterManaged,
      status: Status.Active,
    };

    if (ctx.user.hasRole(RoleCode.CR)) {
      const additionalProperties = [
        "rules",
        "status",
        "canBeUsedOn",
        "valueType",
        "definition",
        "definitionParams",
        "rules",
      ];
      additionalProperties.forEach((prop) => {
        if (body[prop]) {
          action[prop] = body[prop];
        }
      });
    }

    return action;
  }

  static getUpdates(action: IActionRecord, requestBody: any) {
    const updates: any = {};

    // SchemaValidator on FormFieldUpdate will error out for extra properties found in the requestBody
    const updateableBuiltInProperties: Record<string, boolean> = {
      name: true,
      description: true,
      isDeleted: true,
      canBeUsedOn: true,
      uiType: true,
      rules: true,
      status: true,
      isUserDefined: true,
      isCenterManaged: true,
      property: true,
      definition: true,
      definitionParams: true,
    };

    for (const key in requestBody) {
      if (updateableBuiltInProperties[key]) {
        const originalValue = _.get(action, key);
        const newValue = _.get(requestBody, key);
        if (!_.isEqual(originalValue, newValue)) _.set(updates, key, newValue);
      }
    }

    return _.isEmpty(updates) ? null : updates;
  }

  static async run(definition: ActionDefinition, body: any, ctx: IContext): Promise<any> {
    const request = Utils.getLambdaServiceRequest(
      // @ts-expect-error TS2345
      definition?.service,
      3,
      0,
      definition?.method,
      definition.path,
      ctx,
    );
    if (definition?.pathParams?.length) {
      definition?.pathParams.forEach((item) => {
        Object.keys(item).forEach((key) => {
          // @ts-expect-error TS2538
          request.pathParams[key] = body[item[key]];
        });
      });
    }
    if (definition?.body) {
      request.body = definition?.body;
    }
    if (definition?.bodyParams?.length) {
      definition?.bodyParams.forEach((item) => {
        Object.keys(item).forEach((key) => {
          // @ts-expect-error TS2538
          request.body[key] = body[item[key]];
        });
      });
    }
    return request.send();
  }

  static async remove(action: IFormOrFieldRecord, ctx: IContext) {
    return Snapshots.deleteRecord(action, ctx);
  }
}
