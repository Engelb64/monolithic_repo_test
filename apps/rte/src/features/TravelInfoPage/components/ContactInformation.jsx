import { useEffect, useState } from "react";
import { capitalize } from "lodash";
import moment from "moment";
import PropTypes from "prop-types";

import { Form, Notifier } from "@core/ui-legacy";

import { useUpdateTraveler } from "../../../common/useTravelInfo";
import { parsePhone } from "../../../utils";
import {
  CITY,
  CONTACT_INFO,
  DATE_FORMAT_SERVER,
  DATE_FORMAT_UI,
  EMAIL,
  GENDERS_MAP,
  HOME_ADDRESS,
  PHONE,
  STATE,
  ZIP_CODE,
} from "../constants";
import CancelModal from "./CancelModal";
import ContactInformationForm from "./ContactInformationForm";
import { Block, ButtonCancel, ButtonEdit, ButtonUpdate, Title } from "./styledComponents";
import TravelInfoForm from "./TravelInfoForm";

const ContactInformation = ({
  form,
  data,
  isEditMode,
  setEditMode,
  userID,
  addChangesCallback,
}) => {
  const [isShowCancelDialog, setShowCancelDialog] = useState(false);
  const { updateTraveler, loading } = useUpdateTraveler(userID);
  const defaultAddress = data?.addresses?.find((a) => a.isDefault);

  useEffect(() => {
    addChangesCallback(() => form.isFieldsTouched(), CONTACT_INFO);
  }, []);

  const onSubmit = (e, isCancelMode) => {
    form.validateFields(async (err, values) => {
      if (isCancelMode || !err) {
        if (!form.isFieldsTouched()) {
          setEditMode(false);
          return;
        }

        if (isCancelMode) {
          setShowCancelDialog(true);
          return;
        }

        try {
          const travelerInfo = {
            dob: {
              iso8601: values.dob.format(DATE_FORMAT_SERVER),
            },
            name: {
              family1: values.family1,
              family2: values.family2,
              given: values.given,
              middle: values.middle,
            },
            gender: values.gender,
            title: values.title,
          };

          const contactsInfo = {
            addresses: [
              {
                addressLines: Array.isArray(values[HOME_ADDRESS])
                  ? values[HOME_ADDRESS]
                  : [values[HOME_ADDRESS]],
                administrativeArea: values[STATE],
                isDefault: true,
                locality: values[CITY],
                postalCode: values[ZIP_CODE],
                regionCode: "US",
              },
            ],
            email: values[EMAIL],
            phoneNumbers: [
              {
                countryCode: 1,
                extension: "1",
                rawInput: parsePhone(values[PHONE]),
                countryCodeSource: "UNSPECIFIED",
                isoCountryCode: "US",
                italianLeadingZero: false,
                nationalNumber: 0,
                numberOfLeadingZeros: 0,
                preferredDomesticCarrierCode: "",
                type: "MOBILE",
              },
            ],
          };

          const request = {
            spotnana: {
              ...contactsInfo,
              ...travelerInfo,
            },
          };

          await updateTraveler({
            variables: {
              input: request,
            },
          });

          setEditMode(false);
          Notifier.notification({
            type: "success",
            message: "Changes saved",
            description: "Contact information have been saved.",
          });
        } catch (error) {
          console.log(error);
          Notifier.notification({
            type: "error",
            message: "Changes save",
            description: "Contact information have not been saved.",
          });
        }
      }
    });
  };

  const onOk = () => setShowCancelDialog(false);

  const onDiscardChanges = () => {
    setEditMode(false);
    setShowCancelDialog(false);
  };

  const onClickCancel = () => {
    onSubmit(null, true);
  };

  const getAction = () =>
    isEditMode ? (
      <ButtonCancel
        id="cancel-trav-contact-info-btn"
        data-testid="cancel-trav-contact-info-btn"
        type="quaternary"
        onClick={onClickCancel}
      >
        Cancel
      </ButtonCancel>
    ) : (
      <ButtonEdit
        id="edit-trav-contact-info-btn"
        data-testid="edit-trav-contact-info-btn"
        type="quaternary"
        onClick={() => setEditMode(true)}
      >
        Edit
      </ButtonEdit>
    );

  const getBlockValue = (value, text) => (
    <Block>
      <Block.Title>{text}</Block.Title>
      <Block.Value isDisabled={!value}>{value || "Not provided"}</Block.Value>
    </Block>
  );

  const getAddress = (address) =>
    !!address && (
      <div>
        <div>{address?.addressLines?.join(", ")}</div>
        <div>
          {address?.locality}
          {address?.locality && ", "}
          {address?.administrativeArea} {address?.postalCode}
        </div>
      </div>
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
  if (data?.title && [...GENDERS_MAP.Female, ...GENDERS_MAP.Male].includes(capitalize(data?.title)))
    fullName += `${capitalize(data?.title)}.`;
  if (data?.name?.given) fullName += ` ${data?.name?.given}`;
  if (data?.name?.middle) fullName += ` ${data?.name?.middle}`;
  if (data?.name?.family1) fullName += ` ${data?.name?.family1}`;
  if (data?.name?.family2) fullName += ` ${data?.name?.family2}`;

  return (
    <>
      <Title>
        <Title.Text>Contact information</Title.Text>
        {getAction()}
      </Title>
      <Form id="contact-info">
        {isEditMode ? (
          <>
            <TravelInfoForm form={form} data={data} />
            <ContactInformationForm form={form} data={data} />
          </>
        ) : (
          <>
            {getBlockValue(fullName, "Name")}
            {getBlockValue(
              data?.dob?.iso8601 &&
                moment(data?.dob?.iso8601, DATE_FORMAT_SERVER).format(DATE_FORMAT_UI),
              "Date of birth",
            )}
            {getBlockValue(capitalize(data?.gender), "Gender")}
            {getBlockValue(maskPhone(data?.phoneNumbers?.[0]), "Mobile phone number")}
            {getBlockValue(data?.email, "Personal email address")}
            {getBlockValue(getAddress(defaultAddress), "Address")}
          </>
        )}
      </Form>
      {isEditMode ? (
        <ButtonUpdate
          id="update-trav-contact-info-btn"
          data-testid="update-trav-contact-info-btn"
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

ContactInformation.propTypes = {
  form: PropTypes.object,
  data: PropTypes.object,
  isEditMode: PropTypes.bool,
  setEditMode: PropTypes.func.isRequired,
  addChangesCallback: PropTypes.func,
  userID: PropTypes.string,
};

export default Form.create({})(ContactInformation);
