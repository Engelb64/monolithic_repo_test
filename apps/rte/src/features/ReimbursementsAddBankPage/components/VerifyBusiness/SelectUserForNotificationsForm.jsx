import { useState } from "react";
import PropTypes from "prop-types";
import { useMutation, useQuery } from "react-apollo";
import styled from "styled-components";

import { Button, Form, Select } from "@core/ui-legacy";

import { UPDATE_NOTIFICATIONS_EMAILS } from "../../../../services/graphql/mutations";
import {
  GET_NOTIFICATIONS_EMAILS,
  GET_USERS_FOR_DROPDOWN,
} from "../../../../services/graphql/queries";

const { Option } = Select;

const StyledButton = styled(Button)`
  float: right;
  margin-top: 1.5rem;
`;

const Description = styled.div`
  margin: 1.5rem 0;
`;

const StyledForm = styled(Form)`
  .ant-form-item-label label {
    font-weight: 600;
  }

  .ant-form-item-label .ant-form-item-required::after {
    display: none;
  }

  .ant-select-lg .ant-select-selection--single {
    border-radius: 0.25rem;
  }
`;

// handler to update the notifications settings to set a primary email recipient for all reimbursement related notifications
const notificationSettingsWithReimbursementRecipientAdded = (
  currentNotificationSettings,
  recipientID,
) => {
  const reimbursementSetting = {
    type: "REIMBURSEMENTS",
    recipients: [recipientID],
    isEnabled: true,
    __typename: "NotificationsEmail",
  };

  const indexOfReimbursementNotificationSetting = currentNotificationSettings.findIndex(
    (elem) => elem.type === "REIMBURSEMENTS",
  );

  // REIMBURSEMENT notification setting does exist
  if (indexOfReimbursementNotificationSetting !== -1) {
    currentNotificationSettings[indexOfReimbursementNotificationSetting] = reimbursementSetting;
    return currentNotificationSettings;
  }

  return [...currentNotificationSettings, reimbursementSetting];
};

const SelectUserForNotificationsForm = ({ form, show, onContinue }) => {
  const [selectedUserOption, setSelectedUserOption] = useState({
    id: "",
    emailAddress: "",
  });

  const { data: notificationsEmailsData } = useQuery(GET_NOTIFICATIONS_EMAILS, {
    fetchPolicy: "cache-and-network",
  });

  const { data: usersData, loading: usersLoading } = useQuery(GET_USERS_FOR_DROPDOWN, {
    variables: {
      limit: -1,
      archived: false,
    },
    fetchPolicy: "no-cache",
    notifyOnNetworkStatusChange: true,
  });

  const [updateNotificationsEmails] = useMutation(UPDATE_NOTIFICATIONS_EMAILS, {
    onCompleted: () => onContinue(selectedUserOption),
  });

  const getUsersOptions = (users) =>
    users?.items?.map((elem) => (
      <Option key={`${elem.ID}...${elem.emailAddress}`} title={elem.fullName}>
        {elem.fullName}
      </Option>
    ));

  const handleSelectedUserChange = (selectedUserKey) => {
    const userData = selectedUserKey.split("...");
    const [id, emailAddress] = userData;
    setSelectedUserOption(() => ({
      id,
      emailAddress,
    }));
  };

  const submitUpdatedNotificationSettings = (e) => {
    e.preventDefault();

    const updatedNotificationSettings = notificationSettingsWithReimbursementRecipientAdded(
      notificationsEmailsData?.notificationsEmails,
      selectedUserOption.id,
    );

    form.validateFields(async (err, _input) => {
      if (!err) {
        try {
          await updateNotificationsEmails({
            variables: {
              notificationsEmails: updatedNotificationSettings,
            },
            update: async (proxy, data) => {
              try {
                const cache = proxy.readQuery({
                  query: GET_NOTIFICATIONS_EMAILS,
                });
                cache.notificationsEmails = data.data.updateNotificationsEmails;
                proxy.writeQuery({
                  query: GET_NOTIFICATIONS_EMAILS,
                  data: { ...cache },
                });
              } catch {
                console.warn("Failed to update Apollo cache on notifications emails");
              }
            },
          });
        } catch (error) {
          console.warn("error in updateNotificationsEmails mutation", error);
        }
      }
    });
  };

  return (
    <StyledForm
      onSubmit={submitUpdatedNotificationSettings}
      display={{ style: show ? "" : "none" }}
    >
      <Description>
        {`This user's email address will also be used for Reimbursement
        notifications. Notifications settings can be edited by navigating to
        Admin > Notifications.`}
      </Description>
      <Form.Field
        as={Select}
        options={{
          id: "selectUser",
          rules: [
            {
              required: true,
              message: "Please choose a user",
            },
          ],
        }}
        item={{
          label: "User",
          form,
        }}
        element={{
          size: "large",
          showSearch: true,
          filterOption: (input, option) =>
            option.props.children.toLowerCase().includes(input.toLowerCase()),
          disabled: false,
          placeholder: "Select a user...",
          loading: usersLoading,
          children: usersData?.simpleUsers ? getUsersOptions(usersData.simpleUsers) : [],
          onChange: handleSelectedUserChange,
        }}
      />
      <StyledButton
        id="continue-btn"
        key="continue-btn"
        htmlType="submit"
        type="primary"
        disabled={selectedUserOption?.id === ""}
      >
        Continue
      </StyledButton>
    </StyledForm>
  );
};

SelectUserForNotificationsForm.propTypes = {
  form: PropTypes.object,
  show: PropTypes.bool,
  onContinue: PropTypes.func,
};

export default Form.create({})(SelectUserForNotificationsForm);
