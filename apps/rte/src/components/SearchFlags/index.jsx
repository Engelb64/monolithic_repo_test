import { useCallback, useMemo, useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import {
  Button,
  Checkbox,
  Col,
  Form,
  Heading,
  Icon,
  Inline,
  Input,
  OverlineLabel,
  Popover,
  Row,
} from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import FilterIcon from "../../assets/imgs/flagged-filter-icon.svg?react";
import SearchBox from "../SearchBox";

const { Field } = Form;

const FormStyled = styled(Form)`
  .ant-form-item-label {
    label {
      font-weight: 700 !important;
    }
  }

  .ant-form-item {
    margin-bottom: 0 !important;
  }
`;

const FlagsInputStyled = styled(Input)`
  .ant-input-prefix {
    right: 2.5rem !important;
    left: 0 !important;

    .anticon {
      position: absolute;
      right: -1.6rem;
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

const flagTypes = {
  overdue: "overdue",
  personal: "personal",
  policyViolation: "policyViolation",
  split: "split",
  paidDirect: "Paid - Direct",
  paidIndirect: "Paid - Indirect",
  paymentError: "Payment Error",
  paymentPending: "Pending Payment",
  transferPending: "Pending Transfer",
  deniedPayment: "Denied Payment",
  unpaid: "Unpaid",
  reimbursable: "Reimbursable",
};

const extraOptions = {
  selectAll: "selectAll",
  searchFilters: "searchFilters",
};

export const nullState = {
  [extraOptions.selectAll]: null,
  [extraOptions.searchFilters]: null,
  [flagTypes.overdue]: null,
  [flagTypes.personal]: null,
  [flagTypes.policyViolation]: null,
  [flagTypes.split]: null,
  [flagTypes.paidDirect]: null,
  [flagTypes.paidIndirect]: null,
  [flagTypes.paymentError]: null,
  [flagTypes.paymentPending]: null,
  [flagTypes.transferPending]: null,
  [flagTypes.deniedPayment]: null,
  [flagTypes.unpaid]: null,
  [flagTypes.reimbursable]: null,
};

const directReimbursementCheckboxValues = [
  {
    id: flagTypes.paidDirect,
    children: flagTypes.paidDirect,
    nested: true,
  },
  {
    id: flagTypes.paymentError,
    children: flagTypes.paymentError,
    nested: true,
  },
  {
    id: flagTypes.paymentPending,
    children: flagTypes.paymentPending,
    nested: true,
  },
  {
    id: flagTypes.transferPending,
    children: flagTypes.transferPending,
    nested: true,
  },
  {
    id: flagTypes.deniedPayment,
    children: flagTypes.deniedPayment,
    nested: true,
  },
];
const reimbursementCheckboxValues = [
  {
    id: flagTypes.paidIndirect,
    children: flagTypes.paidIndirect,
    nested: true,
  },
  ...directReimbursementCheckboxValues,
  {
    id: flagTypes.unpaid,
    children: flagTypes.unpaid,
    nested: true,
  },
];

const defaultCheckboxValues = [
  {
    id: flagTypes.overdue,
    children: "Overdue",
  },
  {
    id: flagTypes.personal,
    children: "Personal",
  },
  {
    id: flagTypes.reimbursable,
    children: flagTypes.reimbursable,
  },
  ...reimbursementCheckboxValues,
  {
    id: flagTypes.policyViolation,
    children: "Policy Violation",
  },
  {
    id: flagTypes.split,
    children: "Split",
  },
];

const getMultipleCheckboxValues = (e, values) =>
  values.reduce(
    (acc, curr) => {
      acc[curr.id] = e.target.checked;
      return acc;
    },
    {
      [e.target.id]: e.target.checked,
    },
  );

const SearchFlags = ({
  containerID,
  onChange,
  form,
  defaultValue,
  showIndirectReimbursementsFilter,
  showDirectReimbursementsFilter,
}) => {
  const [searchWord, setSearchWord] = useState(null);
  const [isOpen, setIsOpen] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    form.validateFields((err, values) => {
      if (err) {
        return;
      }
      const filter = [];
      const rawFilter = {};

      const fieldsToSkip = new Set([extraOptions.searchFilters, extraOptions.selectAll]);

      Object.entries(values).forEach(([key, value]) => {
        rawFilter[key] = value;

        if (fieldsToSkip.has(key) || !value) return;

        filter.push({
          field: "bubbles",
          value: key,
          operator: "contains",
        });
      });
      if (onChange) onChange(filter, rawFilter);
      setIsOpen(false);
    });
  };

  const handleClear = (e) => {
    form.setFieldsValue(nullState);
    setIsOpen(false);
    handleSubmit(e);
    setSearchWord(null);
  };

  const handleSearch = (e) => {
    setSearchWord(e.target.value.trim());
  };

  const checkboxValues = useMemo(() => {
    let values = defaultCheckboxValues;
    if (!showIndirectReimbursementsFilter) {
      values = values.filter(
        ({ id }) => !reimbursementCheckboxValues.some((item) => item.id === id),
      );
    }
    if (!showDirectReimbursementsFilter) {
      values = values.filter(
        ({ id }) => !directReimbursementCheckboxValues.some((item) => item.id === id),
      );
    }
    // Filter checkbox values to match search word
    if (searchWord) {
      values = values.map((item) => {
        const isValueMatchSearchWord = item.children
          .toLowerCase()
          .startsWith(searchWord.toLowerCase());
        return {
          ...item,
          hidden: !isValueMatchSearchWord,
        };
      });
    }
    return values;
  }, [searchWord, showIndirectReimbursementsFilter, showDirectReimbursementsFilter]);

  const handleCheckboxChange = useCallback(
    (e) => {
      switch (e.target.id) {
        case extraOptions.selectAll: {
          const values = getMultipleCheckboxValues(e, defaultCheckboxValues);
          form.setFieldsValue(values);
          break;
        }
        case flagTypes.reimbursable: {
          const values = getMultipleCheckboxValues(e, reimbursementCheckboxValues);
          form.setFieldsValue(values);
          break;
        }
        default: {
          form.setFieldsValue({ [e.target.id]: e.target.checked });
          break;
        }
      }
      const formValues = form.getFieldsValue();
      const isAllSelected = defaultCheckboxValues.every(({ id }) => formValues?.[id]);
      const reimbursementValues = [
        ...reimbursementCheckboxValues,
        {
          id: flagTypes.reimbursable,
          children: flagTypes.reimbursable,
        },
      ];
      const isAnyReimbursementSelected = reimbursementValues.some(({ id }) => formValues[id]);
      form.setFieldsValue({
        [extraOptions.selectAll]: isAllSelected,
        [flagTypes.reimbursable]: isAnyReimbursementSelected,
      });
    },
    [form],
  );

  const selectedFlagsCount = useMemo(() => {
    const count = defaultCheckboxValues.reduce((acc, curr) => {
      if (defaultValue[curr.id]) {
        return acc + 1;
      }
      return acc;
    }, 0);
    return count ? `Flags (${count})` : null;
  }, [defaultValue]);

  const FlagsSection = useMemo(() => {
    const content = checkboxValues.map(({ id, children, nested, hidden }) => (
      <Field
        key={id}
        as={Checkbox}
        {...(hidden && {
          style: {
            display: "none",
          },
        })}
        options={{
          id,
          valuePropName: "checked",
          initialValue: defaultValue[id],
        }}
        item={{
          form,
        }}
        element={{
          children,
          onChange: handleCheckboxChange,
          "aria-label": `Filter by ${children}`,
          ...(nested && {
            style: {
              paddingLeft: "1.625rem",
            },
          }),
        }}
      />
    ));
    const hasContent = checkboxValues.some(({ hidden }) => !hidden);
    return hasContent ? (
      <>
        <HeadingStyled as="h6">Flags</HeadingStyled>
        {content}
      </>
    ) : (
      <div>Filters not found</div>
    );
  }, [checkboxValues, defaultValue, form, handleCheckboxChange]);

  const renderFlagsInput = () => (
    <FormStyled
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          setIsOpen(false);
        }
      }}
    >
      <RowStyled>
        <Col>
          <Field
            as={SearchBoxStyled}
            options={{
              id: extraOptions.searchFilters,
              initialValue: defaultValue[extraOptions.searchFilters],
            }}
            item={{
              form,
            }}
            element={{
              size: "large",
              allowClear: true,
              placeholder: "Search filters",
              onChange: handleSearch,
              autoFocus: true,
            }}
          />
        </Col>
      </RowStyled>
      <RowStyled>
        <Col>
          <Field
            as={Checkbox}
            {...(searchWord && {
              style: {
                display: "none",
              },
            })}
            options={{
              id: extraOptions.selectAll,
              valuePropName: "checked",
              initialValue: defaultValue[extraOptions.selectAll],
            }}
            item={{
              form,
            }}
            element={{
              children: "Select all",
              onChange: handleCheckboxChange,
              "aria-label": "Select all flags",
            }}
          />
        </Col>
      </RowStyled>
      <RowStyled>
        <Col>{FlagsSection}</Col>
      </RowStyled>
      <ActionsStyled
        left={
          <Button onClick={handleClear} size="large" type="quaternary">
            Clear
          </Button>
        }
        right={
          <Button type="primary" size="large" onClick={handleSubmit}>
            Apply
          </Button>
        }
      />
    </FormStyled>
  );
  return (
    <Popover
      content={renderFlagsInput()}
      trigger="click"
      placement="bottomLeft"
      getPopupContainer={() => document.querySelector(`#${containerID}`)}
      visible={isOpen}
      onVisibleChange={setIsOpen}
      destroyTooltipOnHide
    >
      <OverlineLabel
        styleLabel={{
          fontSize: "0.75rem",
          color: Colors.monumental,
        }}
        styleText={{
          fontSize: "0.875rem",
          fontWeight: 700,
        }}
        text={
          <span
            // This is the actual focusable trigger
            role="button"
            tabIndex={0}
            aria-haspopup="dialog"
            aria-expanded={isOpen}
            aria-label="Flags filterSpan"
            onClick={() => setIsOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setIsOpen(true);
              }
            }}
          >
            <FlagsInputStyled
              prefix={<Icon component={FilterIcon} />}
              placeholder="Flags"
              size="large"
              readOnly
              value={selectedFlagsCount}
            />
          </span>
        }
      />
    </Popover>
  );
};

SearchFlags.propTypes = {
  containerID: PropTypes.string.isRequired,
  form: PropTypes.object.isRequired,
  defaultValue: PropTypes.object,
  onChange: PropTypes.func,
  showIndirectReimbursementsFilter: PropTypes.bool,
  showDirectReimbursementsFilter: PropTypes.bool,
};

SearchFlags.defaultProps = {
  defaultValue: nullState,
};

export default Form.create({})(SearchFlags);
