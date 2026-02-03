import type { Document } from "mongodb";

import type { IContext } from "@core/common";

import type { TMetaProps } from "./types";

export const addMetaObject = (
  ctx: IContext,
  doc: Document & { _meta?: TMetaProps },
  {
    changeStreamTime,
    skipEvent,
  }: { changeStreamTime?: TMetaProps["lastModified"]; skipEvent?: TMetaProps["skip"] } = {},
) => {
  // Adding meta object
  if (!doc._meta) {
    doc._meta = {};
  }
  // Adding slot
  if (ctx?.alias) {
    doc._meta.alias = ctx.alias;
  }
  // Add last changed time (for EventBus)
  doc._meta.lastModified = changeStreamTime || Date.now();
  // skip event
  doc._meta.skip = skipEvent;
};
