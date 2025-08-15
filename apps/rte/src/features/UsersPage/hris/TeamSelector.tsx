import { useState } from "react";
import type { WrappedFormUtils } from "antd/lib/form/Form";
import styled from "styled-components";

import { Form, Popover } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ArrowDown from "../../../assets/imgs/arrow_down.svg?react";
import type { Employee } from "../../../services/rest/hris";
import { SearchFilters } from "./SearchFilters";

const HRIS_TEAM_BTN_ID = "hris-team-btn";

const getContainer = () => document.getElementById(HRIS_TEAM_BTN_ID) ?? document.body;

const FauxButton = styled.div<{ $hasSelection: boolean }>`
  border-radius: 1.875rem;
  display: flex;
  column-gap: 0.75rem;
  font-size: 0.875rem;
  align-items: center;
  border: 1px solid transparent;

  &:hover,
  :focus {
    border: 1px solid ${Colors.primary};
  }

  margin-bottom: 1rem;
  background-color: ${Colors.bg_gray};
  padding: 0.25rem 1rem;
  color: ${({ $hasSelection }) => ($hasSelection ? Colors.text : Colors.placeholder_gray)};
  cursor: pointer;
  width: fit-content;
`;

const StyledPopover = styled(Popover)`
  .ant-popover-arrow {
    display: none;
  }
`;

type TeamSelectorFormProps = {
  employees: Employee[];
  form: WrappedFormUtils;
  numberOfFilterGroupsSelected: number;
  setFilterGroups: (groups: Set<string>) => void;
};
const TeamSelectorForm = ({
  setFilterGroups,
  numberOfFilterGroupsSelected,
  employees,
  form,
}: TeamSelectorFormProps) => {
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  return (
    <StyledPopover
      content={
        <SearchFilters
          form={form}
          employees={employees}
          setIsFilterOpen={setIsFilterOpen}
          setFilterGroups={setFilterGroups}
        />
      }
      trigger="click"
      placement="bottomLeft"
      getPopupContainer={getContainer}
      visible={isFilterOpen}
      onVisibleChange={setIsFilterOpen}
    >
      <FauxButton $hasSelection={Boolean(numberOfFilterGroupsSelected)} id={HRIS_TEAM_BTN_ID}>
        {numberOfFilterGroupsSelected ? `Teams (${numberOfFilterGroupsSelected})` : "Teams"}
        <ArrowDown />
      </FauxButton>
    </StyledPopover>
  );
};

export const TeamSelector = Form.create<TeamSelectorFormProps>({})(TeamSelectorForm);
