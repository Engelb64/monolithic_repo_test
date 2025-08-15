import { useCallback, useMemo, useState } from "react";
import PropTypes from "prop-types";
import styled, { css } from "styled-components";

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

import ArrowDownIcon from "../../assets/imgs/arrow_down.svg?react";
import ArrowUpIcon from "../../assets/imgs/arrow_up.svg?react";

const { Field } = Form;

const FormStyled = styled(Form)`
  width: 200px;

  .ant-form-item-label {
    label {
      font-weight: 700 !important;
    }
  }

  .ant-form-item {
    margin-bottom: 0 !important;
  }
`;

const TypesInputStyled = styled(Input)`
  .ant-input-prefix {
    right: 2.5rem !important;
    left: 0 !important;

    .anticon {
      position: absolute;
      right: -1.6rem;
    }
  }

  .ant-input {
    ${({ virtualMultiCardEnabled }) =>
      !virtualMultiCardEnabled &&
      css`
        min-height: 40px !important;
      `}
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

  ${({ virtualMultiCardEnabled }) =>
    virtualMultiCardEnabled &&
    css`
      .ant-input {
        height: 2rem;
        width: 11.75rem;
        padding: 0.38rem 1rem;
      }
    `}
`;

const IconStyled = styled(Icon)`
  ${({ virtualMultiCardEnabled }) =>
    virtualMultiCardEnabled &&
    css`
      color: ${Colors.placeholder_gray};
      font-size: 0.75rem;

      svg {
        transition: transform 0.3s;

        ${({ dropdownVisible }) =>
          dropdownVisible &&
          css`
            transform: rotate(180deg);
          `}
      }
    `}
`;

const OverlineLabelStyled = styled(OverlineLabel)`
  ${({ virtualMultiCardEnabled }) =>
    virtualMultiCardEnabled &&
    css`
      height: 2rem;
    `}
`;

const RowStyled = styled(Row)`
  max-width: 15rem !important;
`;

const HeadingStyled = styled(Heading)`
  padding-bottom: 0.5rem;
  color: ${Colors.monumental};
  font-weight: 400;
`;

const ActionsStyled = styled(Inline)`
  border-top: 1px solid ${Colors.fog_gray};
  padding-top: 0.75rem;
  margin-top: 0.75rem;
`;

const formOptions = {
  selectAll: "selectAll",
  employee: "employee",
  guest: "guest",
};

const defaultCheckboxValues = [
  {
    id: "employee",
    children: "Employee",
  },
  {
    id: "guest",
    children: "Guest",
  },
];

const nullState = {
  [formOptions.selectAll]: null,
  [formOptions.employee]: null,
  [formOptions.guest]: null,
};

const UserTypeSelect = ({ form, onChange, virtualMultiCardEnabled }) => {
  const [isOpen, setIsOpen] = useState(false);

  const getValues = useCallback(() => {
    const checkboxValues = form.getFieldsValue();
    return Object.keys(checkboxValues).reduce((acc, key) => {
      if (checkboxValues[key] && key !== formOptions.selectAll) {
        acc.push(key);
      }
      return acc;
    }, []);
  }, [form]);

  const handleSubmit = () => {
    setIsOpen(false);
    onChange(getValues());
  };

  const handleClear = () => {
    form.setFieldsValue(nullState);
    setIsOpen(false);
    handleSubmit();
  };

  const handleSelectAll = useCallback(
    (e) => {
      form.setFieldsValue({
        [formOptions.selectAll]: e.target.checked,
        [formOptions.employee]: e.target.checked,
        [formOptions.guest]: e.target.checked,
      });
    },
    [form],
  );

  const handleCheckboxChange = useCallback(
    (e) => {
      const checkboxValues = form.getFieldsValue();

      if (
        (e.target.id === formOptions.employee && checkboxValues.guest) ||
        (e.target.id === formOptions.guest && checkboxValues.employee)
      ) {
        form.setFieldsValue({
          [formOptions.selectAll]: e.target.checked,
          [e.target.id]: e.target.checked,
        });
        return;
      }

      form.setFieldsValue({ [e.target.id]: e.target.checked });
    },
    [form],
  );

  const selectedTypesCount = useMemo(() => {
    const count = getValues().length;

    return count ? `User Type (${count})` : null;
  }, [getValues]);

  const TypesSection = useMemo(() => {
    const content = defaultCheckboxValues.map(({ id, children }) => (
      <Field
        key={id}
        as={Checkbox}
        options={{
          id,
          valuePropName: "checked",
        }}
        item={{
          form,
        }}
        element={{
          children,
          onChange: handleCheckboxChange,
        }}
      />
    ));
    return (
      <>
        <HeadingStyled as="h6">Users</HeadingStyled>
        {content}
      </>
    );
  }, [form, handleCheckboxChange]);

  const renderTypesInput = () => (
    <FormStyled>
      <RowStyled>
        <Col>
          <Field
            as={Checkbox}
            options={{
              id: "selectAll",
              valuePropName: "checked",
            }}
            item={{
              form,
            }}
            element={{
              children: "Select all",
              onChange: handleSelectAll,
            }}
          />
        </Col>
      </RowStyled>
      <RowStyled>
        <Col>{TypesSection}</Col>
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
      content={renderTypesInput()}
      trigger="click"
      placement="bottomLeft"
      visible={isOpen}
      onVisibleChange={setIsOpen}
    >
      <OverlineLabelStyled
        {...{
          virtualMultiCardEnabled,
          style: {
            paddingLeft: "0.75rem",
          },
          styleLabel: {
            fontSize: "0.75rem",
          },
          styleText: {
            fontSize: "0.875rem",
            fontWeight: 700,
          },
          text: (
            <TypesInputStyled
              {...{
                virtualMultiCardEnabled,
                prefix: (
                  <IconStyled
                    {...{
                      dropdownVisible: isOpen,
                      virtualMultiCardEnabled,
                      component: isOpen && !virtualMultiCardEnabled ? ArrowUpIcon : ArrowDownIcon,
                    }}
                  />
                ),
                placeholder: "Types",
                size: "large",
                readOnly: true,
                value: selectedTypesCount,
              }}
            />
          ),
        }}
      />
    </Popover>
  );
};

UserTypeSelect.propTypes = {
  form: PropTypes.object.isRequired,
  onChange: PropTypes.func,
  virtualMultiCardEnabled: PropTypes.bool,
};

export default Form.create({})(UserTypeSelect);
