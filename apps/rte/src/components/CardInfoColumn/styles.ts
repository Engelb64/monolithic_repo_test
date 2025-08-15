import styled from "styled-components";

import { Skeleton } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import OriginalPendingIcon from "../../assets/imgs/pending.svg?react";

export const LinkStyled = styled.a<{ $disabled: boolean }>`
  color: ${({ $disabled }) => ($disabled ? "#B2B2B2" : Colors.link_blue)} !important;
`;

export const DarkGrayLabel = styled.div`
  color: ${Colors.dark_gray};
`;

export const SupplementaryLabel = styled(DarkGrayLabel)`
  display: flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  font-weight: 550;
`;

export const PendingIcon = styled(OriginalPendingIcon)`
  height: 0.75rem;
  width: 0.75rem;
`;

export const StyledSkeleton = styled(Skeleton)`
  .ant-skeleton-paragraph {
    margin: 0;

    li {
      border-radius: 0.25rem;
    }
  }
`;
