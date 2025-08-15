import PropTypes from "prop-types";

import { Checkbox, Form, Heading, InputCurrencyNumber } from "@core/ui-legacy";

import DataSelector from "../../../components/DataSelector";
import { GET_USERS_FOR_DROPDOWN } from "../../../services/graphql/queries";
import {
  CONTAINER_ID,
  NOTIFICATION_LOWFUNDS_CBX,
  NOTIFICATION_LOWFUNDS_RECIPIENTS,
  NOTIFICATION_LOWFUNDS_THRESHOLD,
  NOTIFICATION_TYPES,
} from "../constants";
import { Body } from "../styledComponents";
import { RowStyled } from "./styledComponents";

export const LowProgramFunds = ({ form, onChangeForm, isChecked, disabled }) => (
  <Body>
    <Heading as="h4">Low Program Funds</Heading>
    <Body.Text>
      Notify recipients when the card program funds account is below the threshold or when a card is
      declined due to low program funds.
    </Body.Text>
    <Form.Field
      as={Checkbox}
      options={{
        id: "LOW_PROGRAM_FUNDS-isEnabled",
        valuePropName: "checked",
      }}
      item={{
        form,
      }}
      element={{
        children: "Low program funds",
        onChange: onChangeForm,
        "data-testid": NOTIFICATION_LOWFUNDS_CBX,
        disabled,
      }}
    />
    <RowStyled disabled={!isChecked(NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS)}>
      <Form.Field
        as={DataSelector}
        options={{
          id: "LOW_PROGRAM_FUNDS-recipientsWithFullName",
          validateTrigger: "onChange",
          rules: [
            {
              required: isChecked(NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS),
              message: "Recipients is required",
            },
          ],
        }}
        item={{
          label: "Recipients",
          required: true,
          form,
        }}
        element={{
          placeholder: "Add recipients",
          allowClear: true,
          size: "large",
          mode: "multiple",
          query: GET_USERS_FOR_DROPDOWN,
          queryDataField: "simpleUsers",
          serverSearchKey: "prefix",
          optionValue: "fullName",
          parentId: CONTAINER_ID,
          disabled: !isChecked(NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS) || disabled,
          autoFocus: false,
          onChange: onChangeForm,
          "data-testid": NOTIFICATION_LOWFUNDS_RECIPIENTS,
          variables: {
            limit: 25,
            archived: false,
          },
          labelInValue: true,
        }}
      />
      <Form.Field
        as={InputCurrencyNumber}
        options={{
          id: "LOW_PROGRAM_FUNDS-threshold",
          rules: [
            {
              required: isChecked(NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS),
              message: "Threshold is required",
            },
          ],
        }}
        item={{
          label: "Low balance threshold",
          required: true,
          form,
        }}
        element={{
          placeholder: "Enter amount",
          size: "large",
          parentId: CONTAINER_ID,
          min: 0,
          disabled: !isChecked(NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS) || disabled,
          onChange: onChangeForm,
          "data-testid": NOTIFICATION_LOWFUNDS_THRESHOLD,
          currencySymbolPosition: "left",
        }}
      />
    </RowStyled>
  </Body>
);

LowProgramFunds.propTypes = {
  form: PropTypes.object,
  onChangeForm: PropTypes.func,
  isChecked: PropTypes.func,
  disabled: PropTypes.bool,
};
