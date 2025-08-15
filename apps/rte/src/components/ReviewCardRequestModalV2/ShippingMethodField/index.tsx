import { useState } from "react";
import type { WrappedFormUtils } from "antd/lib/form/Form";

import { Form } from "@core/ui-legacy";

import {
  ColStyled,
  FeeBody,
  FeeInfo,
  FeeLeftBlock,
  FeeRightBlock,
  FeeTitle,
  RadioGroup,
  RadioStyled,
  Warning,
} from "../../CardModals/IssueNewCardComponents/styles";
import { Field } from "../styles";
import type { CardRequest } from "../types";
import { HeadingStyled } from "./styles";

const shippingOptions = {
  STANDARD: "standard",
  PRIORITY: "priority",
};

const poBoxesAddress = /^(PO BOX|POBOX|P\.O\. BOX|P\.O\. BOX\.)/i;

const UpdatedFees = () => (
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

type ShippingMethodFieldProps = {
  cardRequest: CardRequest;
  form: WrappedFormUtils;
};

const ShippingMethodField = ({ cardRequest, form }: ShippingMethodFieldProps) => {
  const [feeStructure, setFeeStructure] = useState(false);
  const { address, address2 } = cardRequest.shippingAddress;

  const isNotValidAddress = () =>
    !!poBoxesAddress.test((address || "").trim()) || !!poBoxesAddress.test((address2 || "").trim());

  const renderShippingMethod = () => (
    <>
      <RadioStyled value={shippingOptions.STANDARD} onClick={() => setFeeStructure(false)}>
        Standard Shipping (3-4 business days)
        <span className="right">Free</span>
      </RadioStyled>
      <RadioStyled
        value={shippingOptions.PRIORITY}
        disabled={isNotValidAddress()}
        data-testid="priority-shipping"
        onClick={() => setFeeStructure(true)}
      >
        Priority Shipping (1-2 business days)
        <span className="right">Variable</span>
      </RadioStyled>
      {isNotValidAddress() ? (
        <Warning>Priority shipping is not available for PO Boxes</Warning>
      ) : null}
      {feeStructure && <UpdatedFees />}
    </>
  );

  return (
    <Field>
      <ColStyled>
        <HeadingStyled as="h6">Choose a shipping method</HeadingStyled>
        <Form.Field
          as={RadioGroup}
          options={{
            id: "shippingMethod",
            initialValue: shippingOptions.STANDARD,
          }}
          item={{
            form,
            label: "",
          }}
          element={{
            children: renderShippingMethod(),
          }}
        />
      </ColStyled>
    </Field>
  );
};

export default ShippingMethodField;
