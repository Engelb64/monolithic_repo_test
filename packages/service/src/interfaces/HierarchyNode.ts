export type IHierarchyNode = {
  ID: string;
  parentID: string;

  children?: string[];
  isParent?: boolean;
};
