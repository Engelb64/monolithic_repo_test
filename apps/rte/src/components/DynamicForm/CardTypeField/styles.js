import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

export const CardTypeChoiceContainer = styled.button`
  background-color: ${Colors.white};
  width: 100%;
  padding: 1rem 0.75rem;
  border-radius: 0.25rem;
  transition: border 150ms ease-out;
  cursor: pointer;
  border: 0.094rem solid ${({ selected }) => (selected ? Colors.link_blue : Colors.lunar_gray)};
  text-align: left;

  h3 {
    font-size: 1rem;
    line-height: 1.5rem;
    font-weight: 600;
    margin: 0;
  }

  p {
    color: ${Colors.dark_gray};
    font-size: 0.75rem;
    line-height: 1.25rem;
    margin: 0;
  }

  svg {
    margin-bottom: 0.375rem;
  }
`;

export const DisabledCardTypeChoiceContainer = styled.div`
  background-color: ${Colors.white};
  width: 100%;
  padding: 1rem 0.75rem;
  border-radius: 0.25rem;
  transition: border 150ms ease-out;
  cursor: not-allowed;
  opacity: 0.7;
  border: 0.094rem solid ${({ selected }) => (selected ? Colors.link_blue : Colors.lunar_gray)};

  h3 {
    font-size: 1rem;
    line-height: 1.5rem;
    font-weight: 600;
    margin: 0;
  }

  p {
    color: ${Colors.dark_gray};
    font-size: 0.75rem;
    line-height: 1.25rem;
    margin: 0;
  }

  svg {
    margin-bottom: 0.375rem;
  }
`;

export const Container = styled.div`
  display: flex;
  gap: 0.75rem;
`;
