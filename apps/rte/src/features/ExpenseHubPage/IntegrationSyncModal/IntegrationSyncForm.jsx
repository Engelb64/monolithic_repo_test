import { useState } from "react";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import { useApolloClient } from "react-apollo";
import { Link } from "react-router-dom";
import styled from "styled-components";

import { Button, DatePicker, Form, Wizard } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ComponentError from "../../../components/ComponentError";
import { GET_ERP_CHANGE_LIST } from "../../../services/graphql/queries";
import { ERP_TYPE_CODE } from "../../../utils/erp";
import { constructRoute, INTEGRATIONS_EXPORT_SOURCE } from "../../../utils/routes";

const { RangePicker } = DatePicker;

const { DialogFooter } = Wizard;

const dateFormat = "MMMM DD, YYYY";

const FormStyled = styled(Form)`
  .ant-form-item-label {
    label {
      font-weight: 700 !important;
    }
  }
`;

const RangePickerStyled = styled(RangePicker)`
  display: unset !important;

  .ant-calendar-picker-input {
    padding-left: 0 !important;
  }

  .ant-calendar-picker-icon {
    right: unset !important;
    left: 0.75rem !important;
    top: 1.125rem !important;
    color: unset !important;
  }

  width: 100%;
`;

const DatePickerStyled = styled(DatePicker)`
  display: unset !important;

  div {
    display: inline;
  }

  .ant-calendar-picker-input {
    padding-left: 3rem !important;
  }

  .ant-calendar-picker-icon {
    right: unset !important;
    left: 0.75rem !important;
    color: unset !important;
  }

  width: 100%;
`;

const DialogFooterStyled = styled(DialogFooter)`
  li:first-child {
    margin-right: auto !important;
  }
`;

const LinkStyled = styled(Link)`
  color: ${Colors.link_blue};

  :hover {
    color: ${Colors.link_blue};
    opacity: 0.8;
  }
`;

const getPrevMonthDateRange = () => {
  const prevMonth = moment().add(-1, "months");
  const startDate = moment(prevMonth).startOf("month");
  const endDate = moment(prevMonth).endOf("month");
  const range = [startDate, endDate];
  return range;
};

const IntegrationSyncForm = ({ form, nextStep, onClose, hidePostingDate, erpType }) => {
  const client = useApolloClient();
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState(false);

  const handleNext = (e) => {
    e.preventDefault();
    form.validateFields(async (err, values) => {
      if (!err) {
        setProcessing(true);

        const [from, to] = values.syncRange.map((val) => val.toISOString());
        try {
          if (hidePostingDate) {
            // ERP Connector Service still expects this, and we will someday pass something here for NetSuite,
            // so I am passing now as a placeholder.
            values.postingDate = moment();
          }

          let postingDate = values.postingDate.format();
          if (!postingDate) {
            postingDate = moment().format();
          }

          const {
            data: { erpChangeList },
          } = await client.query({
            query: GET_ERP_CHANGE_LIST,
            variables: {
              from,
              to,
              postingDate,
            },
          });

          setProcessing(false);

          nextStep({
            ...values,
            erpChangeList,
          });
        } catch (er) {
          console.error(er);
          setError(true);
          setProcessing(false);
        }
      }
    });
  };

  const renderFooter = () => (
    <DialogFooterStyled
      items={[
        <Button
          id="integration-sync-form-cancel-btn"
          key="cancel-btn"
          type="link"
          onClick={onClose}
        >
          Cancel
        </Button>,
        <Button
          id="integration-sync-form-next-btn"
          key="next-btn"
          htmlType="submit"
          type="primary"
          loading={processing}
          disabled={error}
        >
          Next
        </Button>,
      ]}
    />
  );

  if (error) {
    return (
      <>
        <ComponentError title="Something went wrong">
          <>
            There has been a configuration error. Check export settings to resolve error.{" "}
            <LinkStyled
              to={constructRoute(INTEGRATIONS_EXPORT_SOURCE, {
                erpType,
                source: "settings",
              })}
            >
              Go to export settings.
            </LinkStyled>
          </>
        </ComponentError>
        {renderFooter()}
      </>
    );
  }

  return (
    <>
      <p>Only unsynced expenses within the selected date range will be included.</p>
      <FormStyled onSubmit={handleNext}>
        <Form.Field
          as={RangePickerStyled}
          options={{
            id: "syncRange",
            rules: [
              {
                required: true,
                message: "Select a date range.",
              },
            ],
          }}
          item={{
            label: "Select a date range",
            form,
          }}
          element={{
            size: "large",
            allowClear: false,
            format: dateFormat,
          }}
        />
        <Form.Field
          as={DatePickerStyled}
          hidden={hidePostingDate}
          options={{
            id: "postingDate",
            rules: [{ required: !hidePostingDate, message: "Select a posting date." }],
          }}
          item={{
            label: "Choose a posting date",
            form,
          }}
          element={{
            size: "large",
            allowClear: false,
            format: dateFormat,
          }}
        />
        {renderFooter()}
      </FormStyled>
    </>
  );
};

IntegrationSyncForm.propTypes = {
  onClose: PropTypes.func,
  nextStep: PropTypes.func,
  form: PropTypes.object.isRequired,
  erpType: PropTypes.string,
  hidePostingDate: PropTypes.bool,
};

export default Form.create({
  mapPropsToFields: ({ data }) => {
    const { syncRange, postingDate } = data || {};
    const formData = {};
    formData.syncRange = Form.createFormField({
      value: syncRange || getPrevMonthDateRange(),
    });
    formData.postingDate = Form.createFormField({
      value: postingDate,
    });

    return formData;
  },
})(IntegrationSyncForm);
