import { useState } from "react";
import type { CheckboxChangeEvent } from "antd/lib/checkbox/Checkbox";
import type { WrappedFormUtils } from "antd/lib/form/Form";

import { Checkbox, Form, Input } from "@core/ui-legacy";

import { VALIDATION_ERRORS_VC } from "../../CardModals/IssueNewCardComponents/utils";
import type { CardRequest } from "../types";
import { Description, Row, RowItem } from "./styles";

type CustomCardNameFieldProps = {
  cardRequest: CardRequest;
  cardholder: {
    firstName: string;
    lastName: string;
  };
  form: WrappedFormUtils;
};

const CustomCardNameField = ({ cardRequest, form, cardholder }: CustomCardNameFieldProps) => {
  const [isCustomCardName, setIsCustomCardName] = useState(() => {
    if (!cardRequest.firstName && !cardRequest.lastName) {
      return false;
    }

    const cardName = `${cardRequest.firstName} ${cardRequest.lastName}`.toLowerCase();
    const cardholderName = `${cardholder.firstName} ${cardholder.lastName}`.toLowerCase();

    return cardName !== cardholderName;
  });

  const changeHandler = (e: CheckboxChangeEvent) => {
    setIsCustomCardName(e.target.checked);
  };

  return (
    <div>
      <Checkbox defaultChecked={isCustomCardName} onChange={changeHandler}>
        Customize the card name
        <br />
        {isCustomCardName && (
          <Description>
            Changing the name will require you to use the new name instead of the cardholder’s name
            for any purchases or invoices.
          </Description>
        )}
      </Checkbox>

      {isCustomCardName && (
        <Row>
          <RowItem>
            <Form.Field
              {...{
                as: Input,
                options: {
                  id: "firstName",
                  initialValue: cardRequest.firstName || cardholder.firstName,
                  rules: [
                    {
                      required: true,
                      message: VALIDATION_ERRORS_VC.EMPTY_CUSTOM_FIRST_NAME,
                    },
                    {
                      pattern: /^[A-Za-z\s]+$/,
                      message: VALIDATION_ERRORS_VC.INCORRECT_INPUT_FIRST_NAME,
                    },
                    {
                      max: 15,
                      message: VALIDATION_ERRORS_VC.FIRST_NAME_LENGTH_ERROR,
                    },
                  ],
                },
                item: {
                  label: "First name",
                  form,
                },
              }}
            />
          </RowItem>

          <RowItem>
            <Form.Field
              {...{
                as: Input,
                options: {
                  id: "lastName",
                  initialValue: cardRequest.lastName || cardholder.lastName,
                  rules: [
                    {
                      required: true,
                      message: VALIDATION_ERRORS_VC.EMPTY_CUSTOM_LAST_NAME,
                    },
                    {
                      pattern: /^[A-Za-z\s]+$/,
                      message: VALIDATION_ERRORS_VC.INCORRECT_INPUT_LAST_NAME,
                    },
                    {
                      max: 20,
                      message: VALIDATION_ERRORS_VC.LAST_NAME_LENGTH_ERROR,
                    },
                  ],
                },
                item: {
                  label: "Last name",
                  form,
                },
              }}
            />
          </RowItem>
        </Row>
      )}
    </div>
  );
};

export default CustomCardNameField;
