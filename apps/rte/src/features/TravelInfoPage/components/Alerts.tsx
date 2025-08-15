import { useEffect, useState, type FC, type ReactElement } from "react";
import { isEqual } from "lodash";

import { Form, Notifier } from "@core/ui-legacy";

import { useUpdateEmailPrefs } from "../../../common/useTravelInfo";
import { EMAIL_PREFERENCE } from "../constants";
import AlertForm from "./AlertsForm";
import CancelModal from "./CancelModal";
import { Block, ButtonCancel, ButtonEdit, ButtonUpdate, Text, Title } from "./styledComponents";

type IAlertData = {
  ccEmails: string[];
  enabled: boolean;
};

export type IAlert = {
  confirmationEmailsPreference: IAlertData;
  notificationEmailsPreference: IAlertData;
};

type IAlertsProps = {
  addChangesCallback: (cb: () => boolean, name: string) => void;
  data: IAlert;
  form: any;
  isEditMode: boolean;
  setEditMode: (isEdit: boolean) => void;
  userID: string;
};

const Alerts: FC<IAlertsProps> = ({
  form,
  data,
  isEditMode,
  setEditMode,
  userID,
  addChangesCallback,
}): ReactElement => {
  const [isShowCancelDialog, setShowCancelDialog] = useState(false);
  const [alerts, updateAlerts] = useState(data);
  const { updateEmailPrefs, loading } = useUpdateEmailPrefs(userID);

  const getFilteredAlerts = (alerts: IAlert) => {
    const confirmEmails = alerts?.confirmationEmailsPreference?.ccEmails;
    const notifyEmails = alerts?.notificationEmailsPreference?.ccEmails;
    return {
      ...data,
      confirmationEmailsPreference: {
        ...alerts.confirmationEmailsPreference,
        ccEmails: confirmEmails.filter((email) => !!email),
      },
      notificationEmailsPreference: {
        ...alerts.notificationEmailsPreference,
        ccEmails: notifyEmails.filter((email) => !!email),
      },
    };
  };

  useEffect(() => {
    updateAlerts(data);
  }, [data, updateAlerts]);

  const wasChanges = () => !isEqual(alerts, data);

  useEffect(() => {
    addChangesCallback(wasChanges, EMAIL_PREFERENCE);
  }, [alerts]);

  const onSubmit = () => {
    form.validateFields(async (err: any) => {
      if (err) {
        return;
      }
      try {
        const filteredAlerts = getFilteredAlerts(alerts);
        if (isEqual(filteredAlerts, data)) {
          updateAlerts(data);
        } else {
          await updateEmailPrefs({
            // @ts-ignore
            variables: {
              input: { spotnana: filteredAlerts },
            },
          });
        }
        setEditMode(false);
        Notifier.notification({
          type: "success",
          message: "Changes saved",
          description: "Alerts have been saved.",
        });
      } catch {
        Notifier.notification({
          type: "error",
          message: "Changes save",
          description: "Alerts have not been saved.",
        });
      }
    });
  };

  const onOk = () => setShowCancelDialog(false);

  const onDiscardChanges = () => {
    setEditMode(false);
    setShowCancelDialog(false);
    updateAlerts(data);
  };

  const onCancelClick = () => {
    if (wasChanges()) {
      setShowCancelDialog(true);
    } else {
      setEditMode(false);
    }
  };

  const getAction = () =>
    isEditMode ? (
      <ButtonCancel data-testid="cancel-email-pref-btn" type="quaternary" onClick={onCancelClick}>
        Cancel
      </ButtonCancel>
    ) : (
      <ButtonEdit
        data-testid="edit-email-pref-btn"
        type="quaternary"
        onClick={() => setEditMode(true)}
      >
        Edit
      </ButtonEdit>
    );

  const renderTitle = (value?: boolean, text?: string) => (
    <Block>
      {/* @ts-ignore */}
      <Block.Title>{text}</Block.Title>
      {/* @ts-ignore */}
      <Block.Value>{value ? "On" : "Off"}</Block.Value>
    </Block>
  );

  const renderValues = (values?: string[], text?: string) => (
    <Block>
      {/* @ts-ignore */}
      <Block.Title>{text}</Block.Title>
      {/* @ts-ignore */}
      <Block.Value>{values?.join(", ")}</Block.Value>
    </Block>
  );

  return (
    <>
      <Title>
        <Text>Alerts</Text>
        {getAction()}
      </Title>
      <Form id="email-preferences">
        {isEditMode ? (
          <AlertForm form={form} data={alerts} update={updateAlerts} />
        ) : (
          <>
            {renderTitle(
              data?.confirmationEmailsPreference?.enabled || false,
              "Confirmation emails",
            )}
            {renderValues(
              data?.confirmationEmailsPreference?.ccEmails || [],
              "Email for confirmation",
            )}
            {renderTitle(
              data?.notificationEmailsPreference?.enabled || false,
              "Flight notification",
            )}
            {renderValues(
              data?.notificationEmailsPreference?.ccEmails || [],
              "Email for notification",
            )}
          </>
        )}
      </Form>
      {isEditMode ? (
        <ButtonUpdate
          data-testid="update-email-pref-btn"
          type="primary"
          size="large"
          onClick={onSubmit}
          loading={loading}
        >
          Update
        </ButtonUpdate>
      ) : null}
      {isShowCancelDialog && <CancelModal isVisible onCancel={onDiscardChanges} onOk={onOk} />}
    </>
  );
};

// @ts-ignore
export default Form.create({})(Alerts);
