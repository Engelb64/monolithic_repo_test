import { Text } from "@core/ui";

import InfoIcon from "../../assets/imgs/info-blue.svg?react";
import PageTitle from "../../components/PageTitle";
import PageActions from "./components/PageActions";
import RoleNameInput from "./components/RoleNameInput";
import RoleWizard from "./components/RoleWizard";
import { ROLE_PAGE_MODES } from "./constants";
import { RolePageProvider, useRolePageContext } from "./context";
import PageModals from "./modals";

const EntitlementsRolePage = () => {
  const pageMode = useRolePageContext((state) => state.mode);
  const discardChanges = useRolePageContext((state) => state.discardChanges);

  return (
    <div className="flex justify-center pt-10">
      <div className="w-[65%]">
        <PageTitle
          goBackTitle="Roles & Permissions"
          goBack={discardChanges}
          layoutV2
          className="!m-0 !mb-2"
        />
        <div className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <RoleNameInput />
            <PageActions />
            <PageModals />
          </div>
          {pageMode === ROLE_PAGE_MODES.VIEW && (
            <div className="flex items-center gap-[0.625rem] rounded-lg border border-solid border-primary-400 bg-primary-200 px-3 py-4">
              <InfoIcon />
              <Text>
                This is a default role and cannot be edited. At least one user must be assigned to
                this role.
              </Text>
            </div>
          )}
          <RoleWizard />
        </div>
      </div>
    </div>
  );
};

const Wrapper = () => (
  <RolePageProvider>
    <EntitlementsRolePage />
  </RolePageProvider>
);

export default Wrapper;
