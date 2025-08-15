import type AntTooltip from "antd/lib/tooltip";
import styled from "styled-components";

import { Tooltip } from "@core/ui-legacy";

const CustomTooltip = ({ className, children, placement, title }: AntTooltip["props"]) => (
  <Tooltip placement={placement} title={title} overlayClassName={className}>
    {children}
  </Tooltip>
);

export const TooltipStyled = styled(CustomTooltip)`
  font-size: 14px;

  .ant-tooltip-inner {
    border-radius: 0.25rem;
    padding: 0.5rem;
  }

  .ant-tooltip-arrow {
    display: none;
  }
`;
