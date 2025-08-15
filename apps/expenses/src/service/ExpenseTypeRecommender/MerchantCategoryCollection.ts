import type { IContext } from "@core/common";

import merchantCategories from "./data/merchant-categories.json";

export type IMerchantCategory = {
  code: string;
  description: string;
  status: boolean;
};

export class MerchantCategoryCollection extends Array<IMerchantCategory> {
  // @ts-expect-error TS2322
  private static _instance: MerchantCategoryCollection = null;
  public static get instance(): MerchantCategoryCollection {
    if (!MerchantCategoryCollection._instance) {
      MerchantCategoryCollection._instance = new MerchantCategoryCollection();
    }

    return MerchantCategoryCollection._instance;
  }

  private constructor() {
    // @ts-expect-error TS2322
    const allCategories: IMerchantCategory[] = merchantCategories;
    super(...allCategories);
  }

  get(merchantCategoryCode: string, ctx: IContext): IMerchantCategory {
    // @ts-expect-error TS2322
    const merchantCategory: IMerchantCategory = this.find((category: IMerchantCategory) => {
      return category.code === merchantCategoryCode;
    });

    //If we can't find a merchant category for this MCC, we should log a warning so we can raise an alert to add it.
    if (!merchantCategory) {
      ctx.logger.warn(
        `Merchant category for code ${merchantCategoryCode} was not found. It should be added to the JSON file.`,
      );
      // @ts-expect-error TS2322
      return null;
    }

    return merchantCategory;
  }
}
