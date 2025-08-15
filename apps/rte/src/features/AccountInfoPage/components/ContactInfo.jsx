import { useEffect, useRef, useState } from "react";
import MaskedInput from "antd-mask-input";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import { Prompt } from "react-router-dom";

import { Button, Form, Notifier } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { useUpdatePhoneNumber } from "../../../common/useAccountInfo";
import { FRAUD_ALERT } from "../../../services/graphql/mutations";
import { GET_ME_CARDS_AND_FRAUD } from "../../../services/graphql/queries";
import { Block, ButtonStyled, InfoFraudBlock, ModalStyled, Title } from "./styledComponents";

const ContactInfo = ({ history, phone, userID, form }) => {
  const [isEditMode, setEditMode] = useState(false);
  const [relocateDialogPath, setRelocateDialogPath] = useState(null);
  const [isShowCancelDialog, setShowCancelDialog] = useState(false);
  const [valuePhone, setValue] = useState(null);

  const inputRef = useRef();

  const { updatePhoneNumber, loading } = useUpdatePhoneNumber();

  useEffect(() => {
    if (isEditMode && !valuePhone && inputRef.current) {
      inputRef.current.firstChild.focus();
    }
  }, [isEditMode, valuePhone]);

  const [fraudAlert, { loading: isFraudLoading }] = useMutation(FRAUD_ALERT, {
    awaitRefetchQueries: false,
    refetchQueries: [
      {
        query: GET_ME_CARDS_AND_FRAUD,
        variables: { limit: 25 },
      },
    ],
  });

  const maskPhone = (phoneNumber) => {
    if (phoneNumber && !isNaN(parse(phoneNumber))) {
      const arr = phoneNumber.split("");
      arr.splice(0, 0, "(");
      arr.splice(4, 0, ")");
      arr.splice(5, 0, " ");
      arr.splice(9, 0, "-");
      return `+1 ${arr.join("")}`;
    }
    return "No number on profile.";
  };

  const onSubmit = () => {
    if (phone && (valuePhone === null || phone === valuePhone)) {
      setEditMode(false);
      setValue(null);
      return;
    }

    form.validateFields(async (err) => {
      if (!err) {
        try {
          await updatePhoneNumber({
            variables: {
              id: userID,
              input: {
                phone: valuePhone,
              },
            },
          });

          await fraudAlert({
            variables: { enable: true },
          });

          setEditMode(false);
          setValue(null);

          Notifier.notification({
            type: "success",
            message: "Changes saved",
            description: "Phone number has been saved.",
          });
        } catch {
          Notifier.notification({
            type: "error",
            message: "Changes saved",
            description: "Phone number has not been saved.",
          });
        }
      }
    });
  };

  const parse = (value) => value.replace(/\(|\)|_|\+|\s|-/g, "");

  const onChange = (e) => {
    const v = parse(e.target.value);
    setValue(v);
  };

  const onFocus = (e) => {
    if (!valuePhone) {
      form.setFieldsValue({ phone: e.target.value });
    }
  };

  const onDiscardChanges = () => {
    setEditMode(false);
    setShowCancelDialog(false);
    setValue(null);
  };

  const onClickCancel = () => {
    setShowCancelDialog(true);
  };

  const onRelocate = () => {
    history.push(relocateDialogPath);
  };

  const handleNavigation = (location) => {
    setRelocateDialogPath(location.pathname);
    return false;
  };

  const getAction = () =>
    isEditMode ? (
      <Button
        id="cancel-contact-info-btn"
        data-testid="cancel-contact-info-btn"
        type="quaternary"
        onClick={onClickCancel}
      >
        Cancel
      </Button>
    ) : (
      <Button
        id="edit-contact-info-btn"
        data-testid="edit-contact-info-btn"
        type="quaternary"
        onClick={() => setEditMode(true)}
      >
        {phone ? "Edit" : "Add number"}
      </Button>
    );

  const getModal = ({
    onOk,
    title,
    okText,
    visible,
    onCancel,
    bodyText,
    cancelText,
    loadingModal,
  }) => (
    <ModalStyled
      visible={!!visible}
      title={title}
      okText={okText}
      onOk={onOk}
      okButtonProps={{
        type: "quaternary",
        "data-testid": "ok-modal",
        style: {
          color: Colors.white,
          backgroundColor: Colors.midnight,
        },
        loading: loadingModal,
      }}
      onCancel={onCancel}
      cancelText={cancelText}
      cancelButtonProps={{
        type: "quaternary",
        "data-testid": "cancel-modal",
        style: {
          color: Colors.danger_red,
          backgroundColor: Colors.lunar_gray,
        },
      }}
    >
      {bodyText}
    </ModalStyled>
  );

  const validatePhoneNumber = (rule, value, callback) => {
    if (!valuePhone) {
      callback("Please, set the phone number");
    } else if (valuePhone.length < 10) {
      callback("Phone number must be 10 characters");
    } else {
      callback();
    }
  };

  return (
    <>
      <Prompt when={!relocateDialogPath && isEditMode} message={handleNavigation} />
      <Title>
        <Title.Text>Contact info</Title.Text>
        {getAction()}
      </Title>
      <Block>
        <Form id="contact-info">
          {isEditMode ? (
            <Form.Field
              as={MaskedInput}
              options={{
                id: "phone",
                rules: [
                  {
                    validator: validatePhoneNumber,
                  },
                ],
                initialValue: phone,
                validateTrigger: "onSubmit",
              }}
              item={{
                label: "Mobile phone",
                required: true,
                form,
              }}
              element={{
                ref: inputRef,
                mask: "(000) 000 0000",
                name: "phone",
                onChange,
                onFocus,
                "data-testid": "phone-input",
              }}
            />
          ) : (
            <>
              {phone ? (
                <InfoFraudBlock data-testid="info-fraud-label">
                  To enroll in fraud alerts, you can text <b>“IN”</b> to <b>57911</b>.
                </InfoFraudBlock>
              ) : null}
              <Block.Title>Mobile phone</Block.Title>
              <Block.Value isDisabled={!phone}>{maskPhone(phone)}</Block.Value>
            </>
          )}
        </Form>
      </Block>
      {isEditMode ? (
        <ButtonStyled
          id="update-contact-btn"
          data-testid="update-contact-btn"
          type="primary"
          size="large"
          onClick={onSubmit}
          loading={loading || isFraudLoading}
        >
          Update
        </ButtonStyled>
      ) : null}
      {getModal({
        onOk: () => setShowCancelDialog(false),
        title: "Are you sure you want to cancel edit contact?",
        okText: "Continue editing",
        visible: isShowCancelDialog,
        onCancel: onDiscardChanges,
        bodyText: "Changes made to this phone number will be lost.",
        cancelText: "Discard changes",
      })}
      {getModal({
        onOk: () => setRelocateDialogPath(null),
        title: "Unsaved changes",
        okText: "Continue editing",
        visible: !!relocateDialogPath,
        onCancel: onRelocate,
        bodyText:
          "You have unsaved changes made to this page which will be lost if you navigate away. Would you like to continue editing?",
        cancelText: "Discard changes",
      })}
    </>
  );
};

ContactInfo.propTypes = {
  form: PropTypes.object,
  phone: PropTypes.string,
  userID: PropTypes.string,
  history: PropTypes.object,
};

export default Form.create({})(ContactInfo);
