import styled from "styled-components";

import Input from "@core/ui-legacy/components/Input";
import Colors from "@core/ui-legacy/themes/colors";

import { getBorderColor } from "../utils";

export const CardLimitInput = styled(Input)<{ $isError: boolean; $isFocused: boolean }>`
  padding: 0.15rem 0 0.15rem 0.75rem;
  width: 18.75rem;
  border-width: 1px;
  border-style: solid;
  border-color: ${({ $isFocused, $isError }) => getBorderColor($isFocused, $isError)};
  border-radius: 0.25rem;

  input {
    border: none;
    padding-left: 0;
  }

  .ant-input-group-addon {
    background: ${Colors.white};
    border: none;
  }
`;
