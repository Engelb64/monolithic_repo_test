import type { ISmartReceiptsRecord } from "@core/center-sdk";

type IActionDescription = {
  operator: string;
  property: string;
  value: number;
  ID?: string;
};

type IActionHandler = {
  ID: string;
  execute: ({
    action,
    entity,
  }: {
    action: IActionDescription;
    entity: ISmartReceiptsRecord;
  }) => Promise<void> | void;
  text: string;
};

const get = (obj, path) => {
  const keys = path.split(".");
  let current = obj;

  for (const key of keys) {
    if (current == null) {
      return undefined;
    }
    current = current[key];
  }

  return current;
};

const set = (obj, path, value) => {
  const keys = path.split(".");
  let current = obj;

  keys.slice(0, -1).forEach((key) => {
    if (!(key in current) || typeof current[key] !== "object") {
      current[key] = {};
    }
    current = current[key];
  });

  current[keys.at(-1)] = value;
};

const decrease: IActionHandler = {
  ID: "decrease",
  text: "Decrease",
  execute: ({
    entity,
    action,
  }: {
    action: IActionDescription;
    entity: ISmartReceiptsRecord;
  }): void => {
    const currentValue = get(entity, action.property) ?? undefined;
    const newValue = currentValue - action.value;
    set(entity, action.property, newValue);
  },
};

export class ReceiptActions {
  private static allActions: Record<string, IActionHandler> = {};

  static async execute({
    actions,
    entity,
  }: {
    actions: IActionDescription[];
    entity: ISmartReceiptsRecord;
  }): Promise<void> {
    for (const action of actions) {
      const fn: IActionHandler = ReceiptActions.getMatchingAction(action);

      if (fn) {
        await fn.execute({
          entity,
          action,
        });
      } else {
        throw new Error(`"${action.ID}" is an invalid action ID.`);
      }
    }
  }

  static canGenerateReceipt(entity: ISmartReceiptsRecord, complianceConfidenceLevel: number) {
    entity.canGenerateReceipt = entity.complianceConfidenceLevel! >= complianceConfidenceLevel;
    return entity.canGenerateReceipt;
  }

  static getMatchingAction(actionMetadata): IActionHandler {
    return ReceiptActions.allActions[actionMetadata.operator]!;
  }

  static getActionByID(id: string): IActionHandler {
    return ReceiptActions.allActions[id]!;
  }

  static register(action: IActionHandler) {
    if (ReceiptActions.allActions[action.ID]) {
      throw new Error(`Cannot register action with duplicate action ID ${action.ID}`);
    } else {
      ReceiptActions.allActions[action.ID] = action;
    }
  }
}

ReceiptActions.register(decrease);
