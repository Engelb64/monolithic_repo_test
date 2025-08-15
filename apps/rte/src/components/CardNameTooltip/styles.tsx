import type AntTooltip from "antd/lib/tooltip";
import styled from "styled-components";

import { Tooltip } from "@core/ui-legacy";

const CustomTooltip = ({ className, children, ...rest }: AntTooltip["props"]) => (
  <Tooltip {...rest} {...{ overlayClassName: className }}>
    {children}
  </Tooltip>
);

export const TooltipStyled = styled(CustomTooltip)`
  font-size: 12px;
  font-style: normal;
  font-weight: 350;
  line-height: 1.25rem;
  white-space: nowrap;

  .ant-tooltip-inner {
    border-radius: 0.25rem;
    box-shadow: 0 2px 10px 0 rgb(0 0 0 / 10%);
    padding: 0.5rem 1rem;
  }
`;
