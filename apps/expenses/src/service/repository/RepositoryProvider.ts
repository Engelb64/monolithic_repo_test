import type { IContext } from "@core/common";

import type { ExpenseRepository } from "./ExpenseRepository";
import { MongoRepository } from "./MongoRepository";

export class RepositoryProvider {
  private static instance: ExpenseRepository;

  public static getInstance(ctx: IContext): ExpenseRepository {
    const ExpenseRepositoryFactory = MongoRepository;
    if (
      !RepositoryProvider.instance ||
      !(RepositoryProvider.instance instanceof ExpenseRepositoryFactory)
    ) {
      RepositoryProvider.instance = new ExpenseRepositoryFactory(ctx);
    }
    RepositoryProvider.instance.setCtx(ctx);
    return RepositoryProvider.instance;
  }
}
