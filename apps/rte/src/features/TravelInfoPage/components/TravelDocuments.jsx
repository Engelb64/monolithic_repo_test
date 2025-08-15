import { useEffect, useMemo, useState } from "react";
import { isNull } from "lodash";
import moment from "moment";
import PropTypes from "prop-types";

import { Form, Notifier } from "@core/ui-legacy";

import { useUpdateTraveler } from "../../../common/useTravelInfo";
import { DATE_FORMAT_SERVER, DATE_FORMAT_UI, DOCUMENTS } from "../constants";
import CancelModal from "./CancelModal";
import {
  Block,
  ButtonCancel,
  ButtonEdit,
  ButtonUpdate,
  DataBlock,
  Title,
} from "./styledComponents";
import TravelDocumentsForm from "./TravelDocumentsForm";

const TravelDocuments = ({
  data,
  form,
  isEditMode,
  setEditMode,
  countries,
  userID,
  addChangesCallback,
}) => {
  const [isShowCancelDialog, setShowCancelDialog] = useState(false);

  const { updateTraveler, loading } = useUpdateTraveler(userID);

  const countriesList = useMemo(
    () => countries.map((code) => ({ ID: code.isoCode, name: code.isoCode })),
    [countries],
  );

  useEffect(() => {
    addChangesCallback(() => form.isFieldsTouched(), DOCUMENTS);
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
          const request = { spotnana: { identityDocs: {} } };

          if (values.docId) {
            request.spotnana.identityDocs.passport = {
              docId: values.docId?.toString() || null,
              issueCountry: values.issueCountry,
              nationalityCountry: values.nationalityCountry,
              expiryDate: {
                iso8601: values?.expiryDate?.format(DATE_FORMAT_SERVER),
              },
              issuedDate: {
                iso8601: values?.issuedDate?.format(DATE_FORMAT_SERVER),
              },
            };
          }
          if (values?.knownTravelerNumber && values?.issueCountry) {
            request.spotnana.identityDocs.ktn = {
              number: values.knownTravelerNumber,
              issueCountry: values.issueCountry,
            };
          }
          if (values?.redressNumber && values?.issueCountry) {
            request.spotnana.identityDocs.redress = {
              number: values?.redressNumber,
              issueCountry: values?.issueCountry,
            };
          }
          if (!values.knownTravelerNumber || isNull(values.knownTravelerNumber)) {
            request.spotnana.identityDocs.ktn = null;
          }

          if (!values.redressNumber || isNull(values.redressNumber)) {
            request.spotnana.identityDocs.redress = null;
          }

          await updateTraveler({
            variables: {
              input: request,
            },
          });

          Notifier.notification({
            type: "success",
            message: "Changes saved",
            description: "Travel documents have been saved.",
          });
        } catch {
          Notifier.notification({
            type: "error",
            message: "Changes save",
            description: "Travel documents have not been saved.",
          });
        }
        setEditMode(false);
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
        id="cancel-travel-documents-btn"
        data-testid="cancel-travel-documents-btn"
        type="quaternary"
        onClick={onClickCancel}
      >
        Cancel
      </ButtonCancel>
    ) : (
      <ButtonEdit
        id="edit-travel-documents-btn"
        data-testid="edit-travel-documents-btn"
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

  return (
    <>
      <Title>
        <Title.Text>Travel documents</Title.Text>
        {getAction()}
      </Title>
      <Form id="travel-documents">
        {isEditMode ? (
          <TravelDocumentsForm form={form} data={data} countries={countriesList} />
        ) : (
          <>
            {getBlockValue(data?.passport?.docId, "Passport number")}
            {getBlockValue(
              data?.passport?.issueCountry || data?.ktn?.issueCountry,
              "Passport issuing country",
            )}
            {getBlockValue(data?.passport?.nationalityCountry, "Nationality")}
            <DataBlock>
              {getBlockValue(
                data?.passport?.issuedDate?.iso8601 &&
                  moment(data?.passport?.issuedDate?.iso8601, DATE_FORMAT_SERVER).format(
                    DATE_FORMAT_UI,
                  ),
                "Passport issue date",
              )}
              {getBlockValue(
                data?.passport?.expiryDate?.iso8601 &&
                  moment(data?.passport?.expiryDate?.iso8601, DATE_FORMAT_SERVER).format(
                    DATE_FORMAT_UI,
                  ),
                "Passport expiry date",
              )}
            </DataBlock>
            {getBlockValue(data?.ktn?.number, "Known traveler number")}
            {getBlockValue(data?.redress?.number, "Redress number")}
          </>
        )}
      </Form>
      {isEditMode ? (
        <ButtonUpdate
          id="update-travel-documents-btn"
          data-testid="update-travel-documents-btn"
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

TravelDocuments.propTypes = {
  form: PropTypes.object,
  data: PropTypes.object,
  isEditMode: PropTypes.bool,
  setEditMode: PropTypes.func.isRequired,
  countries: PropTypes.array,
  userID: PropTypes.string,
};

export default Form.create({})(TravelDocuments);
