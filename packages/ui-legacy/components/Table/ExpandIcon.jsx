/* eslint-disable tailwindcss/no-custom-classname */
import PropTypes from "prop-types";
import styled from "styled-components";

import Colors from "../../themes/colors";
import Icon from "../Icon";

const IconWrapper = styled.button`
  border: none !important;
  background: transparent !important;
  cursor: pointer;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;

  i {
    color: ${Colors.placeholder_gray} !important;
  }

  &:focus {
    outline: 2px solid ${Colors.primary};
    outline-offset: 2px;
  }

  &:focus:not(:focus-visible) {
    outline: none;
  }
`;

const ExpandIcon = ({ expanded, expandable, onExpand, needIndentSpaced }) => {
  if (!expandable && !needIndentSpaced) return null;
  if (!expandable) return <span className="ant-table-row-expand-icon ant-table-row-spaced" />;
  let type;
  let ariaLabel;
  if (expanded) {
    type = "caret-down";
    ariaLabel = "Collapse row";
  } else {
    type = "caret-right";
    ariaLabel = "Expand row";
  }
  return (
    <IconWrapper
      type="button"
      onClick={onExpand}
      className="ant-table-row-expand-icon"
      aria-label={ariaLabel}
      aria-expanded={expanded}
    >
      <Icon type={type} aria-hidden="true" />
    </IconWrapper>
  );
};

ExpandIcon.propTypes = {
  expanded: PropTypes.bool,
  expandable: PropTypes.bool,
  needIndentSpaced: PropTypes.bool,
  onExpand: PropTypes.func,
};

export default ExpandIcon;
