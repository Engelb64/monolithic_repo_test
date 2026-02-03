import { useContext } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Button } from "@core/ui-legacy";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import DynamicFormContext from "../../common/DynamicFormContext";

export const ButtonStyled = sansProps(styled, {
  decorator: true,
})(Button)`
  ${({ decorator }) => decorator}
`;

const ButtonField = ({ field }) => {
  const { name, property, decorator, options = {}, action, isEnabled } = field ?? {};

  const { actionsMap } = useContext(DynamicFormContext);

  return (
    <ButtonStyled
      {...{
        id: property,
        key: property,
        "data-testid": property,
        onClick: actionsMap[action],
        disabled: !isEnabled,
        decorator,
        "aria-label": name || options?.["aria-label"] || "Button",
        ...options,
      }}
    >
      {name}
    </ButtonStyled>
  );
};

ButtonField.propTypes = {
  entity: PropTypes.object,
  field: PropTypes.object,
};

export default ButtonField;
