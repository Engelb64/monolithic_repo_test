import _get from "lodash/get";
import PropTypes from "prop-types";
import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

import BaseReadOnlyField from "../ReadOnlyField";

const ReadOnlyFieldStyled = styled(BaseReadOnlyField)`
  margin-left: 0.188rem;

  & > div {
    margin-top: 0.438rem;
  }
`;

const NoValueLabel = styled.label`
  color: ${Colors.monumental};
`;

const ReadOnlyField = ({ expense, field, text }) => {
  const { isRequired = false, name = "", property } = field ?? {};
  let initialValue = text ?? _get(expense, property, null);
  if (typeof initialValue === "boolean") {
    initialValue = initialValue ? "Yes" : "No";
  }

  return (
    <ReadOnlyFieldStyled
      {...{
        required: isRequired,
        label: name ?? "",
      }}
      text={initialValue ?? <NoValueLabel>No value added</NoValueLabel>}
    />
  );
};

ReadOnlyField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
  text: PropTypes.string,
};

export default ReadOnlyField;
