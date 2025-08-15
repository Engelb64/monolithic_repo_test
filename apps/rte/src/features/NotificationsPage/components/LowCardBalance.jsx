import PropTypes from "prop-types";

import { Checkbox, Form, Heading } from "@core/ui-legacy";

import DataSelector from "../../../components/DataSelector";
import { GET_USERS_FOR_DROPDOWN } from "../../../services/graphql/queries";
import {
  CONTAINER_ID,
  NOTIFICATION_LOWCARD_CBX,
  NOTIFICATION_LOWCARD_RECIPIENTS,
  NOTIFICATION_LOWCARD_THRESHOLD,
  NOTIFICATION_TYPES,
} from "../constants";
import { Body } from "../styledComponents";
import { RowStyled } from "./styledComponents";

export const LowCardBalance = ({ form, onChangeForm, isChecked, disabled }) => {
  const THRESHOLD_LIST = (() => {
    const arr = [];
    for (let i = 10; i <= 100; i += 10) {
      arr.push({ ID: `${i / 100}`, name: `${i}%` });
    }
    return arr;
  })();

  return (
    <Body>
      <Heading as="h4">Low Card Balance</Heading>
      <Body.Text>
        Sends a list of cardholders with card balances that are below the low balance threshold to
        the selected recipients:
      </Body.Text>
      <Form.Field
        as={Checkbox}
        options={{
          id: "LOW_CARD_BALANCE-isEnabled",
          valuePropName: "checked",
        }}
        item={{
          form,
        }}
        element={{
          children: "Low card balance",
          onChange: onChangeForm,
          "data-testid": NOTIFICATION_LOWCARD_CBX,
          disabled,
        }}
      />
      <RowStyled disabled={!isChecked(NOTIFICATION_TYPES.LOW_CARD_BALANCE)}>
        <Form.Field
          as={DataSelector}
          options={{
            id: "LOW_CARD_BALANCE-recipientsWithFullName",
            validateTrigger: "onChange",
            rules: [
              {
                required: isChecked(NOTIFICATION_TYPES.LOW_CARD_BALANCE),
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
            disabled: !isChecked(NOTIFICATION_TYPES.LOW_CARD_BALANCE) || disabled,
            autoFocus: false,
            onChange: onChangeForm,
            "data-testid": NOTIFICATION_LOWCARD_RECIPIENTS,
            variables: {
              limit: 25,
              archived: false,
            },
            labelInValue: true,
          }}
        />
        <Form.Field
          as={DataSelector}
          options={{
            id: "LOW_CARD_BALANCE-threshold",
            rules: [
              {
                required: isChecked(NOTIFICATION_TYPES.LOW_CARD_BALANCE),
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
            placeholder: "Set threshold",
            size: "large",
            parentId: CONTAINER_ID,
            children: THRESHOLD_LIST,
            disabled: !isChecked(NOTIFICATION_TYPES.LOW_CARD_BALANCE) || disabled,
            onChange: onChangeForm,
            "data-testid": NOTIFICATION_LOWCARD_THRESHOLD,
          }}
        />
      </RowStyled>
    </Body>
  );
};
LowCardBalance.propTypes = {
  form: PropTypes.object,
  onChangeForm: PropTypes.func,
  isChecked: PropTypes.func,
  disabled: PropTypes.bool,
};
