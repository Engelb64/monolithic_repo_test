import PropTypes from "prop-types";
import styled from "styled-components";

import { Icon } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import DragDropImage from "../../assets/imgs/no-receipt--white.svg?react";

const DropZoneMaskWrapper = styled.div`
  top: 0;
  left: 0;
  position: absolute;
  width: 100%;
  height: 100%;
  z-index: 2;
  display: flex;
`;

const DropZoneMask = styled.div`
  position: absolute;
  width: 100%;
  height: 100%;
  background-color: ${Colors.providence_blue};
  opacity: 0.8;
`;

const DragDropIconWrapper = styled.div`
  border-radius: 50%;
  width: 7.5rem;
  height: 7.5rem;
  border: 3px solid ${Colors.white};
  color: ${Colors.white};
  z-index: 2;
  margin: auto;
  display: flex;
  position: relative;
  opacity: 1;
`;

const DragDropImageStyled = styled(DragDropImage)`
  margin: auto;
`;

const DragDropIcon = styled(Icon)`
  font-size: 2.5rem;
  position: absolute;
  left: -0.25rem;
  bottom: -0.25rem;
`;

const WholePageMask = ({ isDragging }) =>
  isDragging ? (
    <DropZoneMaskWrapper>
      <DropZoneMask />
      <DragDropIconWrapper>
        <DragDropImageStyled role="img" aria-label="Drag&amp;Drop" />
        <DragDropIcon type="plus-circle" theme="filled" />
      </DragDropIconWrapper>
    </DropZoneMaskWrapper>
  ) : null;

WholePageMask.propTypes = {
  isDragging: PropTypes.bool,
};

export default WholePageMask;
