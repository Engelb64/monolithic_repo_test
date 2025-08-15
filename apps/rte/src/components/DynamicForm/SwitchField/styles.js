import styled from "styled-components";

import { Switch } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const Label = styled.span`
  display: inline-block;
  line-height: 1.375rem;
  margin-left: 0.44rem;
  color: ${({ checked }) => (checked ? "unset" : Colors.dark_gray)};
`;

export const SwitchStyled = styled(Switch)`
  background-color: ${({ checked }) => (checked ? Colors.link_blue : Colors.neutral)};
`;
