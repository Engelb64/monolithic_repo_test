import { useRef, useState } from "react";
import { debounce, isNumber, toNumber } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import {
  Button,
  Form,
  Heading,
  Icon,
  Inline,
  Input,
  InputCurrencyNumber,
  InputNumber,
  OverlineLabel,
  Popover,
} from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { convertToPennies, formatNumber } from "@core/ui-legacy/utils";

import DollarIcon from "../../assets/imgs/dollar-currency-icon.svg?react";
import SimpleButton from "../SimpleButton";

const hasValue = (v) => v !== null && v !== undefined && v !== "";

const nullRange = { min: null, max: null };

const PopoverWrapper = styled.div`
  .ant-popover-arrow {
    display: none !important;
  }

  .ant-popover {
    padding-top: 2px !important;
  }
`;

const NumericRangeStyled = styled(Input)`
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

const NumericRangeInputPanel = styled.div`
  padding: 1rem;
`;

const InputsGroup = styled.div`
  display: flex;
  align-items: center;
  margin: 1rem 0;

  input {
    font-weight: bolder !important;
  }

  .ant-form-item-label {
    display: none;
  }

  .ant-form-item {
    margin-bottom: 0 !important;
  }
`;

const ToSeparator = styled.div`
  color: ${Colors.monumental};
  margin: 0 1rem;
  min-width: 1.5rem;
  text-align: center;
`;

const ClearLink = styled(SimpleButton)`
  color: ${Colors.monumental};
`;

const ErrorMsg = styled.p`
  color: ${Colors.danger_red};
`;

const NumericRange = ({ containerID, onChange, currencyCode, transform, defaultValue, form }) => {
  const [errorMsg, setErrorMsg] = useState(null);
  const [range, setRange] = useState(defaultValue);
  const [isFormVisible, setFormVisibility] = useState(false);
  const minEl = useRef(null);
  const { min, max } = range;

  const handleErrorMsg = () => {
    const { min: n, max: x } = form.getFieldsValue();
    if (((!!n && !!x) || n === 0 || x === 0) && n > x) {
      setErrorMsg("Min should be less than or equal to Max");
      return true;
    }
    setErrorMsg(null);
    return false;
  };

  const handleErrorMsgDebounce = debounce(handleErrorMsg, 1000);

  const handleSetMinMax = (val, field) => {
    if (isFormVisible) {
      const fields = form.getFieldsValue();
      const vals = { ...fields, [field]: isNumber(val) ? toNumber(val) : null };
      setRange(vals);
      handleErrorMsgDebounce();
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    form.validateFields((err, values) => {
      if (err) {
        return;
      }
      const hasError = handleErrorMsg();
      if (!values || hasError) return;
      const { min: n, max: x } = values;
      const rawValues = {
        min: hasValue(n) ? Number.parseFloat(n) || 0 : n,
        max: hasValue(x) ? Number.parseFloat(x) || 0 : x,
      };
      let transformedVals = null;
      if (transform) {
        transformedVals = {
          min: hasValue(n) ? transform(rawValues.min) : null,
          max: hasValue(x) ? transform(rawValues.max) : null,
        };
      }
      if (onChange) onChange(transformedVals || rawValues, rawValues);
    });
  };

  const handleClear = () => {
    form.setFieldsValue(nullRange);
    setRange(nullRange);
    setErrorMsg(null);
  };

  const renderMinMaxLabel = () => {
    if (!hasValue(min) && !hasValue(max)) {
      return null;
    }
    if (currencyCode) {
      const oProps = {
        currencyCode,
        currencyDisplay: "symbol",
        style: "currency",
      };
      const formattedMin = hasValue(min)
        ? formatNumber({
            value: min,
            ...oProps,
          })
        : "";
      const formattedMax = hasValue(max)
        ? formatNumber({
            value: max,
            ...oProps,
          })
        : "";
      return `${formattedMin} – ${formattedMax}`;
    }
    return `${min || ""} – ${max || ""}`;
  };

  const renderNumericRangeInput = () => {
    const renderInput = (field) => (
      <Form.Field
        as={currencyCode ? InputCurrencyNumber : InputNumber}
        options={{ id: field }}
        item={{ label: field, form }}
        element={{
          onChange: (val) => handleSetMinMax(val, field),
          onPressEnter: (e) => {
            e.persist();
            setTimeout(() => e.target.blur(), 0);
          },
          ref: field === "min" ? minEl : null,
          autoFocus: field === "min",
          role: "textbox",
          name: field,
        }}
      />
    );

    return (
      <NumericRangeInputPanel>
        <Heading as="h5">Amount</Heading>
        <Form onSubmit={handleSubmit}>
          <InputsGroup>
            {renderInput("min")}
            <ToSeparator>to</ToSeparator>
            {renderInput("max")}
          </InputsGroup>
          {!!errorMsg && <ErrorMsg>{errorMsg}</ErrorMsg>}
          <Inline
            left={
              <ClearLink onClick={handleClear} type="button">
                Clear
              </ClearLink>
            }
            right={
              <Button type="primary" size="large" htmlType="submit">
                Apply
              </Button>
            }
          />
        </Form>
      </NumericRangeInputPanel>
    );
  };

  const onVisibleChange = (visible) => {
    if (!visible) {
      setRange(defaultValue);
      setErrorMsg(null);
    }
    form.setFieldsValue(defaultValue);
    setFormVisibility(visible);
  };

  return (
    <PopoverWrapper>
      <Popover
        content={renderNumericRangeInput()}
        trigger="click"
        placement="bottomRight"
        getPopupContainer={() => document.getElementById(containerID)}
        visible={isFormVisible}
        onVisibleChange={onVisibleChange}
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
              role="button"
              tabIndex={0}
              aria-haspopup="dialog"
              aria-expanded={isFormVisible}
              aria-label={renderMinMaxLabel() || "Filter by amount range"}
              onClick={() => setFormVisibility(true)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setFormVisibility(true);
                }
              }}
            >
              <NumericRangeStyled
                prefix={currencyCode && <Icon component={DollarIcon} />}
                placeholder="Amount Min   ~   Max"
                size="large"
                readOnly
                defaultValue={renderMinMaxLabel()}
                value={renderMinMaxLabel()}
              />
            </span>
          }
        />
      </Popover>
    </PopoverWrapper>
  );
};

NumericRange.propTypes = {
  containerID: PropTypes.string.isRequired,
  form: PropTypes.object.isRequired,
  onChange: PropTypes.func,
  currencyCode: PropTypes.string,
  defaultValue: PropTypes.shape({
    min: PropTypes.number,
    max: PropTypes.number,
  }),
  transform: PropTypes.func,
};

NumericRange.defaultProps = {
  defaultValue: nullRange,
  transform: convertToPennies,
};

export default Form.create({
  mapPropsToFields: (props) => {
    const { defaultValue } = props;
    if (!defaultValue) return null;
    const { min, max } = defaultValue;
    const formData = {
      min: Form.createFormField({ value: min }),
      max: Form.createFormField({ value: max }),
    };
    return formData;
  },
})(NumericRange);
