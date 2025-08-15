import { useEffect } from "react";
import type { WrappedFormUtils } from "antd/lib/form/Form";

import { Form, Radio } from "@core/ui-legacy";

import { CARD_TYPE } from "../../../utils/constants";
import type { CardRequest } from "../types";

const { Field: FormField } = Form;

type CardTypeFieldProps = {
  cardRequest: CardRequest;
  form: WrappedFormUtils;
};

const renderCardFormatRadios = () => (
  <>
    <Radio value={CARD_TYPE.PHYSICAL}>Physical card</Radio>
    <br />
    <Radio value={CARD_TYPE.VIRTUAL}>Virtual card</Radio>
  </>
);

const CardTypeField = ({ cardRequest, form }: CardTypeFieldProps) => {
  useEffect(() => {
    if (!form.getFieldValue("cardFormat")) {
      form.setFieldsValue({
        cardFormat: cardRequest.cardFormat || CARD_TYPE.PHYSICAL,
      });
    }
  }, [form, cardRequest.cardFormat]);

  return (
    <FormField
      {...{
        as: Radio.Group,
        options: {
          id: "cardFormat",
          rules: [
            {
              required: true,
              message: "Card type is a required field",
            },
          ],
        },
        element: {
          children: renderCardFormatRadios(),
        },
        item: {
          label: "Card type",
          form,
        },
      }}
    />
  );
};

export default CardTypeField;
