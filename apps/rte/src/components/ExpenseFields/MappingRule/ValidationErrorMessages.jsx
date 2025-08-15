import PropTypes from "prop-types";
import styled from "styled-components";

import { Tooltip } from "@core/ui-legacy";

import { WarningIcon } from "../../ProgressStatusIcons/StyledComponents";

const MAP_TYPE_ERROR_TO_MESSAGE = {
  invalid: {
    title: "Resolve incomplete mapping row",
    description:
      "This mapping row is missing required fields. It will not be evaluated within expenses.",
  },
  duplicated: {
    title: "Resolve duplicate conditions",
    description: "Duplicate row conditions were found elsewhere in the mapping table.",
  },
};

const WrapListErrors = styled.ul`
  font-size: 0.75rem;

  h4 {
    font-weight: bold;
  }
`;

const WrapWarningIcon = styled.div`
  padding: 0 0.25rem 0 0.75rem;
  line-height: 1.1rem;
`;

const ValidationErrorMessages = ({ errors }) => {
  const getTooltipContent = () =>
    errors &&
    errors
      .filter((error) => MAP_TYPE_ERROR_TO_MESSAGE[error])
      .map((error) => (
        <li key={error}>
          <h4>{MAP_TYPE_ERROR_TO_MESSAGE[error].title}</h4>
          <p>{MAP_TYPE_ERROR_TO_MESSAGE[error].description}</p>
        </li>
      ));

  const getMessage = () => <WrapListErrors>{getTooltipContent()}</WrapListErrors>;

  if (!errors || errors.length === 0) {
    return null;
  }
  return (
    <Tooltip title={getMessage()} placement="topLeft">
      <WrapWarningIcon>
        <WarningIcon type="exclamation-circle" theme="filled" />
      </WrapWarningIcon>
    </Tooltip>
  );
};

ValidationErrorMessages.propTypes = {
  errors: PropTypes.arrayOf(PropTypes.string),
};

export default ValidationErrorMessages;
