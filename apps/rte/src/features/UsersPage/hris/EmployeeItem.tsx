import { memo, useCallback } from "react";
import styled from "styled-components";

import { Checkbox, Icon, Tooltip } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import type { Employee, OrgConfig } from "../../../services/rest/hris";
import { hasAllowedEmail, hasAllowedFirstName, hasAllowedLastName } from "./employee";
import { EmployeeAvatar } from "./EmployeeAvatar";

const EmployeeItemDiv = styled.div<{ $disabled: boolean }>`
  padding: 0.5rem 0.5rem 0.5rem 0;
  display: grid;
  grid-template-columns: auto auto 1fr;
  place-items: center flex-end;
  ${({ $disabled }) => ($disabled ? "cursor: not-allowed; opacity: 0.5;" : "")}
  column-gap: 1.5rem;
`;

const Title = styled.div`
  display: flex;
  flex-direction: column;

  p {
    margin-bottom: 0;
  }
`;
export const EmployeeItem = memo(
  ({
    emp,
    idx,
    orgConfig,
    selected,
    onChange,
  }: {
    emp: Employee;
    idx: number;
    onChange: (id: string) => void;
    orgConfig: OrgConfig;
    selected: Set<string>;
  }) => {
    const { id } = emp;
    const isFirstNameValid = hasAllowedFirstName(emp, orgConfig);
    const isLastNameValid = hasAllowedLastName(emp, orgConfig);
    const isEmailValid = hasAllowedEmail(emp, orgConfig);
    const isOnboardDisabled = !(isFirstNameValid && isLastNameValid && isEmailValid);

    const isInProcess =
      emp.processingStatus === "ONBOARDING" || emp.processingStatus === "DEACTIVATING";

    const handleChange = useCallback(() => {
      onChange(id);
    }, [onChange, id]);

    return (
      <EmployeeItemDiv key={id} $disabled={isInProcess}>
        <Checkbox
          checked={selected.has(id)}
          disabled={isOnboardDisabled || isInProcess}
          onChange={handleChange}
        />
        <EmployeeAvatar employee={emp} orgConfig={orgConfig} idx={idx} />
        {isOnboardDisabled && (
          <Tooltip
            title={
              <Title>
                {!isEmailValid && <p>Email is missing or invalid</p>}
                {!isFirstNameValid && <p>First Name is missing or invalid</p>}
                {!isLastNameValid && <p>Last Name is missing or invalid</p>}
              </Title>
            }
            placement="topLeft"
          >
            <Icon
              type="exclamation-circle"
              theme="filled"
              style={{
                color: Colors.danger_red,
                marginRight: "0.375rem",
                fontSize: "1.125rem",
              }}
            />
          </Tooltip>
        )}
      </EmployeeItemDiv>
    );
  },
  (prev, next) =>
    prev.selected.has(prev.emp.id) === next.selected.has(next.emp.id) &&
    prev.emp.processingStatus === next.emp.processingStatus,
);
