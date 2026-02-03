import { useCallback, useEffect, useMemo, useState, type FC, type ReactElement } from "react";
import type { CheckboxChangeEvent } from "antd/es/checkbox";
import _isEmpty from "lodash/isEmpty";
import _isEqual from "lodash/isEqual";
import styled, { type AnyStyledComponent } from "styled-components";

import {
  Button,
  Checkbox,
  Col,
  Heading,
  Icon,
  Inline,
  Input,
  OverlineLabel,
  Popover,
  Row,
} from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ArrowDown from "../../assets/imgs/arrow_down.svg?react";
import ArrowUp from "../../assets/imgs/arrow_up.svg?react";
import { ExpenseStatuses } from "../../utils/expense";
import SearchBox from "../SearchBox";

type ISearchStatuses = {
  containerID: string;
  onApply: (statuses: string) => void;
  onClear: () => void;
  checkboxes?: { id: string; label: string }[];
  defaultStatuses?: string;
  disabledStatuses?: Record<string, boolean>;
};

const Wrapper = styled.div`
  padding: 0.2rem;
`;

const InputStyled = styled(Input as unknown as AnyStyledComponent)`
  min-width: 7.5rem;

  .ant-input-prefix {
    right: 2.5rem !important;
    left: 0 !important;
    color: ${Colors.placeholder_gray};

    .anticon {
      position: absolute;
      right: -1.6rem;
    }

    svg {
      width: 0.75rem;
      height: 0.75rem;
    }
  }

  .ant-input {
    background-color: ${Colors.bg_gray} !important;
    border-radius: 6.25rem;
    padding-left: 1rem !important;

    input::after {
      content: "";
      display: inline-block;
      width: 100%;
    }
  }

  .ant-input:not(:hover) {
    border-color: ${Colors.bg_gray} !important;
  }

  .ant-input,
  .ant-input-lg {
    background-color: red;
  }
`;

const RowStyled = styled(Row)`
  max-width: 15rem !important;
  padding-bottom: 0.75rem;
`;

const CheckBoxRowStyled = styled(Row)`
  max-width: 15rem !important;
  padding-bottom: 0.75rem;

  .ant-col {
    margin-left: -1.19rem;
    width: 117%;
    padding: 0.25rem 1.25rem;
  }
`;

const HeadingStyled = styled(Heading)`
  padding-bottom: 0.5rem;
  color: ${Colors.monumental};
  font-weight: 400;
`;

const SearchBoxStyled = styled(SearchBox)`
  .ant-input {
    border-radius: 6.25rem;
  }
`;

const ActionsStyled = styled(Inline)`
  border-top: 1px solid ${Colors.fog_gray};
  padding-top: 0.75rem;
  margin-top: 0.75rem;
`;

const defaultCheckboxValues = [
  {
    id: ExpenseStatuses.Submitted,
    label: "In Review",
  },
  {
    id: ExpenseStatuses.Approved,
    label: "Approved",
  },
  {
    id: ExpenseStatuses.Rejected,
    label: "Denied",
  },
];

const selectAllCheckboxID = "select_all_checkbox";
const searchStatusesInputID = "search_statuses_input_id";

const SearchStatuses: FC<ISearchStatuses> = ({
  checkboxes,
  containerID,
  onApply,
  onClear,
  defaultStatuses = "",
  disabledStatuses = {},
}): ReactElement => {
  const [searchWord, setSearchWord] = useState<string>("");
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isSelectAllChecked, checkSelectAll] = useState<boolean>(false);
  const [values, setValues] = useState<Record<string, boolean>>({});

  const renderedCheckboxes = useMemo(() => checkboxes || defaultCheckboxValues, [checkboxes]);

  const initDefaultValues = useCallback((statuses: string) => {
    const newValues = statuses.split(",").reduce((acc, status) => {
      if (status) {
        acc[status] = true;
      }
      return acc;
    }, {});
    if (!_isEqual(values, newValues) || _isEmpty(newValues)) {
      setValues(newValues);
      if (_isEmpty(newValues)) {
        checkSelectAll(false);
      }
    }
  }, []);

  useEffect(() => {
    initDefaultValues(defaultStatuses);
  }, [defaultStatuses, initDefaultValues]);

  const handleSubmit = () => {
    const statuses = Object.keys(values).reduce((acc, key) => {
      if (values[key]) {
        acc.push(key);
      }
      return acc;
    }, [] as string[]);

    setIsOpen(false);
    setSearchWord("");
    onApply(statuses.join(","));
  };

  const handleClear = () => {
    setValues({});
    setIsOpen(false);
    checkSelectAll(false);
    setSearchWord("");
    onClear();
  };

  const handleSearch = (event: React.ChangeEvent<HTMLInputElement>) =>
    setSearchWord(event.target.value.trim());
  const handleCheckboxChange = (event: CheckboxChangeEvent) => {
    setValues({
      ...values,
      [event.target.id!]: !values[event.target.id!],
    });
    checkSelectAll(false);
  };

  const toggleAllCheckboxes = (event: CheckboxChangeEvent) => {
    if (event.target.checked) {
      const allCheckboxes = renderedCheckboxes
        .filter((checkbox) => !disabledStatuses[checkbox.id])
        .reduce((acc, checkbox) => {
          acc[checkbox.id] = true;
          return acc;
        }, {});
      setValues(allCheckboxes);
      checkSelectAll(true);
    } else {
      setValues({});
      checkSelectAll(false);
    }
  };

  const selectedStatusesCount = useMemo(() => {
    const checked = Object.values(values).filter(Boolean);
    const count = checked.length;
    return count ? `Status (${count})` : null;
  }, [values]);

  const statusesSection = useMemo(() => {
    const content = renderedCheckboxes
      .filter(({ label }) => label.toUpperCase().includes(searchWord.toUpperCase()))
      .map(({ id, label }) => (
        <Col key={id} style={{ background: values[id] ? Colors.sky : "" }}>
          <Checkbox
            id={id}
            checked={values[id]}
            onChange={handleCheckboxChange}
            disabled={disabledStatuses[id]}
            aria-label={`Filter by status ${label}`}
          >
            {label}
          </Checkbox>
        </Col>
      ));

    if (!content.length) {
      return "Statuses not found";
    }

    return (
      <>
        <HeadingStyled as="h6">Statuses</HeadingStyled>
        {content}
      </>
    );
  }, [renderedCheckboxes, searchWord, values, disabledStatuses]);

  const renderStatuses = () => (
    <Wrapper>
      <RowStyled>
        <Col>
          <SearchBoxStyled
            id={searchStatusesInputID}
            value={searchWord}
            allowClear
            placeholder="Search statuses"
            onChange={handleSearch}
          />
        </Col>
      </RowStyled>
      <RowStyled>
        <Col>
          {!searchWord && (
            <Checkbox
              id={selectAllCheckboxID}
              checked={isSelectAllChecked}
              onChange={toggleAllCheckboxes}
              aria-label="Select all statuses"
            >
              Select all
            </Checkbox>
          )}
        </Col>
      </RowStyled>
      <CheckBoxRowStyled>{statusesSection}</CheckBoxRowStyled>
      <ActionsStyled
        left={
          <Button size="large" type="quaternary" onClick={handleClear}>
            Clear
          </Button>
        }
        right={
          <Button size="large" type="primary" onClick={handleSubmit}>
            Apply
          </Button>
        }
      />
    </Wrapper>
  );

  return (
    <Popover
      content={renderStatuses()}
      trigger="click"
      placement="bottomLeft"
      getPopupContainer={() => document.getElementById(containerID)!}
      visible={isOpen}
      onVisibleChange={setIsOpen}
    >
      <OverlineLabel
        styleLabel={{
          fontSize: "0.75rem",
        }}
        styleText={{
          fontSize: "0.875rem",
          fontWeight: "700",
        }}
        text={
          <InputStyled
            prefix={<Icon component={isOpen ? ArrowUp : ArrowDown} />}
            placeholder="Status"
            size="large"
            readOnly
            value={selectedStatusesCount}
          />
        }
      />
    </Popover>
  );
};

export default SearchStatuses;
