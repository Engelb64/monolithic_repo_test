import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

import type { Role } from "@core/entitlements-sdk";

import DeleteRoleModal from "../../components/DeleteRoleModal";

type EntitlementsPageContext = {
  onDeleteRole: (role: Role) => void;
};

const PageContext = createContext<EntitlementsPageContext>({
  onDeleteRole: () => {},
});

export const EntitlementsPageProvider = ({ children }: PropsWithChildren<unknown>) => {
  const [deleteRole, setDeleteRole] = useState<Role | undefined>();

  const handleCloseDeleteRoleModal = useCallback(() => {
    setDeleteRole(undefined);
  }, []);

  const contextValue = useMemo<EntitlementsPageContext>(
    () => ({
      onDeleteRole: setDeleteRole,
    }),
    [],
  );

  return (
    <PageContext.Provider value={contextValue}>
      {children}
      <DeleteRoleModal role={deleteRole} onClose={handleCloseDeleteRoleModal} />
    </PageContext.Provider>
  );
};

export const useEntitlementsPageContext = () => {
  return useContext(PageContext);
};

export const useDeleteRole = () => {
  const { onDeleteRole } = useEntitlementsPageContext();

  return onDeleteRole;
};
