import { useContext, useState } from "react";
import { useQueryClient, useMutation as useTanstackMutation } from "@tanstack/react-query";
import { isNil } from "lodash";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Permissions, RoleCode } from "@core/access-checker";
import { Button } from "@core/ui";
import { Form, Modal, Notifier } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { userHasFeatures } from "../../../common/userHasFeatures";
import { UPDATE_NOTIFICATIONS_EMAILS } from "../../../services/graphql/mutations";
import { GET_NOTIFICATIONS_EMAILS } from "../../../services/graphql/queries";
import { orgConfigQueryKey, updateOrgConfig, useHasHRIS } from "../../../services/rest/hris";
import { useIsUserEntitledTo } from "../../../utils/entitlements";
import featureFlags from "../../../utils/featureFlags";
import {
  CONTAINER_ID,
  NOTIFICATION_CANCEL_BTN,
  NOTIFICATION_SAVE_BTN,
  NOTIFICATION_TYPES,
} from "../constants";
import { CardDeclines } from "./CardDeclines";
import { HRIS } from "./HRIS";
import { LowCardBalance } from "./LowCardBalance";
import { LowProgramFunds } from "./LowProgramFunds";
import { Reimbursements } from "./Reimbursements";
import { Reminders } from "./Reminders";
import { ActionsStyled } from "./styledComponents";

const NotificationsForm = ({ form, onUpdate, orgConfig }) => {
  const [isShowCancelDialog, setCancelDialog] = useState(false);
  const [isShowButtons, setShowButtons] = useState(false);

  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.notifications.admin],
  });

  const isChecked = (type) => form.getFieldValue(`${type}-isEnabled`);

  const [updateNotificationsEmails, { loading }] = useMutation(UPDATE_NOTIFICATIONS_EMAILS, {
    refetchQueries: [
      {
        query: GET_NOTIFICATIONS_EMAILS,
        variables: { withFullName: true },
        fetchPolicy: "cache-and-network",
      },
    ],
  });

  const { toggles } = useContext(AuthUserContext);
  const isShowReimbursements = userHasFeatures(toggles, [featureFlags.REIMBURSEMENTS]);

  const hasHRIS = useHasHRIS();
  const queryClient = useQueryClient();
  const { mutate: orgConfigMutation } = useTanstackMutation({
    mutationFn: updateOrgConfig,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: orgConfigQueryKey(orgConfig) });
    },
  });

  const onSubmit = (e) => {
    e.preventDefault();
    form.validateFields(async (err, values) => {
      if (!err) {
        // Additional validation for reimbursements notifications
        const reimbursementsEnabled = !!values["REIMBURSEMENTS-isEnabled"];
        const reimbursementsRecipients = values["REIMBURSEMENTS-recipientsWithFullName"] || [];
        if (reimbursementsEnabled && reimbursementsRecipients.length === 0) {
          Notifier.notification({
            type: "error",
            message: "Invalid request",
            description: "Recipients cannot be empty for Reimbursements notifications.",
          });
          return;
        }

        const res = Object.values(NOTIFICATION_TYPES).map((type) => {
          const isEnabled = !!values[`${type}-isEnabled`];
          const recipients = (values[`${type}-recipientsWithFullName`] || []).map(
            (option) => option.key,
          );

          let threshold = null;
          if (
            ![NOTIFICATION_TYPES.CARD_DECLINES, NOTIFICATION_TYPES.REIMBURSEMENTS].includes(type)
          ) {
            threshold = values[`${type}-threshold`];
          }
          const daysOfWeek = values[`${type}-daysOfWeek`];
          const frequency = values[`${type}-frequency`];

          const updatedData = {
            type,
            isEnabled,
            recipients,
            meta: null,
          };
          const meta = {};
          if (!isNil(threshold)) {
            meta.threshold =
              type === NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS ? +threshold * 100 : +threshold;
          }
          if (Array.isArray(daysOfWeek)) {
            meta.daysOfWeek = daysOfWeek.map((day) => +day);
          }
          if (frequency) {
            meta.frequency = frequency;
          }
          if (Object.keys(meta).length) {
            updatedData.meta = meta;
          }
          return updatedData;
        });
        try {
          await updateNotificationsEmails({
            variables: {
              notificationsEmails: res,
            },
          });

          if (hasHRIS && orgConfig) {
            orgConfigMutation({
              notificationConfiguration: values["HRIS-emails"].map((to) => ({
                to,
                notificationType: "EMAIL",
              })),
            });
          }
          setShowButtons(false);

          Notifier.notification({
            type: "success",
            message: "Changes saved",
            description: "Your changes to the notifications settings have been saved.",
          });
        } catch {
          Notifier.notification({
            type: "error",
            message: "Changes save",
            description: "Your changes to the notifications settings have not been saved.",
          });
        }
      }
    });
  };

  const onCancel = () => {
    setCancelDialog(true);
  };

  const onChangeForm = (event) => {
    setShowButtons(true);
    if (event?.target?.id?.endsWith("-isEnabled") && !event?.target?.checked) {
      setTimeout(form.validateFields, 0);
    }
  };

  const renderFields = () => {
    const generalProps = {
      form,
      onChangeForm,
      isChecked,
      disabled: !hasAdminAccess,
    };
    return (
      <>
        <CardDeclines {...generalProps} />
        <LowCardBalance {...generalProps} />
        <LowProgramFunds {...generalProps} />
        <Reminders {...generalProps} />
        {isShowReimbursements && <Reimbursements {...generalProps} />}
        {hasHRIS && orgConfig && (
          <HRIS form={form} onChangeForm={onChangeForm} disabled={generalProps.disabled} />
        )}
      </>
    );
  };

  const getActions = () => [
    <Button
      id={NOTIFICATION_CANCEL_BTN}
      data-testid={NOTIFICATION_CANCEL_BTN}
      key={NOTIFICATION_CANCEL_BTN}
      variant="secondary"
      size="large"
      onClick={onCancel}
      disabled={!isShowButtons || !hasAdminAccess}
      text="Cancel"
      type="button"
    />,
    <Button
      id={NOTIFICATION_SAVE_BTN}
      data-testid={NOTIFICATION_SAVE_BTN}
      key={NOTIFICATION_SAVE_BTN}
      variant="primary"
      size="large"
      type="submit"
      disabled={!isShowButtons || !hasAdminAccess}
      loading={loading}
      text="Save"
    />,
  ];

  const onDiscard = () => {
    setCancelDialog(false);
    setShowButtons(false);
    onUpdate();
  };

  const getCancelModal = () => (
    <Modal
      visible={isShowCancelDialog}
      title="Are you sure that you want to discard changes?"
      okText="Discard changes"
      onOk={onDiscard}
      okButtonProps={{
        type: "quaternary",
        style: {
          color: Colors.danger_red,
          backgroundColor: Colors.lunar_gray,
        },
      }}
      onCancel={() => setCancelDialog(false)}
      cancelButtonProps={{
        type: "quaternary",
        "data-testid": "cancel-modal",
        style: {
          color: Colors.midnight,
          backgroundColor: Colors.lunar_gray,
        },
      }}
    >
      The changes to the notifications pages will not be saved.
    </Modal>
  );

  return (
    <>
      <Form id={CONTAINER_ID} onSubmit={onSubmit}>
        {renderFields()}
        <ActionsStyled isVisible={isShowButtons}>{getActions()}</ActionsStyled>
      </Form>
      {getCancelModal()}
    </>
  );
};

NotificationsForm.propTypes = {
  form: PropTypes.object,
  onUpdate: PropTypes.func,
  orgConfig: PropTypes.object,
};

export default Form.create({
  mapPropsToFields: (props) => {
    const formData = {};
    const createFormField = (name, value) => {
      if (name.endsWith("__typename") || name.endsWith("type")) {
        return;
      }

      formData[name] = Form.createFormField({
        value,
      });
    };
    if (Array.isArray(props?.data)) {
      props.data.forEach((el) => {
        Object.keys(el).forEach((fieldName) => {
          if (
            fieldName === "meta" &&
            ![NOTIFICATION_TYPES.CARD_DECLINES, NOTIFICATION_TYPES.REIMBURSEMENTS].includes(el.type)
          ) {
            const meta = el[fieldName];
            if (meta) {
              Object.keys(meta).forEach((metaFieldName) => {
                if (
                  el.type === NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS &&
                  metaFieldName === "threshold"
                ) {
                  createFormField(`${el.type}-${metaFieldName}`, `${+meta[metaFieldName] / 100}`);
                } else if (metaFieldName === "daysOfWeek") {
                  createFormField(
                    `${el.type}-${metaFieldName}`,
                    meta[metaFieldName]?.map((day) => `${day}`),
                  );
                } else {
                  const value = meta[metaFieldName];
                  createFormField(
                    `${el.type}-${metaFieldName}`,
                    isNil(value) ? meta[metaFieldName] : `${meta[metaFieldName]}`,
                  );
                }
              });
            }

            return;
          }

          if (fieldName === "recipientsWithFullName") {
            createFormField(
              `${el.type}-${fieldName}`,
              el[fieldName]?.filter(Boolean).map((user) => ({
                key: user.ID,
                label: user.fullName,
              })),
            );

            return;
          }

          createFormField(`${el.type}-${fieldName}`, el[fieldName]);
        });
      });
    }

    if (props.orgConfig) {
      const configurations = props.orgConfig.notificationConfiguration.map(({ to }) => to);
      formData["HRIS-emails"] = Form.createFormField({
        value: configurations,
      });
    }

    // Clean up invalid reimbursements configuration
    const reimbursementsEnabled = formData["REIMBURSEMENTS-isEnabled"]?.value;
    const reimbursementsRecipients = formData["REIMBURSEMENTS-recipientsWithFullName"]?.value;
    if (
      reimbursementsEnabled &&
      (!reimbursementsRecipients || reimbursementsRecipients.length === 0)
    ) {
      formData["REIMBURSEMENTS-isEnabled"] = Form.createFormField({
        value: false,
      });
    }

    return formData;
  },
})(NotificationsForm);
