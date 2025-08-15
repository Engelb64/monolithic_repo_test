import _ from "lodash";

import { EventProjector } from "@core/dynamodb";

import { entityType, eventTypes } from "./consts";

const { UPSERT, DELETE } = eventTypes;

export class FlagsProjector extends EventProjector<any> {
  constructor(ctx) {
    super(ctx);
    this.on(entityType, UPSERT, this.upsert);
    this.on(entityType, DELETE, this.delete);
  }

  upsert = (data) => {
    // If a DELETE is followed by an UPSERT then the object was resurrected or replaced
    if (!this.projection) {
      this.projection = {};
    }
    if (!this.projection[data.ID]) {
      this.projection[data.ID] = {};
    }
    _.merge(this.projection[data.ID], data);
  };

  delete = (data) => {
    if (this.projection?.[data.ID]) {
      this.projection[data.ID].isDeleted = true;
    }
  };
}
