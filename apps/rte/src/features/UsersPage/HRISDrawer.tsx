import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import noop from "lodash/noop";
import { useHistory } from "react-router-dom";
import styled from "styled-components";

import { Badge, Button, Checkbox, Drawer, Heading, Notifier, Tabs } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { useChannel } from "../../common/useChannel";
import {
  deactivateEmployees,
  getEmployeesToDeactivateQueryKey,
  getEmployeesToOnboardQueryKey,
  onboardEmployees,
  type Employee,
  type EmployeeToDeactivate,
  type EmployeeToOnboard,
  type OrgConfig,
} from "../../services/rest/hris";
import { HRIS } from "../../utils/routes";
import { hasAllowedEmail, hasAllowedFirstName, hasAllowedLastName } from "./hris/employee";
import { EmployeeList } from "./hris/EmployeeList";
import { TeamSelector } from "./hris/TeamSelector";

const DeselectCheckboxWrapper = styled.span`
  display: flex;
  column-gap: 0.5rem;
`;

const TabPaneStyled = styled(Tabs.TabPane)`
  flex-grow: 1;
  overflow: hidden;
  height: 100%;
`;

const DrawerStyled = styled(Drawer)`
  .ant-drawer-content {
    height: 100%;

    .ant-drawer-wrapper-body {
      padding: 2.5rem;
      padding-bottom: 0;
      row-gap: 1rem;
      display: grid;
      grid-template-rows: auto 1fr;
      overflow: hidden;
      height: 100%;
    }
  }

  .ant-drawer-header {
    padding: 0;

    button {
      height: 100%;
      width: fit-content;
      line-height: 1;
    }
  }

  .ant-drawer-body {
    max-height: calc(100vh - 110px);
    display: grid;
    grid-template-rows: auto 1fr auto;
    height: 100%;
    min-height: calc(100% - 40px);
    padding: 0;
  }

  .ant-drawer-close-x {
    font-size: 1.125rem;
  }
`;

const ToastMessage = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;

  button {
    height: 1rem;

    span {
      text-decoration: underline;
    }
  }
`;

const StyledLinkButton = styled(Button)`
  padding: 0;
`;
const TabsStyled = styled(Tabs)`
  display: flex;
  flex-direction: column;
  height: 100%;

  & .ant-tabs-top-bar {
    border-bottom: 0;
  }

  & .ant-tabs-content {
    height: 100%;
  }
`;

const Buttons = styled.div`
  padding: 1rem 2.5rem;
  align-items: center;
  display: grid;
  grid-template-columns: 1fr auto auto;
  column-gap: 0.5rem;
  border-top: 1px solid ${Colors.fog_gray};
  width: calc(100% + 80px);
  margin-bottom: -1rem;
  margin-left: -2.5rem;
  margin-right: -2.5rem;
`;

const ONBOARD = "ONBOARD";
const DEACTIVATE = "DEACTIVATE";

type TabKey = typeof ONBOARD | typeof DEACTIVATE;

const getContainer = () => document.body;

type OnboardingDeactivatingCompletedPusherMessage = {
  failedCount?: string;
  orgID?: string;
  succeededCount?: string;
};

type HRISDrawerProps = {
  employeesToDeactivate: EmployeeToDeactivate[];
  employeesToOnboard: EmployeeToOnboard[];
  onClose: () => void;
  orgConfig: OrgConfig;
  refetchDeactivatedEmployees: () => void;
  refetchOnboardedEmployees: () => void;
  isOpen?: boolean;
};
export const HRISDrawer = ({
  isOpen,
  onClose,
  orgConfig,
  employeesToOnboard,
  employeesToDeactivate,
  refetchOnboardedEmployees,
  refetchDeactivatedEmployees,
}: HRISDrawerProps) => {
  const channel = useChannel("hrisOrgActions", {
    variables: { orgID: orgConfig.orgId },
    isEnabled: true,
  });

  const maxOnboardingDeactivatingAllowed = 500;

  const onboardDeactivateCompletedCallback = useCallback(
    (
      isOnboarding: boolean,
      { succeededCount, failedCount }: OnboardingDeactivatingCompletedPusherMessage,
    ) => {
      const [presentTense, pastTense] = isOnboarding
        ? ["Onboard", "Onboarded"]
        : ["Deactivate", "Deactivated"];
      const employeeFormat = (count: number) => `employee${count === 1 ? "" : "s"}`;
      const [succeededCountNum, failedCountNum] = [Number(succeededCount), Number(failedCount)];

      if (!failedCountNum && !succeededCountNum) {
        Notifier.notification({
          type: "error",
          message: `Error when attempting to ${presentTense} employees.`,
        });
      } else if (!failedCountNum) {
        Notifier.notification({
          type: "success",
          message: `${pastTense} ${succeededCountNum} ${employeeFormat(succeededCountNum || 0)}!`,
        });
      } else if (!succeededCountNum) {
        Notifier.notification({
          type: "error",
          message: `Failed to ${presentTense} ${failedCountNum} ${employeeFormat(failedCountNum)}.`,
        });
      } else if (failedCountNum && succeededCountNum) {
        Notifier.notification({
          type: "plain",
          message: `${pastTense} ${succeededCountNum} ${employeeFormat(
            succeededCountNum,
          )}. Failed to ${presentTense} ${failedCountNum} ${employeeFormat(failedCountNum)}.`,
        });
      }

      if (isOnboarding) return refetchOnboardedEmployees();
      return refetchDeactivatedEmployees();
    },
    [refetchOnboardedEmployees, refetchDeactivatedEmployees],
  );

  useEffect(() => {
    if (!channel) return noop;
    channel.bind("deactivatingComplete", (data) => onboardDeactivateCompletedCallback(false, data));
    channel.bind("onboardingComplete", (data) => onboardDeactivateCompletedCallback(true, data));
    return () => {
      channel.unbind_all();
    };
  }, [channel, onboardDeactivateCompletedCallback]);

  const [activeKey, setActiveKey] = useState<TabKey>(ONBOARD);
  const [onboardSelected, setOnboardSelected] = useState(new Set<string>());
  const [filteredGroups, setFilterGroups] = useState(new Set<string>());
  const [deactivateSelected, setDeactivateSelected] = useState(new Set<string>());

  const { integrationName, orgId } = orgConfig;

  const queryClient = useQueryClient();
  const { mutate: onboardMutation } = useMutation({
    mutationFn: onboardEmployees,
    onSettled: () => {
      setOnboardSelected(new Set<string>());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: getEmployeesToOnboardQueryKey({ orgId }),
      });
    },
  });
  const { mutate: deactivateMutation } = useMutation({
    mutationFn: deactivateEmployees,
    onSettled: () => {
      setDeactivateSelected(new Set<string>());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: getEmployeesToDeactivateQueryKey({ orgId }),
      });
    },
  });

  const history = useHistory();

  const updateEmployeeProcessingStatus = useCallback(
    ({
      employeeIds,
      processingStatus,
      isDeactivate,
    }: {
      employeeIds: Set<string>;
      processingStatus: string;
      isDeactivate?: boolean;
    }) => {
      if (isDeactivate) {
        return queryClient.setQueryData<EmployeeToDeactivate[]>(
          getEmployeesToDeactivateQueryKey({ orgId }),
          (old) =>
            old?.map((oldEmp) => {
              if (!employeeIds.has(oldEmp.id)) {
                return oldEmp;
              }
              return { ...oldEmp, processingStatus };
            }),
        );
      }
      return queryClient.setQueryData<EmployeeToOnboard[]>(
        getEmployeesToOnboardQueryKey({ orgId }),
        (old) =>
          old?.map((oldEmp) => {
            if (!employeeIds.has(oldEmp.id)) {
              return oldEmp;
            }
            return { ...oldEmp, processingStatus };
          }),
      );
    },
    [orgId, queryClient],
  );

  const handleGoToIntegrationSettings = useCallback(() => {
    history.push(HRIS);
    onClose();
  }, [history, onClose]);

  const deselectAllToOnboard = useCallback(() => setOnboardSelected(new Set<string>()), []);

  const deselectAllToDeactivate = useCallback(() => setDeactivateSelected(new Set<string>()), []);

  const handleTabChange = useCallback((key: string) => {
    setActiveKey(key === ONBOARD ? ONBOARD : DEACTIVATE);
  }, []);

  const onboardErrors = useMemo(
    () =>
      employeesToOnboard.reduce(
        (acc, emp: Employee) => {
          if (!hasAllowedFirstName(emp, orgConfig)) {
            acc.push({ ...emp, issue: "Invalid First Name" });
          }
          if (!hasAllowedLastName(emp, orgConfig)) {
            acc.push({ ...emp, issue: "Invalid Last Name" });
          }
          if (!hasAllowedEmail(emp, orgConfig)) {
            acc.push({ ...emp, issue: "Email missing or invalid" });
          }
          return acc;
        },
        [] as (Employee & { issue: string })[],
      ),
    [orgConfig, employeesToOnboard],
  );

  const handleDownloadErrors = useCallback(() => {
    const rows = [
      ["First Name", "Preferred Name", "Last Name", "Work Email", "Personal Email", "Issue"],
    ].concat(
      onboardErrors.map((err) => [
        err.firstName ?? "",
        err.preferredName ?? "",
        err.lastName ?? "",
        err.workEmail ?? "",
        err.personalEmail ?? "",
        err.issue,
      ]),
    );

    const csvContent = `data:text/csv;charset=utf-8,${rows.map((e) => e.join(",")).join("\n")}`;

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "Employee Onboard Errors.csv");
    document.body.appendChild(link);

    link.click();
    link.remove();
  }, [onboardErrors]);

  const onboardTeam = useCallback(() => {
    if (onboardSelected.size > maxOnboardingDeactivatingAllowed) {
      Notifier.notification({
        type: "error",
        message: `Too many members selected for Onboarding. Selected member count of ${onboardSelected.size} exceeds the allowed amount of ${maxOnboardingDeactivatingAllowed}`,
      });

      return;
    }

    const onboard = () =>
      onboardMutation({
        employeeIds: [...onboardSelected],
      });

    updateEmployeeProcessingStatus({
      processingStatus: "ONBOARDING",
      employeeIds: onboardSelected,
    });

    const timeout = setTimeout(onboard, 5000);

    const toastId = Notifier.notification({
      type: "plain",
      message: (
        <ToastMessage>
          Onboarding {onboardSelected.size} members
          <Button
            type="blue-link"
            onClick={() => {
              clearTimeout(timeout);
              Notifier.destroy(toastId);
              updateEmployeeProcessingStatus({
                processingStatus: "READY_TO_ONBOARD",
                employeeIds: onboardSelected,
              });
            }}
          >
            Undo
          </Button>
        </ToastMessage>
      ),
      duration: 5,
      onClose: onboard,
    });
  }, [onboardSelected, onboardMutation, updateEmployeeProcessingStatus]);

  const deactivateTeam = useCallback(() => {
    if (deactivateSelected.size > maxOnboardingDeactivatingAllowed) {
      Notifier.notification({
        type: "error",
        message: `Too many members selected for Deactivating. Selected member count of ${deactivateSelected.size} exceeds the allowed amount of ${maxOnboardingDeactivatingAllowed}`,
      });

      return;
    }

    const deactivate = () =>
      deactivateMutation({
        employeeIds: [...deactivateSelected],
      });

    updateEmployeeProcessingStatus({
      processingStatus: "DEACTIVATING",
      employeeIds: deactivateSelected,
      isDeactivate: true,
    });

    const timeout = setTimeout(deactivate, 5000);

    const toastId = Notifier.notification({
      type: "plain",
      message: (
        <ToastMessage>
          Deactivating {deactivateSelected.size} members
          <Button
            type="blue-link"
            onClick={() => {
              clearTimeout(timeout);
              Notifier.destroy(toastId);
              updateEmployeeProcessingStatus({
                processingStatus: "READY_TO_DEACTIVATE",
                employeeIds: deactivateSelected,
                isDeactivate: true,
              });
            }}
          >
            Undo
          </Button>
        </ToastMessage>
      ),
      duration: 5,
      onClose: deactivate,
    });
  }, [deactivateSelected, deactivateMutation, updateEmployeeProcessingStatus]);

  const isDeactivateTab = activeKey === DEACTIVATE;
  const isOnboardTab = activeKey === ONBOARD;

  const showOnboardDeselect = isOnboardTab && !!onboardSelected.size;
  const showDeactivateDeselect = isDeactivateTab && !!deactivateSelected.size;
  const showButtons = isDeactivateTab
    ? !!employeesToDeactivate.length
    : !!employeesToOnboard.length;

  return (
    <DrawerStyled
      title={<Heading as="h2">{integrationName} Updates</Heading>}
      width={500}
      mask={false}
      closable
      destroyOnClose
      zIndex={1}
      onClose={onClose}
      visible={isOpen}
      getContainer={getContainer}
    >
      <div>
        <p>
          Review and onboard or deactivate members here. Upon deactivation all cards issued to the
          members will be closed.
          <StyledLinkButton type="blue-link" onClick={handleGoToIntegrationSettings}>
            Go to HR Connect settings
          </StyledLinkButton>
        </p>
        <TeamSelector
          numberOfFilterGroupsSelected={filteredGroups.size}
          setFilterGroups={setFilterGroups}
          employees={isOnboardTab ? employeesToOnboard : employeesToDeactivate}
        />
      </div>
      <TabsStyled animated={false} defaultActiveKey={activeKey} onChange={handleTabChange}>
        <TabPaneStyled
          key={ONBOARD}
          tab={
            <>
              Onboard &nbsp;
              <Badge
                count={employeesToOnboard.length}
                style={{
                  marginBottom: 5,
                  backgroundColor: Colors.royal,
                  paddingTop: 0,
                  lineHeight: 1.66,
                }}
              />
            </>
          }
        >
          <EmployeeList
            orgConfig={orgConfig}
            filteredGroups={filteredGroups}
            selected={onboardSelected}
            setSelected={setOnboardSelected}
            employees={employeesToOnboard}
          />
        </TabPaneStyled>
        <TabPaneStyled
          key={DEACTIVATE}
          tab={
            <>
              Deactivate &nbsp;
              <Badge
                count={employeesToDeactivate.length}
                style={{ marginBottom: 5, backgroundColor: Colors.royal }}
              />
            </>
          }
        >
          <EmployeeList
            orgConfig={orgConfig}
            filteredGroups={filteredGroups}
            selected={deactivateSelected}
            setSelected={setDeactivateSelected}
            employees={employeesToDeactivate}
          />
        </TabPaneStyled>
      </TabsStyled>
      {showButtons && (
        <Buttons>
          <div>
            {isOnboardTab && !showOnboardDeselect && !!onboardErrors.length && (
              <StyledLinkButton onClick={handleDownloadErrors} type="blue-link" icon="download">
                Employee Errors
              </StyledLinkButton>
            )}
            {showOnboardDeselect && (
              <DeselectCheckboxWrapper>
                <Checkbox indeterminate onChange={deselectAllToOnboard} />
                {onboardSelected.size}&nbsp;members selected
              </DeselectCheckboxWrapper>
            )}
            {showDeactivateDeselect && (
              <DeselectCheckboxWrapper>
                <Checkbox indeterminate onChange={deselectAllToDeactivate} />
                {deactivateSelected.size}&nbsp;members selected
              </DeselectCheckboxWrapper>
            )}
          </div>
          <Button type="quaternary" size="large" onClick={onClose}>
            Cancel
          </Button>
          {isDeactivateTab && (
            <Button
              type="danger-btn"
              size="large"
              disabled={!deactivateSelected.size}
              onClick={deactivateTeam}
            >
              Deactivate
            </Button>
          )}
          {isOnboardTab && (
            <Button
              type="primary"
              size="large"
              disabled={!onboardSelected.size}
              onClick={onboardTeam}
            >
              Add to team
            </Button>
          )}
        </Buttons>
      )}
    </DrawerStyled>
  );
};
