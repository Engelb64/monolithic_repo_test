import PropTypes from "prop-types";

import { Checkbox, Form, Heading } from "@core/ui-legacy";

import DataSelector from "../../../components/DataSelector";
import { GET_USERS_FOR_DROPDOWN } from "../../../services/graphql/queries";
import {
  CONTAINER_ID,
  NOTIFICATION_DECLINES_CBX,
  NOTIFICATION_DECLINES_RECIPIENTS,
  NOTIFICATION_TYPES,
} from "../constants";
import { Body } from "../styledComponents";
import { RowStyled } from "./styledComponents";

export const CardDeclines = ({ form, onChangeForm, isChecked, disabled }) => (
  <Body>
    <Heading as="h4">Card Declines</Heading>
    <Body.Text>
      Cardholders always receive decline alerts except for when a card is declined due to ‘Program
      Funds Running Low.’
      <br /> <br />
      When a card is declined due to low available card balance, a blocked merchant, or incomplete
      card program administration it can be helpful to notify recipients with FM permissions whom
      can resolve the issue.
    </Body.Text>
    <Form.Field
      as={Checkbox}
      options={{
        id: "CARD_DECLINES-isEnabled",
        valuePropName: "checked",
      }}
      item={{
        form,
      }}
      element={{
        children: "Card declines",
        onChange: onChangeForm,
        "data-testid": NOTIFICATION_DECLINES_CBX,
        disabled,
      }}
    />
    <RowStyled disabled={!isChecked(NOTIFICATION_TYPES.CARD_DECLINES)}>
      <Form.Field
        as={DataSelector}
        options={{
          id: "CARD_DECLINES-recipientsWithFullName",
          validateTrigger: "onChange",
          rules: [
            {
              required: isChecked(NOTIFICATION_TYPES.CARD_DECLINES),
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
          disabled: !isChecked(NOTIFICATION_TYPES.CARD_DECLINES) || disabled,
          autoFocus: false,
          onChange: onChangeForm,
          "data-testid": NOTIFICATION_DECLINES_RECIPIENTS,
          variables: {
            limit: 25,
            archived: false,
          },
          labelInValue: true,
        }}
      />
    </RowStyled>
  </Body>
);

CardDeclines.propTypes = {
  form: PropTypes.object,
  onChangeForm: PropTypes.func,
  isChecked: PropTypes.func,
  disabled: PropTypes.bool,
};
