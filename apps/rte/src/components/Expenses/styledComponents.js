import styled from "styled-components";

import { Tag } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const SentBackTag = styled(Tag)`
  && {
    border: 0.063rem solid ${Colors.danger_red};
    border-radius: 0.188rem;
    color: ${Colors.danger_red};
    font-size: 0.5rem;
    font-weight: 500;
    line-height: 0.875rem;
    letter-spacing: 0;
    margin: 0 0 0 0.5rem;
    padding: 0 0.25rem;
    text-transform: uppercase;
  }
`;

export const Wrapper = styled.div`
  display: flex;
  flex-direction: ${({ $hasSingleUse }) => ($hasSingleUse ? "column" : "row")};
`;

export const ItemWrapper = styled(Wrapper)`
  align-items: center;
  margin-top: 1.25rem;
  width: 15.625rem;
`;

export const CardInfoWrapper = styled(Wrapper)`
  flex-direction: column;
  margin-left: 0.5rem;
`;

export const CardHeader = styled.div`
  font-size: 0.75rem;
  line-height: 1.25rem;
  font-weight: 350;
`;

export const CardSubHeader = styled.div`
  font-size: 1rem;
  font-weight: 600;
`;

export const StyledRightColumn = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
`;

export const LoadingDiv = styled("div")`
  display: flex;
`;

export const LoadingText = styled("p")`
  font-size: 0.75rem;
  color: ${Colors.monumental};
  margin-left: 1em;
  margin-bottom: 0;
`;

export const Line = styled.hr`
  margin: 1rem 0;
  border: none;
  border-top: 1px solid #f0f0f0;
  width: 100%;
`;
