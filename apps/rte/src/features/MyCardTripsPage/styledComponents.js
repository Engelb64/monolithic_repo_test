import styled from "styled-components";

import { Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AirplaneIcon from "../../assets/imgs/airplane.svg?react";
import CarIcon from "../../assets/imgs/car.svg?react";
import LodgingIcon from "../../assets/imgs/lodging.svg?react";

export const FlexCellWrapper = styled.div`
  display: flex;
  flex-direction: column;
`;

export const DateGrayCell = styled.span`
  color: ${Colors.monumental};
  font-size: 0.8rem;
  line-height: 1.25rem;
`;

export const StyledTable = styled(Table)`
  .ant-table-thead .ant-table-row-cell-last {
    text-align: right;
  }

  .ant-table-tbody .ant-table-row td:last-child {
    text-align: right;
  }

  .ant-table-tbody .ant-table-row {
    cursor: pointer;
  }
`;

export const ColoredCell = styled.span`
  color: ${({ color }) => color};
`;

export const AirplaneStyledIcon = styled(AirplaneIcon)`
  color: ${Colors.midnight};
  width: 0.94rem;
  height: 0.94rem;
  margin-right: 1rem;
`;

export const CarStyledIcon = styled(CarIcon)`
  color: ${Colors.midnight};
  width: 0.94rem;
  height: 0.75rem;
  margin-right: 1rem;
`;

export const LodgingStyledIcon = styled(LodgingIcon)`
  color: ${Colors.midnight};
  width: 1rem;
  height: 0.813rem;
  margin-right: 1rem;
`;
