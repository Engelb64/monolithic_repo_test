import type { Lambda } from "@core/common";
import { MicroService } from "@core/service";

import { Transactions } from "./transactions";

export class RuleService extends MicroService {
  constructor(packageJSON: unknown, params: any) {
    super(packageJSON, params);
  }

  invoke(event: any, context: Lambda.ILambdaContext) {
    const ctx = this.createCIDContext(context);
    // @ts-expect-error this needs to be looked at
    return Transactions.restore(null, ctx);
  }
}
