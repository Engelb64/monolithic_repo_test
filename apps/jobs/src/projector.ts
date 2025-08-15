import _ from "lodash";

import type { IContext } from "@core/common";
import { EventProjector } from "@core/dynamodb";

const operationsCustomizer = (objValue, srcValue, key) => {
  if (key === "operations") {
    return _.values(_.merge({}, _.keyBy(objValue, "ID"), _.keyBy(srcValue, "ID")));
  }
};

export class JobProjector extends EventProjector<any> {
  constructor(ctx: IContext) {
    super(ctx);
    this.on("job", "create", this.upsert);
    this.on("job", "update", this.upsert);
  }

  upsert = ({ ID: key, ...data }) => {
    if (!this.projection?.key) {
      this.projection = { key };
    }
    // Avoid mixing events of different jobs
    if (this.projection.key === key) {
      _.mergeWith(this.projection, data, operationsCustomizer);
    }
  };
}
