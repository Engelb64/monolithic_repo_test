import styled from "styled-components";

import { Spin } from "@core/ui-legacy";

const PdfLoadSpin = styled(({ className, spinning, children, isSmartReceipt }) => (
  <div className={className}>
    <Spin spinning={spinning} blur={isSmartReceipt}>
      {children}
    </Spin>
  </div>
))`
  ${({ isSmartReceipt }) =>
    isSmartReceipt &&
    `
    display: flex;
    align-items: center;
    justify-content: center;
    `}
  width: 100%;

  .ant-spin-container,
  .ant-spin-nested-loading,
  .ant-spin-loading {
    width: 100%;
  }
`;

export default PdfLoadSpin;
