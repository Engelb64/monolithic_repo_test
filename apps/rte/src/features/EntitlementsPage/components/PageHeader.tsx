import { useCallback } from "react";
import { useHistory } from "react-router-dom";

import { Permissions, RoleCode } from "@core/access-checker";
import { Button } from "@core/ui";

import PageTitle from "../../../components/PageTitle";
import { useIsUserEntitledTo } from "../../../utils/entitlements";
import * as Routes from "../../../utils/routes";

const PageHeader = () => {
  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.entitlements.admin],
  });

  const history = useHistory();

  const handleNewRoleClick = useCallback(() => {
    history.push(Routes.ENTITLEMENTS_ROLE_CREATE);
  }, [history]);

  return (
    <div className="flex justify-between">
      <div>
        <PageTitle className="!m-0 !mb-2">Roles & Permissions</PageTitle>
        <div className="text-[#6C7580]">Adjust permissions for roles and add members.</div>
      </div>
      <Button
        text="New role"
        iconName="Plus"
        iconPosition="left"
        size="large"
        onClick={handleNewRoleClick}
        disabled={!hasAdminAccess}
      />
    </div>
  );
};

export default PageHeader;
