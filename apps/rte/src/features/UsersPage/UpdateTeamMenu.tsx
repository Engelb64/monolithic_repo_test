import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { History } from "history";
import styled from "styled-components";

import { Permissions, RoleCode } from "@core/access-checker";
import { Badge, Button, Dropdown, Icon, Menu, Modal } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ArrowDown from "../../assets/imgs/arrow_down.svg?react";
import {
  getEmployeesToDeactivate,
  getEmployeesToDeactivateQueryKey,
  getEmployeesToOnboard,
  getEmployeesToOnboardQueryKey,
  useHasHRIS,
  type Employee,
  type OrgConfig,
} from "../../services/rest/hris";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import { USER_CREATE } from "../../utils/routes";
import { selectFieldsForEmployee } from "./hris/employee";
import { HRISDrawer } from "./HRISDrawer";

type UpdateTeamProps = {
  history: History;
  orgConfig: OrgConfig;
  disabled?: boolean;
};

const StyledMenu = styled(Menu)`
  && {
    li {
      padding: 0.3125rem 0.75rem;
      font-weight: normal;
      font-size: 1rem;
      line-height: 1.375rem;
      height: unset;
      margin: unset;

      :hover {
        background-color: ${Colors.fog_gray};
      }
    }

    box-shadow: 0 2px 10px rgb(0 0 0 / 10%);
  }
`;

const StyledButton = styled(Button)`
  padding-top: 2px;
`;

const StyledArrowDown = styled(ArrowDown)`
  display: inline;
`;

const sortEmployeeFullNameCompare = (orgConfig: OrgConfig) => {
  return (employeeA: Employee, employeeB: Employee) => {
    const { name: nameA } = selectFieldsForEmployee(employeeA, orgConfig);
    const { name: nameB } = selectFieldsForEmployee(employeeB, orgConfig);

    if (!nameA || !nameB) return 0;

    const nameAUpper = nameA.toUpperCase(); // ignore upper and lowercase
    const nameBUpper = nameB.toUpperCase(); // ignore upper and lowercase
    if (nameAUpper < nameBUpper) {
      return -1;
    }
    if (nameAUpper > nameBUpper) {
      return 1;
    }
    // names must be equal
    return 0;
  };
};

export const UpdateTeam = ({ history, orgConfig, disabled }: UpdateTeamProps) => {
  const [isInitialSyncInProgressModalOpen, setIsInitialSyncInProgressModalOpen] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const hasHRIS = useHasHRIS();
  const { data: _employeesToOnboard, refetch: refetchOnboardedEmployees } = useQuery({
    queryKey: getEmployeesToOnboardQueryKey(orgConfig),
    enabled: hasHRIS && !disabled,
    queryFn: getEmployeesToOnboard,
  });

  const canImport = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.hrc.admin],
  });

  const { data: _employeesToDeactivate, refetch: refetchDeactivatedEmployees } = useQuery({
    queryKey: getEmployeesToDeactivateQueryKey(orgConfig),
    enabled: hasHRIS && !disabled,
    queryFn: getEmployeesToDeactivate,
  });

  const navigateWithOpen = (history.location.state as Record<string, boolean>)?.openHRISDrawer;

  useEffect(() => {
    if (navigateWithOpen) {
      setIsOpen(true);
    }
  }, [navigateWithOpen]);

  const employeesToOnboard = useMemo(
    () => _employeesToOnboard?.sort(sortEmployeeFullNameCompare(orgConfig)) ?? [],
    [_employeesToOnboard, orgConfig],
  );

  const employeesToDeactivate = useMemo(
    () => _employeesToDeactivate?.sort(sortEmployeeFullNameCompare(orgConfig)) ?? [],
    [_employeesToDeactivate, orgConfig],
  );

  const closeDrawer = useCallback(() => setIsOpen(false), []);

  const openDrawer = useCallback(() => {
    if (!orgConfig.initialSyncComplete) {
      setIsInitialSyncInProgressModalOpen(true);
      return;
    }
    setIsOpen(true);
    setIsDropdownOpen(false);
  }, [orgConfig.initialSyncComplete]);

  const handleVisibleChange = useCallback((flag) => setIsDropdownOpen(flag), []);

  const handleCreateUserClick = useCallback(() => {
    history.push(USER_CREATE, { creatorType: RoleCode.FM });
  }, [history]);

  const handleModalClose = useCallback(() => {
    setIsInitialSyncInProgressModalOpen(false);
  }, []);

  const count = employeesToDeactivate.length + employeesToOnboard.length;

  return (
    <>
      <Dropdown
        trigger={["click"]}
        onVisibleChange={handleVisibleChange}
        visible={isDropdownOpen}
        disabled={disabled}
        overlay={() => (
          <StyledMenu>
            <Menu.Item onClick={openDrawer} disabled={!canImport}>
              <Icon type="team" />
              Import from {orgConfig.integrationName}
            </Menu.Item>
            <Menu.Item onClick={handleCreateUserClick}>
              <Icon type="plus" />
              Create a user
            </Menu.Item>
          </StyledMenu>
        )}
      >
        <StyledButton id="update-team" size="large" type="primary">
          Update team&nbsp;&nbsp;
          <Badge
            style={{
              marginBottom: 5,
              backgroundColor: Colors.royal,
              paddingTop: 0,
            }}
            count={count}
          />
          &nbsp;
          <StyledArrowDown />
        </StyledButton>
      </Dropdown>
      <HRISDrawer
        isOpen={isOpen}
        onClose={closeDrawer}
        orgConfig={orgConfig}
        employeesToOnboard={employeesToOnboard}
        employeesToDeactivate={employeesToDeactivate}
        refetchOnboardedEmployees={refetchOnboardedEmployees}
        refetchDeactivatedEmployees={refetchDeactivatedEmployees}
      />
      <Modal
        visible={isInitialSyncInProgressModalOpen}
        width="35rem"
        title="Initial sync in progress"
        footer={
          <Button type="primary" onClick={handleModalClose}>
            Close
          </Button>
        }
      >
        The initial sync with an HR system can take 24+ hours before this feature can be used.
        Please try again later.
      </Modal>
    </>
  );
};
