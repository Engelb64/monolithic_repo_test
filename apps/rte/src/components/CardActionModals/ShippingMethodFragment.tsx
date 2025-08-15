import { useState } from "react";
import styled from "styled-components";

import { Radio } from "@core/ui-legacy";

import { shippingOptions } from "../../utils";

const RadioStyled = styled(Radio)`
  margin-bottom: 0.3rem !important;
  display: block !important;
  width: 100%;

  i {
    display: inline !important;
    text-align: left !important;
    font-size: 14px !important;
    margin-left: 9px !important;
  }

  .ant-tooltip-inner {
    min-width: 300px !important;
    font-size: 12px !important;
  }

  .right {
    float: right;
    font-weight: 550;
  }
`;

const Warning = styled.p`
  font-size: 0.75rem;
  vertical-align: middle;
  margin-top: 0;
  margin-bottom: 0.25rem;
  margin-left: 1.5rem;
  color: rgb(0 0 0 / 25%);
`;

const FeeInfo = styled.div`
  font-size: 0.75rem;
  padding-left: 1.5rem;
  padding-top: 0.5rem;
  display: flex;
  width: 100%;
  flex-direction: column;
`;

const FeeTitle = styled.div`
  white-space: normal;
`;

const FeeBody = styled.div`
  padding-top: 0.5rem;
  display: flex;
  width: 100%;
  flex-direction: row;
  justify-content: space-between;
`;

const FeeLeftBlock = styled.div`
  display: flex;
  flex-direction: column;
  text-align: left;
`;

const FeeRightBlock = styled.div`
  display: flex;
  flex-direction: column;
  text-align: right;
  font-weight: 550;
`;

const poBoxesAddress = /^(PO BOX|POBOX|P\.O\. BOX|P\.O\. BOX\.)/i;

type ShippingMethodFragmentProps = {
  billingAddress: {
    address: string;
    address2: string;
  };
  setShippingMethod: (value: string) => void;
};

const UpdatedFeeInfoSection = () => (
  <FeeInfo>
    <FeeTitle>Priority shipping fees are based on the number of packages shipped + tax.</FeeTitle>
    <FeeBody>
      <FeeLeftBlock>
        <span>Domestic package (up to 20 cards per package)</span>
        <span>International package (up to 100 cards per package)</span>
      </FeeLeftBlock>
      <FeeRightBlock>
        <span>$30.00 + tax</span>
        <span>$80.00 + tax</span>
      </FeeRightBlock>
    </FeeBody>
  </FeeInfo>
);

export const ShippingMethodFragment = ({
  billingAddress,
  setShippingMethod,
}: ShippingMethodFragmentProps) => {
  const [feeStructure, setFeeStructure] = useState(false);

  const isNotValidAddress = () =>
    !!poBoxesAddress.test((billingAddress.address || "").trim()) ||
    !!poBoxesAddress.test((billingAddress.address2 || "").trim());

  return (
    <>
      <RadioStyled
        value={shippingOptions.STANDARD}
        onClick={() => {
          setFeeStructure(false);
          setShippingMethod(shippingOptions.STANDARD);
        }}
      >
        Standard Shipping (3-4 business days)
        <span className="right">Free</span>
      </RadioStyled>
      <RadioStyled
        value={shippingOptions.PRIORITY}
        disabled={isNotValidAddress()}
        data-testid="priority-shipping"
        onClick={() => {
          setFeeStructure(true);
          setShippingMethod(shippingOptions.PRIORITY);
        }}
      >
        Priority Shipping (1-2 business days)
        <span className="right">Variable</span>
      </RadioStyled>
      {isNotValidAddress() ? (
        <Warning>Priority shipping is not available for PO Boxes</Warning>
      ) : null}
      {feeStructure && <UpdatedFeeInfoSection />}
    </>
  );
};
