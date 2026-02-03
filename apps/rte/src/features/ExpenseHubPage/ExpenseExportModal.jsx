import { useMemo, useState } from "react";
import { get, uniq } from "lodash";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import styled from "styled-components";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@core/ui";
import {
  Checkbox,
  Col,
  Collapse,
  DatePicker,
  Form,
  Heading,
  Icon,
  Input,
  Modal,
  Radio,
  Row,
} from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import useAsyncJobs from "../../common/useAsyncJobs";
import { ASYNC_JOB, comdataTZ } from "../../utils/asyncJobs";
import { createChunkedExportJobs, shouldChunkDateRange } from "../../utils/exportHelpers";
import { GET_EXPENSE_FIELDS, GET_EXPORT_FORMS } from "../ExportConfigurationPage";

const dateFormat = "MM/DD/Y";
const { RangePicker } = DatePicker;
const { Panel } = Collapse;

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

const FormText = styled.p`
  padding-bottom: 0.5rem;
  margin: 0;
`;

const RangePickerStyled = styled(RangePicker)`
  .ant-calendar-picker-input {
    height: 2.25rem;
  }

  width: 100%;
`;

const HeadingStyled = styled(Heading)`
  padding-bottom: 0.5rem;
  color: ${Colors.monumental};
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.25rem;
`;

const HelpTooltipButton = styled.button`
  background: none;
  border: none;
  padding: 0;
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  color: ${Colors.monumental};
  margin-left: 0.25rem;
`;

const TooltipContentStyled = styled(TooltipContent)`
  font-size: 12px;
  min-width: 330px;
  max-width: 330px;
`;

const TooltipText = styled.p`
  margin: 0;
`;

const RadioStyled = styled(Radio)`
  display: block !important;
  padding-bottom: 0.5rem;

  i {
    display: inline !important;
    text-align: left !important;
    font-size: 0.875rem !important;
    margin-left: 0.563rem !important;
  }

  .ant-tooltip-inner {
    min-width: 18.75rem !important;
    font-size: 0.75rem !important;
  }
`;

const RowStyled = styled(Row)`
  max-width: 31.25rem !important;
`;

const CollapseStyled = styled(Collapse)`
  .ant-collapse-item {
    border-bottom: none !important;
  }

  .ant-collapse-content > .ant-collapse-content-box {
    padding: 0 !important;
  }

  .ant-collapse-header {
    i {
      top: 40% !important;
      margin-left: -1rem !important;
    }

    padding: 0 0 0.5rem !important;
    display: inline-block;
    padding-left: 1rem !important;
    color: ${Colors.link_blue} !important;
    font-size: 0.875rem !important;
    font-weight: 400 !important;
    text-decoration: underline;
    border-radius: 4px;
    transition: outline 0.2s ease;
    outline: none;

    &:focus {
      outline: 2px solid #1890ff !important;
      outline-offset: 1px !important;
    }

    &:focus-visible {
      outline: 2px solid #1890ff !important;
      outline-offset: 1px !important;
    }
  }
`;

const RadioGroup = styled(Radio.Group)`
  .ant-radio-wrapper:last-child {
    padding-bottom: 0 !important;
  }
`;

const WarningMessage = styled.p`
  color: ${Colors.danger_red};
  font-weight: 400;
  font-size: 0.75rem;
  line-height: 1.25rem;
  margin: 0;
  padding-bottom: 0.5rem;
`;

const FilterByDate = {
  postedDateTime: "postedDateTime",
  dateTime: "dateTime",
  approvedDateTime: "approvedDateTime",
  lockedDateTime: "lockedDateTime",
};

const FileFormat = {
  csv: "csv",
  xls: "xls",
  pdf: "pdf",
};

const DefaultExpensesType = {
  isCCTransaction: true,
  isReimbursableExpenses: true,
};

const DefaultExpenseStatuses = {
  isUnsubmitted: true,
  isInReview: true,
  isReviewed: true,
  isArchived: true,
};

const CheckboxTypes = {
  expenses: "expenses",
  statuses: "statuses",
};

const ExpenseExportModal = ({
  form,
  onClose,
  defaultDateRange,
  defaultReportName,
  jobType,
  filter,
}) => {
  const [isRangeError, setIsRangeError] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [, upsertAsyncJob] = useAsyncJobs();
  const [dateRange, setDateRange] = useState(FilterByDate.postedDateTime);
  const [isOnlyOOP, setIsOnlyOOP] = useState(false);
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const { data: expenseFieldsData } = useQuery(GET_EXPENSE_FIELDS, {
    fetchPolicy: "cache-and-network",
  });
  const expenseFields = get(expenseFieldsData, "expenseFields", []);
  const { data: exportFormsData } = useQuery(GET_EXPORT_FORMS, {
    fetchPolicy: "cache-and-network",
  });
  const isJobTypeExpensesExportsInsights = jobType === ASYNC_JOB.ExpensesExportsInsights;
  const exportFormFields = get(exportFormsData, "exportForms[0].fields", []);

  const showFilePostingDateField = useMemo(() => {
    const postingDateField = expenseFields.find((item) => item.name === "File Posting Date");
    if (!postingDateField) return false;
    const concatenatedFields = exportFormFields.filter((item) => item?.decorations?.fieldIDs);
    const isPostingDateFieldConcatenated = concatenatedFields.some((item) =>
      item.decorations.fieldIDs.includes(postingDateField.ID),
    );
    return (
      isPostingDateFieldConcatenated ||
      exportFormFields.some((item) => item.referenceID === postingDateField.ID)
    );
  }, [expenseFields, exportFormFields]);

  const isFilteredByApprovedDateTime = dateRange === FilterByDate.approvedDateTime;
  const isFilteredByLockedDateTime = dateRange === FilterByDate.lockedDateTime;
  const isOnlyOOPInInsightsExport = isJobTypeExpensesExportsInsights && isOnlyOOP;

  const checkIsOptionsClosed = (values) => Object.values(values).includes(undefined);

  const getExpenseStatuses = ({
    isUnsubmitted,
    isInReview,
    isReviewed,
    isArchived,
    isCCTransaction,
    isReimbursableExpenses,
  }) => {
    const result = [];

    if (isCCTransaction) {
      isUnsubmitted && result.push("unsubmitted", "readyToSubmit");
      isInReview && result.push("submitted");
      isReviewed && result.push("approved");
      isArchived && result.push("readyToPost");
    }

    if (isReimbursableExpenses) {
      isInReview && result.push("submitted");
      isReviewed && result.push("approved");
      isArchived && result.push("readyToPost");
    }

    return uniq(result);
  };

  const handleExpenseExport = (e) => {
    e.preventDefault();
    form.validateFields(async (err, values) => {
      if (!err) {
        setIsLoading(true);

        const {
          exportPeriod,
          exportName: name,
          isArchived,
          isInReview,
          isReviewed,
          isUnsubmitted,
          isCCTransaction,
          isReimbursableExpenses,
          format,
          filePostingDate,
        } = values;

        const isOptionsClosed = checkIsOptionsClosed({
          isArchived,
          isInReview,
          isReviewed,
          isUnsubmitted,
          isCCTransaction,
          isReimbursableExpenses,
        });

        const expenseStatuses = getExpenseStatuses(
          isOptionsClosed
            ? {
                ...DefaultExpenseStatuses,
                ...DefaultExpensesType,
              }
            : {
                isArchived,
                isInReview,
                isReviewed,
                isUnsubmitted,
                isCCTransaction,
                isReimbursableExpenses,
              },
        );

        const [startDate, endDate] = exportPeriod;
        // User only selects date, not time, so skip the time part
        // consider it CST and start days from midnight
        const start = moment.tz(startDate.format(dateFormat), dateFormat, comdataTZ).startOf("day");

        const end = moment.tz(endDate.format(dateFormat), dateFormat, comdataTZ).endOf("day");

        const variables = {
          name,
          start: start.format(),
          end: end.format(),
          filterByDate: dateRange,
          expenseStatuses,
          format,
          filePostingDate: filePostingDate ?? "",
        };
        // This is used only for insights expenses export
        if (isJobTypeExpensesExportsInsights) variables.jobType = "insights";
        if (filter) variables.filter = filter;

        variables.isOOP =
          !isOptionsClosed && !(isCCTransaction && isReimbursableExpenses)
            ? isReimbursableExpenses && !isCCTransaction
            : variables.isOOP;

        // Check if we should chunk the date range (12+ months)
        const exportPromise = shouldChunkDateRange(start, end, 12)
          ? createChunkedExportJobs(
              upsertAsyncJob,
              { ...variables, jobType },
              start,
              end,
              comdataTZ,
            )
          : upsertAsyncJob({
              jobType,
              variables,
            });
        await exportPromise;

        setIsLoading(false);

        if (onClose) onClose();
      }
    });
  };

  const handleDateRangeOptionChange = (e) => {
    setDateRange(e.target.value);

    switch (e.target.value) {
      case FilterByDate.dateTime:
      case FilterByDate.postedDateTime:
        form.setFieldsValue({
          isUnsubmitted: true,
          isInReview: true,
          isReviewed: true,
          isArchived: true,
        });
        break;
      case FilterByDate.approvedDateTime:
        form.setFieldsValue({
          isUnsubmitted: false,
          isInReview: false,
          isReviewed: true,
          isArchived: true,
        });
        break;
      case FilterByDate.lockedDateTime:
        form.setFieldsValue({
          isUnsubmitted: false,
          isInReview: false,
          isReviewed: false,
          isArchived: true,
        });
        break;
      default:
        break;
    }
  };

  const handleCheckboxChange = (e) => {
    form.setFieldsValue({ [e.target.id]: e.target.checked });
    const values = form.getFieldsValue();
    if (!values.isCCTransaction && values.isReimbursableExpenses) {
      form.setFieldsValue({ isUnsubmitted: false });
      if (isJobTypeExpensesExportsInsights) {
        form.setFieldsValue({ isInReview: false });
      }

      setIsOnlyOOP(true);
    } else {
      setIsOnlyOOP(false);
    }
  };

  const checkCheckboxesValue = (obj) =>
    Object.values(obj).includes(true) ? null : (
      <WarningMessage>Please make a selection</WarningMessage>
    );

  const renderWarningMessage = (checkboxType) => {
    const values = form.getFieldsValue();
    const expensesStatuses = {
      isArchived: values.isArchived,
      isInReview: values.isInReview,
      isReviewed: values.isReviewed,
      isUnsubmitted: values.isUnsubmitted,
    };
    const expensesTypes = {
      isCCTransaction: values.isCCTransaction,
      isReimbursableExpenses: values.isReimbursableExpenses,
    };

    const isOptionsClosed = checkIsOptionsClosed({
      ...expensesStatuses,
      ...expensesTypes,
    });
    if (isOptionsClosed) return null;

    switch (checkboxType) {
      case CheckboxTypes.statuses: {
        return checkCheckboxesValue(expensesStatuses);
      }
      case CheckboxTypes.expenses: {
        return checkCheckboxesValue(expensesTypes);
      }
      default: {
        const isError =
          checkCheckboxesValue(expensesStatuses) || checkCheckboxesValue(expensesTypes);
        return isError;
      }
    }
  };

  const renderDateRangeOptions = () => (
    <>
      <RadioStyled value={FilterByDate.postedDateTime}>By settlement date</RadioStyled>
      <RadioStyled value={FilterByDate.dateTime}>By transaction date</RadioStyled>
      <RadioStyled id="by-approval-date" value={FilterByDate.approvedDateTime}>
        By approval date
        <TooltipProvider delayDuration={300}>
          <Tooltip open={tooltipOpen} onOpenChange={setTooltipOpen}>
            <TooltipTrigger asChild>
              <HelpTooltipButton
                type="button"
                aria-label="Information about approval date filtering"
                id="approved-expenses-help-message"
                onMouseEnter={() => setTooltipOpen(true)}
                onMouseLeave={() => setTooltipOpen(false)}
                onFocus={() => setTooltipOpen(true)}
                onBlur={() => setTooltipOpen(false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setTooltipOpen(!tooltipOpen);
                  } else if (e.key === "Escape") {
                    setTooltipOpen(false);
                  }
                }}
              >
                <Icon type="question-circle" />
              </HelpTooltipButton>
            </TooltipTrigger>
            <TooltipContentStyled side="top" align="start" sideOffset={5}>
              <TooltipText>
                Only fully approved expenses will be included. The date of approval by the last
                approver will be used.
              </TooltipText>
            </TooltipContentStyled>
          </Tooltip>
        </TooltipProvider>
      </RadioStyled>
      <RadioStyled value={FilterByDate.lockedDateTime}>By archive date</RadioStyled>
    </>
  );

  const renderFileFormatOptions = () => (
    <>
      <RadioStyled value={FileFormat.csv}>.CSV</RadioStyled>
      <RadioStyled value={FileFormat.xls}>Excel</RadioStyled>
    </>
  );

  const title = isJobTypeExpensesExportsInsights ? "Export Report" : "Report Export";

  const subtext = isJobTypeExpensesExportsInsights
    ? "You can choose custom options to further filter your data."
    : "Name the report and make your selections below.";

  const handleDateRangeChange = ([start, end]) => {
    setIsRangeError(Math.abs(start.diff(end, "month")) >= 12);
  };

  return (
    <Modal
      visible
      title={title}
      okText="Export"
      onOk={handleExpenseExport}
      okButtonProps={{
        "data-testid": "Submit Export Button",
        type: "primary",
        loading: isLoading,
        icon: "download",
        disabled: renderWarningMessage() || isRangeError,
      }}
      onCancel={onClose}
      cancelButtonProps={{ type: "cancel" }}
    >
      <FormText>{subtext}</FormText>
      <FormStyled>
        <Form.Field
          as={Input}
          options={{
            id: "exportName",
            rules: [
              {
                required: true,
                message: "Enter a name for your export",
              },
              {
                max: 255,
                message: "Name cannot be more than 255 characters.",
              },
            ],
            initialValue: defaultReportName,
          }}
          item={{
            label: "Report name",
            form,
          }}
          element={{
            size: "large",
            allowClear: false,
            placeholder: "Report name",
          }}
        />
        <Form.Field
          as={RangePickerStyled}
          options={{
            id: "exportPeriod",
            initialValue: defaultDateRange
              ? [moment(defaultDateRange.start), moment(defaultDateRange.end)]
              : [],
            rules: [
              {
                required: true,
                message: "Select a date range to export.",
              },
            ],
          }}
          item={{
            label: "Date range",
            form,
          }}
          element={{
            size: "large",
            onChange: handleDateRangeChange,
            allowClear: false,
            format: dateFormat,
            "aria-label": "Date range: Start date and End date",
          }}
        />
        {isRangeError && (
          <WarningMessage>Invalid Date Range. Range must be less than 12 months</WarningMessage>
        )}
        {showFilePostingDateField && (
          <Form.Field
            as={Input}
            options={{
              id: "filePostingDate",
            }}
            item={{
              label: "Posting date",
              form,
            }}
            element={{
              size: "large",
              allowClear: false,
              placeholder: "Posting date",
            }}
          />
        )}
        <Col>
          <HeadingStyled as="h6">FILE FORMAT</HeadingStyled>
          <Form.Field
            as={RadioGroup}
            options={{
              id: "format",
              initialValue: FileFormat.csv,
            }}
            item={{
              form,
            }}
            element={{
              children: renderFileFormatOptions(),
            }}
          />
        </Col>
        <CollapseStyled bordered={false} expandIconPosition="left">
          <Panel header="Custom options" tabIndex={0}>
            {!isJobTypeExpensesExportsInsights && (
              <FormText>
                Please note that change reports are unavailable for custom exports.
              </FormText>
            )}
            <Col>
              <HeadingStyled as="h6">DATE RANGE OPTIONS</HeadingStyled>
              <Form.Field
                as={RadioGroup}
                options={{
                  id: "dateRange",
                  initialValue: FilterByDate.postedDateTime,
                }}
                item={{
                  form,
                }}
                element={{
                  children: renderDateRangeOptions(),
                  onChange: handleDateRangeOptionChange,
                }}
              />
            </Col>

            <RowStyled>
              <Col>
                <HeadingStyled as="h6">EXPENSES</HeadingStyled>
                <Form.Field
                  as={Checkbox}
                  options={{
                    id: "isCCTransaction",
                    valuePropName: "checked",
                    initialValue: DefaultExpensesType.isCCTransaction,
                  }}
                  item={{
                    form,
                  }}
                  element={{
                    children: "CenterCard expenses",
                    onChange: handleCheckboxChange,
                  }}
                />
                <Form.Field
                  as={Checkbox}
                  options={{
                    id: "isReimbursableExpenses",
                    valuePropName: "checked",
                    initialValue: DefaultExpensesType.isReimbursableExpenses,
                  }}
                  item={{
                    form,
                  }}
                  element={{
                    children: "Reimbursable expenses",
                    onChange: handleCheckboxChange,
                  }}
                />
              </Col>
              {renderWarningMessage(CheckboxTypes.expenses)}
            </RowStyled>

            <RowStyled>
              <Col>
                <HeadingStyled as="h6">STATUSES</HeadingStyled>
                <Form.Field
                  as={Checkbox}
                  options={{
                    id: "isUnsubmitted",
                    valuePropName: "checked",
                    initialValue: DefaultExpenseStatuses.isUnsubmitted,
                  }}
                  item={{
                    form,
                  }}
                  element={{
                    disabled:
                      isFilteredByApprovedDateTime || isFilteredByLockedDateTime || isOnlyOOP,
                    children: "Unsubmitted (CenterCard expenses only)",
                    onChange: handleCheckboxChange,
                  }}
                />
                <Form.Field
                  as={Checkbox}
                  options={{
                    id: "isInReview",
                    valuePropName: "checked",
                    initialValue: DefaultExpenseStatuses.isInReview,
                  }}
                  item={{
                    form,
                  }}
                  element={{
                    disabled:
                      isFilteredByApprovedDateTime ||
                      isFilteredByLockedDateTime ||
                      isOnlyOOPInInsightsExport,
                    children: `In Review${
                      isJobTypeExpensesExportsInsights ? " (CenterCard expenses only)" : ""
                    }`,
                    onChange: handleCheckboxChange,
                  }}
                />
                <Form.Field
                  as={Checkbox}
                  options={{
                    id: "isReviewed",
                    valuePropName: "checked",
                    initialValue: DefaultExpenseStatuses.isReviewed,
                  }}
                  item={{
                    form,
                  }}
                  element={{
                    disabled: isFilteredByLockedDateTime,
                    children: "Reviewed",
                    onChange: handleCheckboxChange,
                  }}
                />
                <Form.Field
                  as={Checkbox}
                  options={{
                    id: "isArchived",
                    valuePropName: "checked",
                    initialValue: DefaultExpenseStatuses.isArchived,
                  }}
                  item={{
                    form,
                  }}
                  element={{
                    children: `Archived`,
                    onChange: handleCheckboxChange,
                  }}
                />
              </Col>
              {renderWarningMessage(CheckboxTypes.statuses)}
            </RowStyled>
          </Panel>
        </CollapseStyled>
      </FormStyled>
    </Modal>
  );
};

ExpenseExportModal.propTypes = {
  onClose: PropTypes.func,
  form: PropTypes.object.isRequired,
  defaultDateRange: PropTypes.object,
  defaultReportName: PropTypes.string,
  jobType: PropTypes.string,
  filter: PropTypes.string,
};

ExpenseExportModal.defaultProps = {
  jobType: ASYNC_JOB.ExpenseExport,
};

export default Form.create({})(ExpenseExportModal);
