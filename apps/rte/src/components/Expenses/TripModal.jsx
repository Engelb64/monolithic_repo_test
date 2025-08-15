import { useCallback, useContext, useEffect, useState } from "react";
import { get } from "lodash";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Alert, DatePicker, Form, Input, Modal, Notifier, Spin } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import useTripTypes from "../../common/useTripTypes";
import { CREATE_TRIP, UPDATE_TRIP } from "../../services/graphql/mutations";
import { GET_TRIPS } from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { comdataTZ } from "../../utils/asyncJobs";
import DataSelector from "../DataSelector";

const CREATE_MODAL_TYPE = "create";
const EDIT_MODAL_TYPE = "edit";

const dateFormat = "MM/DD/Y";
const { RangePicker } = DatePicker;

const FormStyled = styled(Form)`
  .ant-form-item-label {
    label {
      font-weight: 700 !important;
    }
  }

  .ant-form-item {
    margin-bottom: 0 !important;
  }
`;

const RangePickerStyled = styled(RangePicker)`
  .ant-calendar-picker-input {
    height: 2.25rem;
  }

  width: 100%;
`;

const SpinStyled = styled(Spin)`
  display: flex !important;
  flex: 1 !important;
  align-items: center !important;
  justify-content: center !important;
  min-height: 100% !important;
`;

const TripModal = ({
  authUser,
  expense,
  field,
  form,
  onClose,
  modalType,
  visible,
  setTrip,
  trip,
  formatTripDates,
  setTripFieldValue,
  dataLoading,
  withExpenseUpdate,
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setError] = useState(false);
  const { tripTypes } = useTripTypes();
  const isCreateModal = modalType === CREATE_MODAL_TYPE;
  const isEditModal = modalType === EDIT_MODAL_TYPE;

  useEffect(
    () => {
      if (trip && isEditModal) {
        // set fields in order to use setFieldsValue
        form.getFieldDecorator("tripName", { initialValue: "" });
        form.getFieldDecorator("tripType", { initialValue: "" });
        form.getFieldDecorator("tripPeriod", {
          initialValue: [],
        });
        form.getFieldDecorator("tripPurpose", { initialValue: "" });
        const values = {
          tripName: trip.name,
          tripType: trip.type,
          tripPeriod: [
            moment(trip.startDateTime, "YYYY/MM/D"),
            moment(trip.endDateTime, "YYYY/MM/D"),
          ],
        };
        // TODO: add groupTrip once implemented
        if (trip?.purpose) {
          values.tripPurpose = trip?.purpose;
        }
        form.setFieldsValue(values);
      }
      if (isCreateModal) {
        form.resetFields();
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trip, modalType],
  );

  const activeTripTypes = useCallback(
    () => tripTypes.filter((tripType) => !tripType.isDeleted),
    [tripTypes],
  );

  const [createTrip] = useMutation(CREATE_TRIP, {
    refetchQueries: [
      {
        query: GET_TRIPS,
        variables: {
          userid: authUser.ID,
          withExpenses: !withExpenseUpdate,
          sort: "startDateTime|desc",
        },
      },
    ],
    onError: (err) => {
      setError(true);
      API.logError(API.LogLevel.error, {
        message: "createTrip GraphQL error",
        details: {
          error: err,
        },
      });
      Notifier.notification({
        type: "error",
        message: "Create a new trip",
        description: "Failed to create a trip. Please try again.",
      });
    },
  });

  const [updateTrip] = useMutation(UPDATE_TRIP, {
    onError: (err) => {
      setError(true);
      API.logError(API.LogLevel.error, {
        message: "updateTrip GraphQL error",
        details: {
          error: err,
        },
      });
    },
  });

  const expenseDetailsContext = useContext(ExpenseDetailsContext);
  const userOrgID = get(authUser, "organization.ID");
  const handleUpdateTripID = (e) => {
    if (expenseDetailsContext) {
      const { updateExpense } = expenseDetailsContext;
      updateExpense(field, expense.ID, { [field.property]: e.ID });
    }
  };
  const handleCreateTrip = (e) => {
    e.preventDefault();
    if (hasError) setError(false);
    form.validateFields(async (err, values) => {
      if (err) {
        return;
      }
      setIsLoading(true);

      const { tripName, tripPeriod, tripPurpose, tripType } = values;
      if (!tripName.trim()) {
        form.setFields({
          tripName: {
            value: "",
            errors: [new Error("Enter a name for your trip")],
          },
        });
        setIsLoading(false);
        return;
      }
      const [startDate, endDate] = tripPeriod;
      const startDateTime = moment
        .tz(startDate.format(dateFormat), dateFormat, comdataTZ)
        .startOf("day")
        .format();
      const endDateTime = moment
        .tz(endDate.format(dateFormat), dateFormat, comdataTZ)
        .endOf("day")
        .format();

      const input = {
        name: tripName.trim(),
        purpose: tripPurpose.trim(),
        type: tripType,
        startDateTime,
        endDateTime,
      };

      try {
        const response = await createTrip({
          variables: {
            orgID: userOrgID,
            input,
          },
        });
        if (!withExpenseUpdate) {
          Notifier.notification({
            type: "success",
            message: "Create a new trip",
            description: "Trip was created.",
          });
          setIsLoading(false);
          onClose();
          return;
        }
        if (response?.data?.createTrip?.ID) {
          await handleUpdateTripID(response.data.createTrip);
          const createdTrip = response.data.createTrip;
          createdTrip.subText = formatTripDates(createdTrip);
          setTrip(createdTrip);
          setTripFieldValue(createdTrip.ID);
          onClose();
        }
      } catch {
        setError(true);
      }
      setIsLoading(false);
    });
  };

  const handleUpdateTrip = (e) => {
    e.preventDefault();
    if (hasError) setError(false);
    form.validateFields(async (err, values) => {
      if (err) {
        return;
      }
      setIsLoading(true);

      const { tripName, tripPeriod, tripPurpose, tripType } = values;
      const [startDate, endDate] = tripPeriod;
      const startDateTime = moment
        .tz(startDate.format(dateFormat), dateFormat, comdataTZ)
        .startOf("day")
        .format();
      const endDateTime = moment
        .tz(endDate.format(dateFormat), dateFormat, comdataTZ)
        .endOf("day")
        .format();

      // TODO: update groupEventID when functionality is implemented

      const input = [
        {
          op: "replace",
          path: "/name",
          value: tripName,
        },
        {
          op: "replace",
          path: "/startDateTime",
          value: startDateTime,
        },
        {
          op: "replace",
          path: "/endDateTime",
          value: endDateTime,
        },
        {
          op: trip.type ? "replace" : "add",
          path: "/type",
          value: tripType,
        },
      ];

      if (tripPurpose) {
        input.push({
          op: trip.purpose ? "replace" : "add",
          path: "/purpose",
          value: tripPurpose,
        });
      }

      try {
        const response = await updateTrip({
          variables: {
            id: trip.ID,
            orgID: userOrgID,
            input,
          },
        });
        if (response?.data?.updateTrip?.ID) {
          const updatedTrip = response.data.updateTrip;
          updatedTrip.subText = formatTripDates(updatedTrip);
          setTrip(updatedTrip);
          onClose();
        }
      } catch {
        setError(true);
      }
      setIsLoading(false);
    });
  };

  if (dataLoading) {
    return (
      <Modal
        visible={visible}
        centered
        title="Edit trip"
        okButtonProps={{
          disabled: true,
        }}
        okText="Save"
        onCancel={onClose}
        cancelButtonProps={{ type: "cancel" }}
      >
        <SpinStyled spinning size="medium" />
      </Modal>
    );
  }

  const modalTitle = isCreateModal ? "Create a new trip" : "Edit trip";
  const submitBtnLabel = isCreateModal ? "Create Trip" : "Save";
  const okButtonProps = isCreateModal && {
    "data-testid": "Create Trip",
    type: "primary",
    loading: isLoading,
  };

  return (
    <Modal
      visible={visible}
      centered
      title={modalTitle}
      okText={submitBtnLabel}
      onOk={isCreateModal ? handleCreateTrip : handleUpdateTrip}
      okButtonProps={okButtonProps}
      onCancel={onClose}
      cancelButtonProps={{ type: "cancel" }}
    >
      {hasError && (
        <Alert showIcon type="error" message="Oops! Something went wrong. Please try again." />
      )}
      <FormStyled>
        <Form.Field
          as={Input}
          name="tripName"
          options={{
            id: "tripName",
            rules: [
              {
                required: true,
                message: "Enter a name for your trip",
              },
              {
                max: 255,
                message: "Trip name cannot be more than 255 characters.",
              },
            ],
          }}
          item={{
            label: "Trip name",
            form,
          }}
          element={{
            size: "large",
            allowClear: false,
            placeholder: "Add a trip name",
          }}
        />
        {withExpenseUpdate && (
          <Form.Field
            as={Input}
            options={{
              id: "groupTrip",
              rules: [
                {
                  max: 255,
                  message: "Trip cannot be more than 255 characters.",
                },
              ],
            }}
            item={{
              label: "Group trip",
              form,
            }}
            element={{
              size: "large",
              allowClear: false,
            }}
          />
        )}
        <Form.Field
          as={DataSelector}
          name="tripType"
          options={{
            id: "tripType",
            rules: [
              {
                required: true,
                message: "Enter a type for your trip",
              },
              {
                max: 255,
                message: "Trip type cannot be more than 255 characters.",
              },
            ],
          }}
          item={{
            label: "Trip type",
            form,
            disabled: true,
          }}
          element={{
            optionKey: "name",
            optionValue: "name",
            size: "large",
            children: activeTripTypes,
            placeholder: "Select a trip type",
            style: { width: "60%" },
          }}
        />
        <Form.Field
          as={RangePickerStyled}
          options={{
            id: "tripPeriod",
            rules: [
              {
                required: true,
                message: "Select a date range",
              },
            ],
          }}
          item={{
            label: "Trip dates",
            form,
          }}
          element={{
            size: "large",
            allowClear: false,
            format: dateFormat,
            style: { width: "60%" },
            placeholder: ["Select start date", "Select end date"],
          }}
        />
        <Form.Field
          as={Input}
          options={{
            id: "tripPurpose",
            initialValue: isEditModal ? trip?.purpose : "",
            rules: [
              {
                max: 500,
                message: "Trip purpose cannot be more than 500 characters.",
              },
            ],
          }}
          item={{
            label: "Trip purpose",
            form,
          }}
          element={{
            size: "large",
            allowClear: false,
            placeholder: "Add a purpose for this trip",
          }}
        />
      </FormStyled>
    </Modal>
  );
};

TripModal.propTypes = {
  authUser: PropTypes.object,
  onClose: PropTypes.func,
  trip: PropTypes.object,
  setTrip: PropTypes.func,
  formatTripDates: PropTypes.func,
  form: PropTypes.object,
  expense: PropTypes.object,
  field: PropTypes.object,
  modalType: PropTypes.oneOf([EDIT_MODAL_TYPE, CREATE_MODAL_TYPE]),
  setTripFieldValue: PropTypes.func,
  dataLoading: PropTypes.bool,
  withExpenseUpdate: PropTypes.bool,
  visible: PropTypes.bool.isRequired,
};

TripModal.defaultProps = {
  withExpenseUpdate: true,
};

export default withAuthUser(Form.create({})(TripModal));
