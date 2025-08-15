import { useContext } from "react";
import _get from "lodash/get";
import PropTypes from "prop-types";

import {
  Text,
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@core/ui";
import { Form } from "@core/ui-legacy";

import DynamicFormContext from "../../../common/DynamicFormContext";
import ReadOnlyField from "../ReadOnlyField";
import { Label, SwitchStyled } from "./styles";

const { Field } = Form;

export const RoundSwitch = ({ value, switchLabel, onChange, disabled }) => (
  <div>
    <SwitchStyled
      {...{
        disabled,
        checked: value,
        onChange,
      }}
    />
    <Label
      {...{
        checked: value,
      }}
    >
      {switchLabel}
    </Label>
  </div>
);

const SwitchField = ({ entity, field }) => {
  const { form, canEdit, onChange } = useContext(DynamicFormContext);

  const { property, name: switchLabel, isEnabled, defaultValue, readOnly } = field;

  const initialValue = _get(entity, property, defaultValue);

  if (!canEdit || readOnly) {
    return (
      <ReadOnlyField
        {...{
          entity,
          field,
        }}
      />
    );
  }

  return (
    <Field
      {...{
        as: RoundSwitch,
        options: {
          id: property,
          initialValue,
          onChange: (checked) => onChange(field, { [property]: checked }),
        },
        item: {
          form,
        },
        element: {
          switchLabel,
          disabled: !isEnabled,
        },
      }}
    />
  );
};

const SwitchFieldWrapper = ({ entity, field }) => {
  const { tooltip } = field;

  if (tooltip && !!Object.keys(tooltip).length) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <span>
              <SwitchField entity={entity} field={field} />
            </span>
          </TooltipTrigger>
          <TooltipContent className="max-w-[21.875rem] px-4 py-2 shadow-card" align="center">
            <Text color="primary-600" variant="subtext">
              {tooltip.title}
            </Text>
            <TooltipArrow className="fill-white" />
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return <SwitchField entity={entity} field={field} />;
};

RoundSwitch.propTypes = {
  value: PropTypes.bool.isRequired,
  switchLabel: PropTypes.string,
  onChange: PropTypes.func,
  disabled: PropTypes.bool,
};

SwitchField.propTypes = {
  entity: PropTypes.object,
  field: PropTypes.object,
};

export default SwitchFieldWrapper;
