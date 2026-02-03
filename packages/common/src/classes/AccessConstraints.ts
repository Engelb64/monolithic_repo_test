import { AccessConstraints, type ConstraintsData } from "@core/access-checker";

import { type IContext } from "..";

export type { ConstraintsData } from "@core/access-checker";

const EXCLUDED_INDICES = new Set(["cache-injector-index", "templateID-statusCode-index"]);

export class Constraints extends AccessConstraints {
  // eslint-disable-next-line max-params
  public static getConstraintsData(
    ctx: IContext,
    tableName: string,
    forOp = "read",
    indexName?: string | null,
  ): ConstraintsData {
    if (indexName && EXCLUDED_INDICES.has(indexName)) {
      return null;
    }

    return super.getConstraints(ctx.user?.constraints || {}, tableName, forOp);
  }
}
