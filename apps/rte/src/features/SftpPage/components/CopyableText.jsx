import { memo } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Icon, Tooltip } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { arePropsEqual } from "../../../utils/arePropsEqual";

const Wrapper = styled.div`
  margin: 1rem 0;
`;

const TitleStyled = styled.span`
  height: 1.25rem;
  color: ${Colors.monumental};
  font-style: normal;
  font-weight: 600;
  font-size: 0.75rem;
  line-height: 1.25rem;
  text-transform: uppercase;
  display: block;
`;

const TextStyled = styled.span`
  display: inline-block;
  font-weight: 400;
  line-height: 1.5rem;
  color: ${Colors.midnight};
`;

const CopyIconStyled = styled(Icon)`
  color: ${Colors.link_blue};
  margin-left: 0.625rem;
  font-size: 0.8125rem;
`;

const ButtonStyled = styled.button`
  border: 0;
  outline: 0;
  padding: 0;
  background: none;
  cursor: pointer;
`;

const CopyableText = ({ title, text }) => (
  <Wrapper>
    {title && <TitleStyled>{title}</TitleStyled>}
    {text && (
      <TextStyled>
        {text}
        <Tooltip title="Copy">
          <ButtonStyled onClick={() => navigator.clipboard.writeText(text)}>
            <CopyIconStyled type="copy" />
          </ButtonStyled>
        </Tooltip>
      </TextStyled>
    )}
  </Wrapper>
);

CopyableText.propTypes = {
  title: PropTypes.string.isRequired,
  text: PropTypes.string.isRequired,
};

export default memo(CopyableText, arePropsEqual);
