import type { IHierarchyNode } from "./HierarchyNode";

export type ICostCenter = {
  name: string;
  externalID?: string;
} & IHierarchyNode;
