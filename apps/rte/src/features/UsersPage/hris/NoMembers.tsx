import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

import EmptyState from "../../../assets/imgs/expenses_empty_state.svg?react";

const NoMembersWrapper = styled.div`
  border-radius: 0.5rem;
  grid-column: 1/-1;
  height: 8.125rem;
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  background: ${Colors.bg_gray};
  color: ${Colors.dark_gray};
  justify-content: space-between;

  p {
    margin-bottom: 0;
  }
`;

const EmptyStateIcon = styled(EmptyState)`
  fill: transparent;
`;

const P = styled.p`
  color: ${Colors.monumental};
  font-size: 1rem;
  font-style: normal;
  font-weight: 350;
  line-height: 1.5;
`;

export const NoMembers = () => (
  <NoMembersWrapper>
    <EmptyStateIcon />
    <P>No members</P>
  </NoMembersWrapper>
);
