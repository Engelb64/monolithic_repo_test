import { useContext } from "react";
import _get from "lodash/get";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Form, Icon } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { MILEAGE_MODES, nextMileageMode } from "../../utils/constants";

// https://github.com/jsx-eslint/eslint-plugin-jsx-a11y/blob/main/docs/rules/anchor-is-valid.md
const LinkButton = styled.button`
  font-size: 0.75rem;
  color: ${Colors.link_blue};
  font-weight: 400;
  background-color: transparent;
  border: none;
  cursor: pointer;
  text-decoration: underline;
  display: inline;
  margin: 0;
  padding: 0;
`;

const ToggleIcon = styled(Icon)`
  height: 0.375rem;
`;

const UpRightIconLink = ({ onChange, value }) => (
  <LinkButton
    data-testid="distance-toggle"
    onClick={() => onChange(nextMileageMode[value] ?? MILEAGE_MODES.manual)}
  >
    {value === MILEAGE_MODES.byRoute ? (
      <>
        <ToggleIcon type="up" /> Manually enter distance
      </>
    ) : (
      <>
        <ToggleIcon type="right" /> Calculate distance by route
      </>
    )}
  </LinkButton>
);

const DistanceModeField = ({ field, expense }) => {
  const { defaultValue, property, isEnabled } = field;
  const { form, updateExpense, canEdit } = useContext(ExpenseDetailsContext);

  // _.get does not return defaultValue if value would be null
  const initialValue = _get(expense, property) ?? defaultValue;
  // get receipts for cleanup mapScreenshot when expense switch to 'Enter manually' mode

  if (!canEdit || !isEnabled) {
    return null;
  }

  return (
    <Form.Field
      as={UpRightIconLink}
      options={{
        id: property,
        initialValue,
        onChange: async (value) => {
          await updateExpense(field, expense.ID, { [property]: value });
        },
      }}
      item={{
        label: "",
        form,
      }}
    />
  );
};

UpRightIconLink.propTypes = {
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func,
};

DistanceModeField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
};

export default DistanceModeField;
