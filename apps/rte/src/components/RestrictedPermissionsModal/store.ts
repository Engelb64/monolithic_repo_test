/* eslint-disable no-param-reassign */
import { immer } from "zustand/middleware/immer";
import { createWithEqualityFn } from "zustand/traditional";

import { ConstrainablePermissionGroups } from "@core/access-checker";

import type { Store } from "./types";
import { mapEntity, splitByRestrictions } from "./utils";

export const useStore = createWithEqualityFn<Store>()(
  immer((set, get) => ({
    isOpen: false,
    permissionGroup: ConstrainablePermissionGroups.expenses,
    permittedEntities: [],
    restrictedEntities: [],
    onProceed: () => {},
    closeModal: () =>
      set((state) => {
        state.isOpen = false;
      }),
    checkRestrictions: ({ permissionGroup, entities, onProceed, bypass, permission, authUser }) => {
      if (bypass) {
        onProceed(entities);

        return;
      }

      const { restrictedEntities, permittedEntities } = splitByRestrictions(
        permissionGroup,
        entities,
        permission,
        authUser,
      );

      if (restrictedEntities.length === 0) {
        onProceed(permittedEntities);

        return;
      }

      set((state) => {
        state.onProceed = () => {
          get().closeModal();

          onProceed(permittedEntities);
        };

        state.isOpen = true;
        state.permissionGroup = permissionGroup;

        state.permittedEntities = permittedEntities.map((entity) =>
          mapEntity(permissionGroup, entity),
        );

        state.restrictedEntities = restrictedEntities.map((entity) =>
          mapEntity(permissionGroup, entity),
        );
      });
    },
  })),
);
