import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

export const TabsWrapper = styled.div`
  display: flex;
  padding: 0.5rem 0;
  margin: 1rem 0;
`;

TabsWrapper.tab = styled.span`
  height: 2rem;
  line-height: 1.5rem;
  color: ${({ isSelected }) => (isSelected ? Colors.link_blue : Colors.placeholder_gray)};
  font-size: 1rem;
  border-bottom: 1px solid ${({ isSelected }) => (isSelected ? Colors.link_blue : "inherit")};
  margin-right: 2rem;
  cursor: pointer;
`;

export const StyledCell = styled.span`
  display: flex;
  width: 100%;
  justify-content: center;
`;
