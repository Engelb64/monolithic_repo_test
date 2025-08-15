import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

import DataSelector from "../../DataSelector";

export const DataSelectorStyled = styled(DataSelector)`
  .ant-select-selection__choice__disabled {
    background-color: ${Colors.cool_gray} !important;
  }
`;
