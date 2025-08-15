import { useEffect, useMemo, useState } from "react";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import { useApolloClient, useMutation, useQuery } from "react-apollo";
import styled from "styled-components";

import { Button, Date, Ellipsis, Modal, Notifier, OverlineLabel, Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import useAsyncJobs from "../../common/useAsyncJobs";
import ComponentError from "../../components/ComponentError";
import PageTitle from "../../components/PageTitle";
import { DELETE_EXPENSE_EXPORT } from "../../services/graphql/mutations";
import { GET_EXPENSE_EXPORT, GET_EXPENSE_EXPORTS } from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { fileDownload } from "../../utils";
import { ASYNC_JOB, comdataTZ, dateFormat } from "../../utils/asyncJobs";
import { EXPENSE_HUB } from "../../utils/routes";

const Actions = styled.div`
  color: ${Colors.monumental};
  display: flex;
  align-items: center;
  justify-content: end;
`;

const DateRange = styled.span`
  color: ${Colors.monumental};
`;

const CustomReportMessage = styled.i`
  color: black !important;
`;

const ChangeCountLabel = styled.div`
  color: ${Colors.monumental};
  text-align: right;
  margin-right: 190px;
`;

const ReportsTable = styled(Table)`
  && {
    tr td {
      cursor: default;
      min-width: 200px;
    }

    .ant-table-row-level-0 {
      cursor: pointer;
    }

    .ant-table-row-level-1 td {
      padding-left: 20px !important;
      background-color: ${Colors.bg_gray};
    }

    .ant-table-row-level-1 td:first-child {
      padding: 26px 16px 27px !important;
    }

    .ant-table-row-level-1 ${DateRange} {
      display: none;
    }

    .ant-table-row-level-1 ${Actions} {
      display: none;
    }
  }
`;

const CheckForChangesButton = styled(Button)`
  margin-right: 15px;
`;

const DownloadLink = styled(Button)`
  padding: 0 !important;

  span {
    text-decoration: underline !important;
    color: black !important;
  }
`;

const ReportsCellText = styled.span`
  font-style: normal;
  font-weight: 500;
  font-size: 14px;
  line-height: 20px;
  color: ${Colors.monumental};
`;

const limit = 25;

const downloadFile = (uri, fileName, fileFormat) => {
  API.downloadFileFromURI(uri, fileFormat).then((blob) => {
    fileDownload(blob, fileName, fileFormat);
  });
};

const ReportsPage = ({ history }) => {
  // Apollo client
  const client = useApolloClient();

  // State
  const [pageNumber, setPageNumber] = useState(1);
  const [currentReport, setCurrentReport] = useState(null);
  const [currentReportLoading, setCurrentReportLoading] = useState(null);
  const [deletingReport, setDeletingReport] = useState(false);
  const [actionsDisabled, setActionsDisabled] = useState({});

  // Call to delete an Expense Export
  const [deleteExpenseExport] = useMutation(DELETE_EXPENSE_EXPORT);

  // Call to insert/update an Asynchronous Job
  const [{ jobs }, upsertAsyncJob] = useAsyncJobs();

  // Call to get Expense Exports
  const variables = { limit };

  const {
    data = {},
    loading,
    error,
    refetch,
  } = useQuery(GET_EXPENSE_EXPORTS, {
    variables,
    fetchPolicy: "cache-and-network",
  });

  const isLoading = !data?.expenseExports && loading;

  const expenseExports = useMemo(() => {
    const rowActionsDisabled = {};
    if (!isLoading && data.expenseExports) {
      const exports = data.expenseExports.items.map((expenseExport) => {
        // If expense export is pending, disable Check for changes button
        rowActionsDisabled[expenseExport.ID] = expenseExport.status === "pending";
        // Modify the changeReports array with data we need from the parent
        const { changeReports, ...rest } = expenseExport;
        if (changeReports.length > 0) {
          // The ChangeReport object does not have a name, but inherits the
          // name from the ExpenseExport.
          expenseExport.changeReports = changeReports.map((changeReport) => {
            const decorated = { ...changeReport };
            decorated.exportID = expenseExport.ID;
            decorated.format = expenseExport.format;
            decorated.filterByDate = expenseExport.filterByDate;
            decorated.isChangeReport = true;
            decorated.name = `${expenseExport.name}-Changes-${moment(changeReport.timeStamp).format(
              dateFormat,
            )}`;
            return decorated;
          });
          return expenseExport;
        }
        // Ant Table renders an expand icon if there are children, even if
        // children is empty. We do not want that behavior, so we are
        // effectively remove empty changeReports, by returning rest.
        return rest;
      });
      setActionsDisabled(rowActionsDisabled);
      return exports;
    }
    return [];
  }, [data.expenseExports, isLoading]);

  useEffect(() => {
    const rowActionsDisabled = {};
    expenseExports.forEach((expenseExport) => {
      const found = jobs.find((job) => job.status === "pending" && job.ID === expenseExport.ID);
      rowActionsDisabled[expenseExport.ID] = !!found;
    });
    setActionsDisabled(rowActionsDisabled);
  }, [expenseExports, jobs]);

  const columns = [
    {
      title: "Date created",
      dataIndex: "timeStamp",
      key: "timeStamp",
      className: "wrap-text",
      render: (date) => renderDate(date, { fontSize: "0.875rem" }),
    },
    {
      title: "Report",
      dataIndex: "name",
      key: "name",
      className: "wrap-text",
      render: (_, report) => renderReport(report),
    },
    {
      title: "Format",
      dataIndex: "format",
      key: "format",
      className: "wrap-text",
      render: (_, report) => renderFormat(report),
    },
    {
      title: "Date range option",
      dataIndex: "filterByDate",
      key: "filterByDate",
      className: "wrap-text",
      render: (_, report) => renderDateRange(report),
    },
    {
      title: "",
      dataIndex: "ID",
      key: "ID",
      render: (_, report) => {
        if (report.isChangeReport) {
          return renderChangeCount(report);
        }
        return renderActions(report);
      },
    },
  ];

  const handleCheckForChanges = async (report) => {
    setCurrentReport(report);
    await upsertAsyncJob({
      jobType: ASYNC_JOB.ExpenseExportChanges,
      variables: { expenseExportId: report.ID },
    });
    setCurrentReport(null);
  };

  const handleDownloadExpenseExport = (report) => {
    setCurrentReport(report);
    client
      .query({
        query: GET_EXPENSE_EXPORT,
        variables: { id: report.ID },
        fetchPolicy: "network-only",
      })
      .then(({ data: exportData }) => {
        const {
          expenseExport: { name, uri, startDate, endDate, format },
        } = exportData;
        if (uri) {
          const st = moment.tz(startDate, comdataTZ).format(dateFormat);
          const end = moment.tz(endDate, comdataTZ).format(dateFormat);
          const correctFormat = format === "xls" ? "xlsx" : format;
          downloadFile(uri, `${name}-Export-${st}-${end}.${correctFormat}`, correctFormat);
        }
        setCurrentReport(null);
      });
  };

  const handleDownloadChangeReport = (report, changeReportID) => {
    setCurrentReport(report);
    client
      .query({
        query: GET_EXPENSE_EXPORT,
        variables: { id: report.exportID },
        fetchPolicy: "network-only",
      })
      .then(({ data: exportData }) => {
        const {
          expenseExport: { name, timeStamp, format, changeReports },
        } = exportData;
        const changeReport = changeReports.find((item) => item.ID === changeReportID);
        if (changeReport?.uri) {
          const correctFormat = format === "xls" ? "xlsx" : format;
          downloadFile(
            changeReport.uri,
            `${name}-Changes-${moment(timeStamp).format(dateFormat)}.${correctFormat}`,
            correctFormat,
          );
        }
        setCurrentReport(null);
      });
  };

  const handleDeleteExpenseExportConfirmation = (report) => {
    setCurrentReport(report);
    setCurrentReportLoading(false);
    setDeletingReport(report);
  };

  const handleDeleteExpenseExport = async (report) => {
    const { ID, name } = report;
    setCurrentReportLoading(true);
    await deleteExpenseExport({
      variables: { id: ID },
      refetchQueries: [{ query: GET_EXPENSE_EXPORTS, variables }],
    });
    Notifier.notification({
      type: "success",
      message: "Report deleted",
      description: `"${name}" has been deleted.`,
    });
    setDeletingReport(false);
    setCurrentReport(null);
    setPageNumber(1);
  };

  const handlePaginationClick = (page) => {
    if (page > pageNumber) {
      // Fetch next page
      refetch({ limit, offset: data.expenseExports.pagination.offset });
      setPageNumber(pageNumber + 1);
    } else {
      // Fetch previous page
      refetch({
        limit,
        offset: page === 1 ? null : data.expenseExports.pagination.previousOffset,
      });
      setPageNumber(pageNumber - 1);
    }
  };

  // Render date column
  const renderDate = (date, styling) => (
    <Date date={date} timezone={comdataTZ} mode="horizontal" styling={styling} showYear />
  );

  // Render report column
  const renderReport = (report) => {
    const { ID, endDate, isChangeReport, name, startDate } = report;
    const fontSize = "0.75rem";
    return isChangeReport ? (
      <DownloadLink
        id="reports-page-download-export-btn"
        key={`reports-page-download-export-btn-${ID}`}
        type="link"
        onClick={() => handleDownloadChangeReport(report, ID)}
        disabled={actionsDisabled[ID] || (currentReport && currentReport.ID === ID)}
      >
        {name}
      </DownloadLink>
    ) : (
      <OverlineLabel
        label={
          <Ellipsis lines={1}>
            <DownloadLink
              type="link"
              onClick={() => handleDownloadExpenseExport(report)}
              disabled={actionsDisabled[ID] || (currentReport && currentReport.ID === ID)}
            >
              {name}
            </DownloadLink>
          </Ellipsis>
        }
        text={
          <DateRange>
            {renderDate(startDate, { cursor: "default", fontSize })}
            <span> – </span>
            {renderDate(endDate, { cursor: "default", fontSize })}
          </DateRange>
        }
        styleText={{ fontWeight: 400, fontSize }}
      />
    );
  };

  // Render actions column
  const renderActions = (report) => {
    const { ID, isOOP, expenseStatuses } = report;
    const isCustomReport = isOOP !== null || expenseStatuses?.length < 5;
    const isExpensesExportsInsights = report.jobType === ASYNC_JOB.ExpensesExportsInsights;
    return (
      <Actions>
        {isCustomReport || isExpensesExportsInsights ? (
          <CustomReportMessage>
            Change reports are unavailable for custom exports.
          </CustomReportMessage>
        ) : (
          <CheckForChangesButton
            id="reports-page-check-for-changes-btn"
            key={`reports-page-check-for-changes-btn-${ID}`}
            htmlType="submit"
            onClick={() => handleCheckForChanges(report)}
            disabled={actionsDisabled[ID] || (currentReport && currentReport.ID === ID)}
          >
            Check for changes
          </CheckForChangesButton>
        )}
        <Button
          id="reports-page-delete-job-btn"
          key={`reports-page-delete-job-btn-${ID}`}
          type="link"
          size="large"
          icon="delete"
          onClick={() => handleDeleteExpenseExportConfirmation(report)}
          disabled={actionsDisabled[ID] || (currentReport && currentReport.ID === ID)}
        >
          Delete
        </Button>
      </Actions>
    );
  };

  const renderChangeCount = (report) => {
    const countLabel = report.changeCount > 1 ? "Changes" : "Change";
    return report.changeCount > 0 ? (
      <ChangeCountLabel>{`${report.changeCount} ${countLabel}`}</ChangeCountLabel>
    ) : null;
  };

  const renderFormat = (report) => {
    const { ID, format } = report;
    const fileFormat = {
      csv: "CSV",
      xls: "EXCEL",
      pdf: "PDF",
    };
    return <ReportsCellText key={`export-format-${ID}`}>{fileFormat[format]}</ReportsCellText>;
  };

  const renderDateRange = (report) => {
    const { ID, filterByDate } = report;
    const dateRangeOptions = {
      postedDateTime: "Settlement",
      dateTime: "Transaction",
      approvedDateTime: "Approval",
      lockedDateTime: "Archive",
    };
    return (
      <ReportsCellText key={`date-range-option-${ID}`}>
        {dateRangeOptions[filterByDate]}
      </ReportsCellText>
    );
  };

  if (error) return <ComponentError size="large" />;

  const renderDeleteExpenseExportConfirmationModal = (report) =>
    deletingReport && report ? (
      <Modal
        visible
        title="Are you sure you want to delete this report?"
        okText="Delete report"
        onOk={() => handleDeleteExpenseExport(report)}
        okButtonProps={{
          id: "delete-expense-export-confirm-button",
          type: "danger",
          loading: currentReportLoading,
        }}
        onCancel={() => handleDeleteExpenseExportConfirmation(null)}
        cancelButtonProps={{
          id: "delete-expense-export-cancel-button",
          type: "cancel",
        }}
      >
        The report &quot;{report.name}&quot; and all of its change reports will permanently deleted.
      </Modal>
    ) : null;

  return (
    <>
      <PageTitle
        goBack={() => {
          history.push(EXPENSE_HUB);
        }}
        goBackTitle="Expense Hub"
      >
        Reports
      </PageTitle>
      {error ? (
        <ComponentError size="large" />
      ) : (
        <ReportsTable
          rowKey="ID"
          childrenColumnName="changeReports"
          columns={columns}
          dataSource={expenseExports}
          loading={isLoading}
          pagination={{
            current: pageNumber,
            defaultPageSize: limit,
            position: "both",
            showTotal: (total, [from, to]) => `${from}–${to} of ${total}`,
            total: expenseExports.length,
          }}
          onPaginationClick={handlePaginationClick}
        />
      )}
      {renderDeleteExpenseExportConfirmationModal(currentReport)}
    </>
  );
};

ReportsPage.propTypes = {
  history: PropTypes.shape({
    push: PropTypes.func.isRequired,
  }),
};

export default withAuthUser(ReportsPage);
