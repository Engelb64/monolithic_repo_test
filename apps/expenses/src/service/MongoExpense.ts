import { isBoolean } from "lodash";
import type { Document, Filter, UpdateFilter } from "mongodb";

import type { IExpense, IExpenseEvent, IField } from "@core/center-sdk";
import { Time, type IContext } from "@core/common";
import { Trace } from "@core/logger";
import { MongoInstance, NoOrgDefaultTransformer, type MongoWrapper } from "@core/mongo";

import { MongoExpenseTransformer } from "./MongoExpenseTransformer";
import type { IExtendedExpense } from "./Types";

export type IListItem = {
  ID: string;
  fieldProperty: string;
  name: string;
  prevName?: string;
};

export type IOutherExpense = {
  _metaData: IMetaInfo;
  _search: ISearch;
  _sequence: number;
} & IExpense;

export type IMetaInfo = {
  fields: IField[];
  listItems: IListItem[];
};

export type ISearch = {
  ID: string;
};

export type CountType = {
  count: number;
};

export type IApiResponse<Entity> = {
  items: Entity[];
  totalCount: CountType[];
};

export class MongoExpense {
  private wrapper: MongoWrapper<IExpense> | undefined = undefined;

  private static instance: MongoInstance | undefined = undefined;

  private readonly transformer: MongoExpenseTransformer;

  constructor(private ctx: IContext) {
    this.transformer = new MongoExpenseTransformer(this.ctx);
  }

  public static getInstance(ctx: IContext): MongoInstance {
    if (!this.instance) {
      this.instance = new MongoInstance(ctx, "Center");
    }
    this.instance.setCtx(ctx);
    return this.instance;
  }

  public static async closeInstance() {
    this.instance = undefined;
    await MongoInstance.close();
  }

  private async wrapWithDatadogSpan<T>(fn: () => Promise<T>, spanName, params): Promise<T> {
    return await Trace.span(
      {
        name: spanName,
        tags: {
          mongo_method_params: JSON.stringify(params),
        },
      },
      fn,
    );
  }

  public async getWrapper(): Promise<MongoWrapper<IExpense>> {
    if (!this.wrapper) {
      const instance: MongoInstance = MongoExpense.getInstance(this.ctx);
      this.wrapper = await instance.getWrapper<IExpense>("Expense", this.transformer);
    }
    return this.wrapper;
  }

  async getAll(limit?: number): Promise<IExpense[]> {
    return await this.wrapWithDatadogSpan(
      async () => {
        const wrapper = await this.getWrapper();
        return await wrapper.findArray({}, { limit }, { includeDeleted: false });
      },
      "mongo.getAll",
      { limit },
    );
  }

  async getById(
    ID: string,
    {
      includeDeleted = false,
      preferPrimary = false,
    }: { includeDeleted?: boolean; preferPrimary?: boolean } = {},
  ): Promise<IExpense | IExtendedExpense | null> {
    const wrapper = await this.getWrapper();
    if (preferPrimary) {
      wrapper.preferPrimary();
    }
    return await wrapper.findByID(ID, undefined, { includeDeleted });
  }

  async create(expense: IExpense): Promise<IExpense> {
    const wrapper = await this.getWrapper();
    return await wrapper.insert(expense, { skipEvent: false });
  }

  async update({
    expenseID,
    orgID,
    changes,
    skipTriggerEvent,
    unsetFields,
    changeStreamTime,
  }: {
    changes: Partial<IExpense>;
    expenseID: string;
    orgID: string;
    changeStreamTime?: number;
    skipTriggerEvent?: boolean;
    unsetFields?: string[];
  }) {
    const wrapper = await this.getWrapper();
    const transformedChanges = this.transformer.transformChanges(changes, orgID);
    const skipEvent = isBoolean(skipTriggerEvent) ? skipTriggerEvent : false;
    const updates = { $set: transformedChanges };
    if (unsetFields?.length) {
      unsetFields.forEach((p) => {
        if (!updates["$unset"]) {
          updates["$unset"] = {};
        }
        updates["$unset"][p] = 1;
      });
    }

    await wrapper.updateByID(expenseID, updates, {
      skipEvent,
      useSequence: true,
      changeStreamTime,
    });
  }

  async upsert(expense: IExpense, { changeStreamTime }: { changeStreamTime?: number } = {}) {
    this.ctx.logger.verbose(`Updating expense ${expense.ID} in mongoDB`);
    const wrapper = await this.getWrapper();

    await wrapper.upsert(expense, { skipEvent: false, filterKeys: ["_id"], changeStreamTime });
  }

  async updateMany(
    filter: Filter<Document>,
    data: UpdateFilter<Document>,
    options: { arrayFilters?: Document[]; changeStreamTime?: number } = {},
  ) {
    const wrapper = await this.getWrapper();
    this.ctx.logger.verbose("Updating many expenses in mongoDB by params", {
      params: { filter, data },
    });
    await wrapper.updateMany(filter, data, options);
  }

  async delete(
    ID: string,
    { note, changeStreamTime }: { note: string; changeStreamTime?: number },
  ): Promise<void> {
    const wrapper = await this.getWrapper();
    const auditLogEntry: IExpenseEvent = {
      timeStamp: Time.now(),
      type: "delete",
      values: {
        note,
        userID: this.ctx.user.ID,
        requestID: this.ctx.requestID,
      },
    };
    await wrapper.insertToNestedArray(ID, "events", auditLogEntry);
    await wrapper.deleteByID(ID, { note, changeStreamTime });
  }

  async deleteMany(
    filter: Filter<Document>,
    { note, changeStreamTime }: { note: string; changeStreamTime?: number },
  ): Promise<void> {
    const wrapper = await this.getWrapper();
    await wrapper.deleteMany(filter, { note, changeStreamTime });
  }

  async hardDeleteMany(filter: Filter<Document>): Promise<void> {
    const wrapper = await this.getWrapper();
    await wrapper.hardDeleteMany(filter);
  }

  async findExpenses(filter: Filter<Document>): Promise<IExpense[]> {
    return await this.wrapWithDatadogSpan(
      async () => {
        const wrapper = await this.getWrapper();
        return await wrapper.findArray(filter, undefined, { includeDeleted: false });
      },
      "mongo.findExpenses",
      { filter },
    );
  }

  async aggregate<T extends Document>(pipeline: Document[], spanName?: string): Promise<T[]> {
    return await this.wrapWithDatadogSpan<T[]>(
      async () => {
        const wrapper = await this.getWrapper();
        return await wrapper.aggregateArray<T>(pipeline, { allowDiskUse: true });
      },
      `mongo.expenses.${spanName ?? "aggregate"}`,
      { pipeline },
    );
  }

  async aggregateArrayWithTransform(
    pipeline: Document[],
    spanName: string,
  ): Promise<IApiResponse<IExpense>> {
    return await this.wrapWithDatadogSpan<IApiResponse<IExpense>>(
      async () => {
        const wrapper = await this.getWrapper();
        const response = await wrapper.aggregateArrayWithTransform(pipeline, "items", {
          allowDiskUse: true,
        });
        return response as IApiResponse<IExpense>;
      },
      `mongo.expenses.transform.${spanName}`,
      { pipeline },
    );
  }

  async aggregateArrayWithProject(pipeline: Document[], spanName: string) {
    const [res] = await this.aggregate<IApiResponse<IExpense>>(pipeline, `project.${spanName}`);
    return {
      ...res,
      items:
        res?.items?.map(
          (doc: Document) => this.transformer.transformProjectedExpense(doc) as IExpense,
        ) ?? [],
    };
  }
}
