import type { FC, ReactElement } from "react";
import { cloneDeep, remove } from "lodash";
import styled from "styled-components";

import { Button, Form, Icon, Input, Switch } from "@core/ui-legacy";
import Typography from "@core/ui-legacy/components/Typography";
import Colors from "@core/ui-legacy/themes/colors";

import type { IAlert } from "./Alerts";
import { Block } from "./styledComponents";

const StyledInputIconWrapper = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
`;

const SwitchWrapper = styled.div`
  display: flex;
  gap: 10px;
  padding-bottom: 0.8rem;
`;

const StyledIcon = styled(Icon)`
  margin-left: 0.6rem !important;
  cursor: pointer;
  color: ${Colors.medium_gray};
  min-width: 1rem;

  :hover {
    color: ${Colors.midnight};
  }
`;

const StyledButton = styled(Button)`
  width: fit-content;
  margin-top: 1rem;
`;

type IAlertForm = {
  data: IAlert;
  form: any;
  update: (alert: IAlert) => void;
};

type alertsTypes = "confirmationEmailsPreference" | "notificationEmailsPreference";

const InputWithIconButton = (props: any): ReactElement => (
  <StyledInputIconWrapper>
    {/* @ts-ignore */}
    <Input {...props} />
    <StyledIcon type={props.index === 0 ? "" : "close"} onClick={props.onIconClick} />
  </StyledInputIconWrapper>
);

const AlertForm: FC<IAlertForm> = ({ form, data, update }): ReactElement => {
  const confirmEmails = data?.confirmationEmailsPreference?.ccEmails || [];
  const confirmEmailsEnabled = data?.confirmationEmailsPreference?.enabled;
  const notifyEmails = data?.notificationEmailsPreference?.ccEmails || [];
  const notifyEmailsEnabled = data?.notificationEmailsPreference?.enabled;

  const addEmail = (type: alertsTypes): void => {
    const currentEmails = data?.[type]?.ccEmails;
    update({
      ...data,
      [type]: {
        ...data[type],
        ccEmails: [...currentEmails, ""],
      },
    });
  };

  const updateEmailInput = (type: alertsTypes, index: number, value: string): void => {
    const currentEmails = data?.[type]?.ccEmails;
    const updated = currentEmails.map((email, idx) => {
      if (idx === index) {
        return value;
      }
      return email;
    });
    update({
      ...data,
      [type]: { ...data[type], ccEmails: updated },
    });
  };

  const removeEmail = (type: alertsTypes, index: number): void => {
    const currentEmails = cloneDeep(data?.[type]?.ccEmails);
    const updated = remove(currentEmails, (email, idx) => idx !== index);
    update({
      ...data,
      [type]: { ...data[type], ccEmails: updated },
    });
    form.resetFields();
    setTimeout(() => form.validateFields());
  };

  return (
    <>
      <Block>
        <SwitchWrapper>
          <Switch
            onChange={() =>
              update({
                ...data,
                confirmationEmailsPreference: {
                  ...data.confirmationEmailsPreference,
                  enabled: !confirmEmailsEnabled,
                },
              })
            }
            style={{
              backgroundColor: confirmEmailsEnabled ? Colors.link_blue : Colors.neutral,
            }}
            checked={confirmEmailsEnabled}
          />
          <Typography>Confirmation emails</Typography>
        </SwitchWrapper>
        {confirmEmails.map((email, index) => (
          <Form.Field
            key={`${index}confirmation-email-input`}
            as={InputWithIconButton}
            options={{
              id: `confirm_${index}`,
              initialValue: email,
              rules: [
                {
                  type: "email",
                  message: "Please enter a valid email address",
                },
              ],
            }}
            // @ts-ignore
            style={{ width: "100%" }}
            item={{
              label: index === 0 ? "Confirmation email" : "Confirmation email (additional)",
              form,
            }}
            element={{
              size: "large",
              placeholder: "Email",
              "data-testid": `confirmation-email-input-${index}`,
              onIconClick: () => removeEmail("confirmationEmailsPreference", index),
              index,
            }}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
              updateEmailInput("confirmationEmailsPreference", index, event.target.value)
            }
          />
        ))}
        <StyledButton
          icon="plus"
          onClick={() => addEmail("confirmationEmailsPreference")}
          type="quaternary"
          data-testid="add-new-confirm-email"
        >
          Add additional email
        </StyledButton>
      </Block>
      <Block>
        <SwitchWrapper>
          <Switch
            onChange={() =>
              update({
                ...data,
                notificationEmailsPreference: {
                  ...data.notificationEmailsPreference,
                  enabled: !notifyEmailsEnabled,
                },
              })
            }
            style={{
              backgroundColor: notifyEmailsEnabled ? Colors.link_blue : Colors.neutral,
            }}
            checked={notifyEmailsEnabled}
          />
          <Typography>Flight notifications</Typography>
        </SwitchWrapper>
        {notifyEmails.map((email, index) => (
          <Form.Field
            key={`${index}notification-email-input`}
            as={InputWithIconButton}
            options={{
              id: `notify_${index}`,
              initialValue: email,
              rules: [
                {
                  type: "email",
                  message: "Please enter a valid email address",
                },
              ],
            }}
            // @ts-ignore
            style={{ width: "100%" }}
            item={{
              label:
                index === 0
                  ? "Flight notifications email"
                  : "Flight notifications email (additional)",
              form,
            }}
            element={{
              size: "large",
              placeholder: "Email",
              "data-testid": `notification-email-input-${index}`,
              onIconClick: () => removeEmail("notificationEmailsPreference", index),
              index,
            }}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
              updateEmailInput("notificationEmailsPreference", index, event.target.value)
            }
          />
        ))}
        <StyledButton
          icon="plus"
          onClick={() => addEmail("notificationEmailsPreference")}
          type="quaternary"
          data-testid="add-new-notify-email"
        >
          Add additional email
        </StyledButton>
      </Block>
    </>
  );
};

export default AlertForm;
