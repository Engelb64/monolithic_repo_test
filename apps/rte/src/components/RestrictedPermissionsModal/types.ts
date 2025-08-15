import type { ConstrainablePermissionGroup, Permission } from "@core/access-checker";

import type { IAuthUser } from "../../features/UserInfoPage/types";
import type { ENTITIES_SECTION_MODES } from "./constants";

export type EntityDescription = {
  ID: string;
  subtitle: string;
  title: string;
};

export type BaseEntity = {
  ID: string;
};

export type CheckRestrictionsArgs<T extends BaseEntity = BaseEntity> = {
  authUser: IAuthUser;
  entities: T[];
  onProceed: (permittedEntities: T[]) => void;
  permission: Permission;
  permissionGroup: ConstrainablePermissionGroup;
  bypass?: boolean;
};

export type Store = {
  checkRestrictions: (args: CheckRestrictionsArgs) => void;
  closeModal: () => void;
  isOpen: boolean;
  onProceed: () => void;
  permissionGroup: ConstrainablePermissionGroup;
  permittedEntities: EntityDescription[];
  restrictedEntities: EntityDescription[];
};

export type EntitiesSectionMode =
  (typeof ENTITIES_SECTION_MODES)[keyof typeof ENTITIES_SECTION_MODES];
