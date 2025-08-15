import type AntTooltip from "antd/lib/tooltip";
import styled from "styled-components";

import { Tooltip } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const PurposeText = styled.div`
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  white-space: normal;
  word-break: break-all;
  position: relative;
  background-color: inherit;
`;

export const MoreDetailsContainer = styled.div`
  display: flex;
  gap: 0.25rem;
  position: absolute;
  bottom: 0;
  right: 0;
  background-color: inherit;
`;

export const MoreDetailsText = styled.div`
  display: inline;
  position: relative;
  color: ${Colors.link_blue};
  background-color: inherit;
  cursor: pointer;

  :hover {
    text-decoration: underline;
  }
`;

const CustomTooltip = ({ className, children, ...rest }: AntTooltip["props"]) => (
  <Tooltip {...rest} {...{ overlayClassName: className }}>
    {children}
  </Tooltip>
);

export const PurposeTooltip = styled(CustomTooltip)`
  width: 350px;
  max-width: 350px;
  max-height: 350px;
  font-size: 12px;
  font-style: normal;
  font-weight: 350;
  line-height: 1.25rem;

  .ant-tooltip-inner {
    border-radius: 0.25rem;
    box-shadow: 0 2px 10px 0 rgb(0 0 0 / 10%);
    padding: 0.5rem 1rem;
  }
`;
