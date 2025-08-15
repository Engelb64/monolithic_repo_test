import { useState } from "react";
import PropTypes from "prop-types";

import { Button, Form, Input, Modal, Notifier } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { useAddTripType } from "../../../common/useTripTypes";
import DataSelector from "../../../components/DataSelector";
import {
  CONTAINER_ID,
  NEW_TRIP_TYPE,
  NEW_TRIP_TYPE_CATEGORY,
  NEW_TRIP_TYPE_DELETE,
  NEW_TRIP_TYPE_SAVE,
  VALIDATION_CATEGORY,
  VALIDATION_NAME,
  VALIDATION_NAME_DIFF,
} from "../constants";
import { ButtonStyled, FieldsWrapper, RowStyled } from "./styledComponents";

const NewTripTypeForm = ({ form, fieldID, tripTypes, closeForm, categoriesList }) => {
  const [isShowDeleteDialog, setShowDeleteDialog] = useState(false);
  const { mutationRequest: addTripType, loading } = useAddTripType(fieldID);

  const onSubmit = (e) => {
    e.preventDefault();
    form.validateFields(async (err, values) => {
      if (!err) {
        try {
          await addTripType({
            name: values[NEW_TRIP_TYPE],
            category: values[NEW_TRIP_TYPE_CATEGORY],
          });

          closeForm(false);
          Notifier.notification({
            type: "success",
            message: "Changes saved",
            description: "New trip type have been saved.",
          });
        } catch {
          Notifier.notification({
            type: "error",
            message: "Changes save",
            description: "New trip type have not been saved.",
          });
        }
      }
    });
  };

  const onDelete = () => {
    if (form.getFieldValue(NEW_TRIP_TYPE) || form.getFieldValue(NEW_TRIP_TYPE_CATEGORY)) {
      setShowDeleteDialog(true);
    } else {
      closeForm(false);
    }
  };

  const onClickDelete = () => {
    setShowDeleteDialog(true);
    closeForm(false);
  };

  const getActions = () => [
    <ButtonStyled
      id={NEW_TRIP_TYPE_DELETE}
      data-testid={NEW_TRIP_TYPE_DELETE}
      key={NEW_TRIP_TYPE_DELETE}
      type="quaternary"
      size="large"
      onClick={onDelete}
    >
      Delete
    </ButtonStyled>,
    <Button
      id={NEW_TRIP_TYPE_SAVE}
      data-testid={NEW_TRIP_TYPE_SAVE}
      key={NEW_TRIP_TYPE_SAVE}
      type="primary"
      size="large"
      htmlType="submit"
      loading={loading}
    >
      Save
    </Button>,
  ];

  const getDeleteModal = () => (
    <Modal
      visible={isShowDeleteDialog}
      title="Are you sure that you want to delete changes?"
      okText="Delete changes"
      onOk={onClickDelete}
      okButtonProps={{
        type: "quaternary",
        "data-testid": "ok-modal",
        style: {
          color: Colors.danger_red,
          backgroundColor: Colors.lunar_gray,
        },
      }}
      onCancel={() => setShowDeleteDialog(false)}
      cancelButtonProps={{
        type: "quaternary",
        "data-testid": "cancel-modal",
        style: {
          color: Colors.midnight,
          backgroundColor: Colors.lunar_gray,
        },
      }}
    >
      The changes to the new trip type will not be saved.
    </Modal>
  );

  const handleInputValidation = (rule, value, callback) => {
    if (
      value &&
      tripTypes.map((type) => type.name.toLowerCase()).includes(value.trim().toLowerCase())
    ) {
      callback(VALIDATION_NAME_DIFF);
    }
    callback();
  };

  return (
    <>
      <Form id={CONTAINER_ID} onSubmit={onSubmit}>
        <RowStyled>
          <FieldsWrapper>
            <Form.Field
              as={Input}
              options={{
                id: NEW_TRIP_TYPE,
                rules: [
                  {
                    required: true,
                    message: VALIDATION_NAME,
                  },
                  {
                    validator: handleInputValidation,
                  },
                ],
              }}
              item={{
                required: true,
                form,
              }}
              element={{
                autoFocus: true,
                placeholder: "New trip type",
                size: "large",
                "data-testid": NEW_TRIP_TYPE,
              }}
            />
            <Form.Field
              as={DataSelector}
              options={{
                id: NEW_TRIP_TYPE_CATEGORY,
                rules: [
                  {
                    required: true,
                    message: VALIDATION_CATEGORY,
                  },
                ],
              }}
              item={{
                required: true,
                form,
              }}
              element={{
                placeholder: "Select a category",
                size: "large",
                children: categoriesList,
                "data-testid": NEW_TRIP_TYPE_CATEGORY,
              }}
            />
          </FieldsWrapper>
          {getActions()}
        </RowStyled>
      </Form>
      {getDeleteModal()}
    </>
  );
};

NewTripTypeForm.propTypes = {
  form: PropTypes.object,
  fieldID: PropTypes.string,
  tripTypes: PropTypes.array.isRequired,
  closeForm: PropTypes.func,
  categoriesList: PropTypes.array.isRequired,
};

export default Form.create({})(NewTripTypeForm);
