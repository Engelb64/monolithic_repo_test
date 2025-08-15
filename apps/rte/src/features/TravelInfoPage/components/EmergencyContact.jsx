import { useEffect, useState } from "react";
import PropTypes from "prop-types";

import { Form, Notifier } from "@core/ui-legacy";

import { useUpdateTraveler } from "../../../common/useTravelInfo";
import { CONTACT } from "../constants";
import CancelModal from "./CancelModal";
import EmergencyContactForm from "./EmergencyContactForm";
import { Block, ButtonCancel, ButtonEdit, ButtonUpdate, Title } from "./styledComponents";

const EmergencyContact = ({ form, data, isEditMode, setEditMode, userID, addChangesCallback }) => {
  const [isShowCancelDialog, setShowCancelDialog] = useState(false);
  const [valuePhone, setValuePhone] = useState(null);

  const { updateTraveler, loading } = useUpdateTraveler(userID);

  useEffect(() => {
    addChangesCallback(() => form.isFieldsTouched(), CONTACT);
  }, []);

  const onSubmit = (e, isCancelMode) => {
    form.validateFields(async (err, values) => {
      if (isCancelMode || !err) {
        if (!form.isFieldsTouched()) {
          setValuePhone(null);
          setEditMode(false);
          return;
        }

        if (isCancelMode) {
          setShowCancelDialog(true);
          return;
        }

        try {
          const request = {
            spotnana: {
              emergencyContactInfo: {
                email: values.email,
                name: {
                  given: values.given,
                  middle: values.middle,
                  family1: values.family1,
                },
                phoneNumber: {
                  rawInput: valuePhone,
                  extension: "1",
                },
              },
            },
          };

          await updateTraveler({
            variables: {
              input: request,
            },
          });

          Notifier.notification({
            type: "success",
            message: "Changes saved",
            description: "Emergency contact have been saved.",
          });
        } catch {
          Notifier.notification({
            type: "error",
            message: "Changes save",
            description: "Emergency contact have not been saved.",
          });
        }
        setEditMode(false);
        setValuePhone(null);
      }
    });
  };

  const onOk = () => setShowCancelDialog(false);

  const onDiscardChanges = () => {
    setEditMode(false);
    setValuePhone(null);
    setShowCancelDialog(false);
  };

  const onClickCancel = () => {
    onSubmit(null, true);
  };

  const getAction = () =>
    isEditMode ? (
      <ButtonCancel
        id="cancel-emergency-contact-btn"
        data-testid="cancel-emergency-contact-btn"
        type="quaternary"
        onClick={onClickCancel}
      >
        Cancel
      </ButtonCancel>
    ) : (
      <ButtonEdit
        id="edit-emergency-contact-btn"
        data-testid="edit-emergency-contact-btn"
        type="quaternary"
        onClick={() => setEditMode(true)}
      >
        Edit
      </ButtonEdit>
    );

  const getBlockValue = (value, text) => (
    <Block>
      <Block.Title>{text}</Block.Title>
      <Block.Value isDisabled={!value}>{value || `Not provided`}</Block.Value>
    </Block>
  );

  const maskPhone = (phoneNumber) => {
    if (phoneNumber?.rawInput) {
      const countryCode = phoneNumber.extension ? `+${phoneNumber.extension} ` : "";
      const arr = phoneNumber.rawInput.split("");
      arr.splice(0, 0, "(");
      arr.splice(4, 0, ")");
      arr.splice(5, 0, " ");
      arr.splice(9, 0, "-");
      return `${countryCode}${arr.join("")}`;
    }
    return null;
  };

  let fullName = "";
  if (data?.name?.given) fullName += ` ${data?.name?.given}`;
  if (data?.name?.middle) fullName += ` ${data?.name?.middle}`;
  if (data?.name?.family1) fullName += ` ${data?.name?.family1}`;

  return (
    <>
      <Title>
        <Title.Text>Emergency contact</Title.Text>
        {getAction()}
      </Title>
      <Form id="emergency-contact">
        {isEditMode ? (
          <EmergencyContactForm
            form={form}
            data={data}
            valuePhone={valuePhone}
            setValuePhone={setValuePhone}
            isEditMode={isEditMode}
          />
        ) : (
          <>
            {getBlockValue(fullName, "Name")}
            {getBlockValue(data?.email, "Email")}
            {getBlockValue(maskPhone(data?.phoneNumber), "Phone")}
          </>
        )}
      </Form>
      {isEditMode ? (
        <ButtonUpdate
          id="update-emergency-contact-btn"
          data-testid="update-emergency-contact-btn"
          type="primary"
          size="large"
          onClick={onSubmit}
          loading={loading}
        >
          Update
        </ButtonUpdate>
      ) : null}
      <CancelModal isVisible={isShowCancelDialog} onCancel={onDiscardChanges} onOk={onOk} />
    </>
  );
};

EmergencyContact.propTypes = {
  form: PropTypes.object,
  data: PropTypes.object,
  isEditMode: PropTypes.bool,
  setEditMode: PropTypes.func.isRequired,
  userID: PropTypes.string,
};

export default Form.create({})(EmergencyContact);
