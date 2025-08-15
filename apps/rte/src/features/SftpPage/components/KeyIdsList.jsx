import { memo } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Icon, Tooltip } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { arePropsEqual } from "../../../utils/arePropsEqual";

const Wrapper = styled.div`
  margin-top: 1rem;
  min-height: 2.5rem;
`;

const TitleStyled = styled.span`
  height: 1.25rem;
  color: ${Colors.monumental};
  font-style: normal;
  font-weight: 600;
  font-size: 0.75rem;
  line-height: 1.25rem;
  text-transform: uppercase;
`;

const TextStyled = styled.span`
  width: 13.125rem;
  display: flex;
  justify-content: space-between;
  font-weight: 400;
  line-height: 1.5rem;
  color: ${Colors.midnight};
`;

const DeleteIconStyled = styled(Icon)`
  color: ${Colors.danger_red};
  margin-left: 0.625rem;
  font-size: 0.8125rem;
`;

const KeyWrapper = styled.div`
  display: block;
  border: 0;
  outline: 0;
  padding: 0;
  background: none;
`;

const ButtonStyled = styled.button`
  padding: 0;
  border: 0;
  outline: 0;
  background: none;
  cursor: pointer;
`;

const KeyIdsList = ({ title, keys, isTruncate, onDeleteKey }) => {
  const getTruncatedString = (str) => {
    if (str.length > 21) {
      return `${str.slice(0, 9)}...${str.slice(-9)}`;
    }
    return str;
  };

  const renderKey = (key, truncate) => (
    <KeyWrapper key={key}>
      <TextStyled>
        {truncate ? getTruncatedString(key) : key}
        <Tooltip title="Delete">
          <ButtonStyled onClick={() => onDeleteKey(key)} data-testid={key}>
            <DeleteIconStyled type="delete" />
          </ButtonStyled>
        </Tooltip>
      </TextStyled>
    </KeyWrapper>
  );

  return (
    <Wrapper>
      {title && <TitleStyled>{title}</TitleStyled>}
      {!!keys?.length && keys.map((key) => renderKey(key, isTruncate))}
    </Wrapper>
  );
};

KeyIdsList.propTypes = {
  keys: PropTypes.array.isRequired,
  title: PropTypes.string.isRequired,
  isTruncate: PropTypes.bool.isRequired,
  onDeleteKey: PropTypes.func.isRequired,
};

export default memo(KeyIdsList, arePropsEqual);
