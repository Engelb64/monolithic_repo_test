import { DateTime } from "luxon";

import type { IContext } from "@core/common";

export class Utils {
  ctx: IContext;

  constructor(ctx: IContext) {
    this.ctx = ctx;
  }

  static acxDateToUTC(acxDate: string): DateTime {
    return DateTime.fromSQL(acxDate, { zone: "America/Chicago" });
  }
}
