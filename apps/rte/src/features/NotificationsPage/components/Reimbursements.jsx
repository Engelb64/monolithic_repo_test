import { useContext } from "react";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";

import { Checkbox, Form, Heading } from "@core/ui-legacy";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import DataSelector from "../../../components/DataSelector";
import {
  GET_DWOLLA_CUSTOMER,
  GET_ORG_DWOLLA_CUSTOMER_INFO,
  GET_USERS_FOR_DROPDOWN,
} from "../../../services/graphql/queries";
import { CONTAINER_ID } from "../constants";
import { Body } from "../styledComponents";
import { RowStyled } from "./styledComponents";

export const Reimbursements = ({ form, onChangeForm, disabled }) => {
  const authUser = useContext(AuthUserContext);
  const orgID = authUser.organization.ID;

  const { data: { orgDwollaCustomerInfo } = {} } = useQuery(GET_ORG_DWOLLA_CUSTOMER_INFO, {
    variables: {
      orgID,
    },
    fetchPolicy: "network-only",
    skip: !orgID,
  });
  const { data: { dwollaCustomer } = {} } = useQuery(GET_DWOLLA_CUSTOMER, {
    variables: {
      customerID: orgDwollaCustomerInfo?.customerID,
    },
    fetchPolicy: "network-only",
    skip: !orgDwollaCustomerInfo?.customerID,
  });

  const isBusinessVerified = dwollaCustomer?.status === "verified";

  let isDirectPolicySelected;
  if (orgDwollaCustomerInfo) {
    isDirectPolicySelected = orgDwollaCustomerInfo.isDirectReimbursable;
  }

  if (
    isBusinessVerified &&
    isDirectPolicySelected &&
    !form.getFieldValue("REIMBURSEMENTS-isEnabled")
  ) {
    //Only auto-enable if there are recipients configured
    const currentRecipients = form.getFieldValue("REIMBURSEMENTS-recipientsWithFullName");
    if (currentRecipients && currentRecipients.length > 0) {
      form.setFieldsValue({
        "REIMBURSEMENTS-isEnabled": true,
      });
    }
  }

  // Get current recipients for logic
  const currentRecipients = form.getFieldValue("REIMBURSEMENTS-recipientsWithFullName");
  const hasRecipients = currentRecipients && currentRecipients.length > 0;

  //Auto-disable if enabled but no recipients configured
  if (
    isBusinessVerified &&
    isDirectPolicySelected &&
    form.getFieldValue("REIMBURSEMENTS-isEnabled")
  ) {
    if (!hasRecipients) {
      form.setFieldsValue({
        "REIMBURSEMENTS-isEnabled": false,
      });
    }
  }

  // Determine if checkbox should be disabled
  // When isDirectPolicySelected is true, only disable if there are no recipients
  // This allows the user to uncheck the checkbox when there are recipients
  const shouldDisableCheckbox = !isBusinessVerified || 
    (isDirectPolicySelected && !hasRecipients) || 
    disabled;

  return (
    <Body>
      <Heading as="h4">Reimbursements</Heading>
      <Body.Text>
        Notify recipients when events related to Reimbursements occur.
        <Body.Note>
          Events include but are not limited to adding a bank account, initiating a transfer, or
          receiving transfer errors.
        </Body.Note>
      </Body.Text>
      <Form.Field
        as={Checkbox}
        options={{
          id: "REIMBURSEMENTS-isEnabled",
          valuePropName: "checked",
        }}
        item={{
          form,
        }}
        element={{
          children: "Reimbursements",
          onChange: onChangeForm,
          disabled: shouldDisableCheckbox,
        }}
      />
      <RowStyled disabled={!isBusinessVerified || disabled}>
        <Form.Field
          as={DataSelector}
          options={{
            id: "REIMBURSEMENTS-recipientsWithFullName",
            validateTrigger: "onChange",
            rules: [
              {
                required: isBusinessVerified,
                message: "At least one recipient is required",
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
            disabled: !isBusinessVerified || disabled,
            autoFocus: false,
            onChange: onChangeForm,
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
};

Reimbursements.propTypes = {
  form: PropTypes.object,
  onChangeForm: PropTypes.func,
  disabled: PropTypes.bool,
};
