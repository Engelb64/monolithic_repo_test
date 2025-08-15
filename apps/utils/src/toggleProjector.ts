import { applyPatch, type Operation } from "fast-json-patch";

import type { IContext } from "@core/common";
import { EventProjector } from "@core/dynamodb";

export type ITogglePatch = {
  patch: Operation[];
};

export type IFeatureToggleMap = Record<string, IToggle>;

export type IToggle = {
  enabled?: boolean;
  orgs?: Record<string, IOrgToggle>;
};

export type IOrgToggle = {
  enabled?: boolean;
  name?: string;
  users?: Record<string, IUserToggle>;
};

export type IUserToggle = {
  enabled?: boolean;
  loginID?: string;
};

export class ToggleProjector extends EventProjector<any> {
  ctx: IContext;
  constructor(context: IContext) {
    super();
    this.ctx = context;
    this.on("toggle", "create", this.createToggle);
    this.on("toggle", "patch", this.patchToggle);
  }

  async asyncProject<T>(events: any[], snapshot: IFeatureToggleMap = {}): Promise<T> {
    return this.project(snapshot, events);
  }

  patchToggle = (event: ITogglePatch) => {
    // apply in place, with validation, and prevent modifications to __proto__
    applyPatch<IFeatureToggleMap>(this.projection, event.patch, true, true, true);
  };

  createToggle = (event) => {
    this.projection = event;
  };
}
