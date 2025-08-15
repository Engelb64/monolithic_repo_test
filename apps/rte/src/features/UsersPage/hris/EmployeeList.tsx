import { useCallback, useMemo, type Dispatch, type SetStateAction } from "react";
import styled from "styled-components";

import { Checkbox } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import type { Employee, OrgConfig } from "../../../services/rest/hris";
import { canOnboard } from "./employee";
import { EmployeeItem } from "./EmployeeItem";
import { NoMembers } from "./NoMembers";
import { SimpleBarStyled } from "./styles";

const ListHeading = styled.div`
  font-size: 0.75rem;
  font-style: normal;
  font-weight: 375;
  display: flex;
  column-gap: 1.5rem;
  padding: 0.5rem 0;
  line-height: 1.25rem;
  border-bottom: 1px solid ${Colors.fog_gray};
`;

const Wrapper = styled.div`
  overflow: auto;
  height: calc(100% - 100px);
`;

type EmployeeListProps = {
  employees: Employee[];
  filteredGroups: Set<string>;
  orgConfig: OrgConfig;
  selected: Set<string>;
  setSelected: Dispatch<SetStateAction<Set<string>>>;
};

const employeeIsInGroup = (emp: Employee, groups: Set<string>) => {
  if (!groups.size) return true;
  return !!emp.groups?.some(({ id }) => groups.has(id ?? ""));
};

const removeRestrictedCharacters = (name: string) => name.replace(/[^a-z' -]/gi, "");

export const EmployeeList = ({
  orgConfig,
  selected,
  setSelected,
  employees,
  filteredGroups,
}: EmployeeListProps) => {
  const { integrationName } = orgConfig;
  const selectableEmployees = useMemo(
    () =>
      employees.reduce<string[]>((acc, emp) => {
        const clonedEmp = structuredClone(emp);

        if (clonedEmp?.firstName)
          clonedEmp.firstName = removeRestrictedCharacters(clonedEmp.firstName);
        if (clonedEmp?.lastName)
          clonedEmp.lastName = removeRestrictedCharacters(clonedEmp.lastName);
        if (clonedEmp?.preferredName)
          clonedEmp.preferredName = removeRestrictedCharacters(clonedEmp.preferredName);

        if (canOnboard(clonedEmp, orgConfig) && employeeIsInGroup(clonedEmp, filteredGroups)) {
          acc.push(clonedEmp.id);
        }
        return acc;
      }, []),
    [orgConfig, employees, filteredGroups],
  );

  const isAllSelected = selected.size === selectableEmployees.length;

  const allSelect = useCallback(() => {
    if (isAllSelected) {
      return setSelected(new Set());
    }
    return setSelected(new Set(selectableEmployees));
  }, [isAllSelected, setSelected, selectableEmployees]);

  const onChange = useCallback(
    (id) => {
      setSelected((current) => {
        const newSet = new Set(current);
        if (newSet.has(id)) {
          newSet.delete(id);
          return newSet;
        }
        newSet.add(id);
        return newSet;
      });
    },
    [setSelected],
  );

  return (
    <>
      {!!employees.length && (
        <ListHeading>
          <Checkbox
            indeterminate={!!selected.size && !isAllSelected}
            checked={isAllSelected}
            onChange={allSelect}
          />
          {integrationName.toUpperCase()}&nbsp;MEMBER
        </ListHeading>
      )}
      <Wrapper>
        <SimpleBarStyled>
          {employees.length ? (
            <>
              {employees.map((emp, idx) => {
                if (!employeeIsInGroup(emp, filteredGroups)) return null;
                return (
                  <EmployeeItem
                    key={emp.id}
                    emp={emp}
                    idx={idx}
                    selected={selected}
                    onChange={onChange}
                    orgConfig={orgConfig}
                  />
                );
              })}
            </>
          ) : (
            <NoMembers />
          )}
        </SimpleBarStyled>
      </Wrapper>
    </>
  );
};
