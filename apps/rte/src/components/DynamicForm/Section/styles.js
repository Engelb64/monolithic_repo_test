import styled from "styled-components";

import { Heading, Row } from "@core/ui-legacy";

export const HeadingStyled = styled(Heading)`
  display: inline-block;
`;

export const HeadingContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 0.25rem;
`;

export const RowStyled = styled(Row)`
  ${({ decorator }) => decorator ?? ""};
`;

export const Spacer = styled.div`
  height: 1.5rem;
`;
