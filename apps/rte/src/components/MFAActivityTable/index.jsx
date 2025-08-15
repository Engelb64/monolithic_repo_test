import PropTypes from "prop-types";
import MediaQuery from "react-responsive";
import styled from "styled-components";

import { Avatar, Date, Ellipsis, KPI, Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import { AUTH_DATE_LABEL } from "../../utils/constants";
import TransactionDetails from "../TransactionDetails";

const { TABLET_LANDSCAPE } = MQBreakPoints;

const getTxStyle = (txStatus) => (txStatus === "Pending" ? Colors.monumental : "inherit");

const getTxAmountColor = (val, status) => {
  if (val > 0) return Colors.success_green;
  return getTxStyle(status);
};

const CellStyled = styled.span`
  color: ${({ txStatus }) => getTxStyle(txStatus)} !important;
`;

const MFAActivityTable = ({
  data,
  title,
  footer,
  currencyCode,
  showTxStatusLabel,
  showUsers,
  canLoadMore,
  onLoadMore,
  loading,
  fetchingMore,
  showDetails,
}) => {
  const wrapCell = (rec, content) => <CellStyled txStatus={rec.info.status}>{content}</CellStyled>;

  const columns = (isMobile) => {
    const cols = [
      {
        title: AUTH_DATE_LABEL,
        dataIndex: "transactionDate",
        key: "transactionDate",
        width: 60,
        render: (val, rec) => {
          const content = <Date date={val} mode={isMobile ? "horizontal" : "vertical"} />;
          return wrapCell(rec, content);
        },
      },
      {
        title: "Description",
        dataIndex: "merchantName",
        key: "merchantName",
        className: "wrap-text",
        render: (val, rec) => {
          const content = <Ellipsis lines={1}>{val}</Ellipsis>;
          return wrapCell(rec, content);
        },
      },
      {
        title: "User",
        dataIndex: "info.user.fullName",
        key: "user",
        className: "wrap-text",
        hideOnSmall: true,
        hide: !showUsers,
        render: (val, rec) => {
          const color = getTxStyle(rec.info.status);
          const content = val ? (
            <Avatar
              name={val}
              label={val}
              userID={rec.userID}
              userColor={rec.info.user?.avatarBackgroundColor}
              ellipsis={{ lines: 1 }}
              styleName={{ fontWeight: 400 }}
              styleAvatar={{ borderColor: color, color }}
            />
          ) : null;
          return wrapCell(rec, content);
        },
      },
      {
        title: "Type",
        dataIndex: "info.typeLabel",
        key: "typeLabel",
        hideOnSmall: true,
        render: (val, rec) => wrapCell(rec, val),
      },
      {
        title: "Amount",
        dataIndex: "amount",
        key: "amount",
        align: "right",
        render: (val, rec) => {
          const content = (
            <KPI>
              <KPI.Value
                value={val}
                numberFormat={{ currencyCode }}
                styling={{
                  fontSize: "0.875rem",
                  fontWeight: 400,
                  color: getTxAmountColor(val, rec.info.status),
                }}
              />
              {showTxStatusLabel && (
                <KPI.Label label={rec.info.status} styling={{ color: Colors.monumental }} />
              )}
            </KPI>
          );
          return wrapCell(rec, content);
        },
      },
    ];
    return cols.filter(
      ({ hideOnSmall = false, hide = false }) => !(isMobile && hideOnSmall) && !hide,
    );
  };

  return (
    <MediaQuery {...TABLET_LANDSCAPE}>
      {(mqMatches) => (
        <Table
          dataSource={data}
          columns={columns(mqMatches)}
          rowKey="ID"
          title={title}
          onLoadMore={canLoadMore ? onLoadMore : null}
          loading={loading}
          fetchingMore={fetchingMore}
          footer={footer ? () => footer : null}
          expandRowByClick
          expandedRowRender={
            showDetails && ((transaction) => <TransactionDetails data={transaction} />)
          }
          emptyStateParams={{ description: "No transactions yet" }}
        />
      )}
    </MediaQuery>
  );
};

MFAActivityTable.propTypes = {
  data: PropTypes.array,
  title: PropTypes.any,
  footer: PropTypes.any,
  currencyCode: PropTypes.string,
  showTxStatusLabel: PropTypes.bool,
  showUsers: PropTypes.bool,
  canLoadMore: PropTypes.bool,
  loading: PropTypes.bool,
  fetchingMore: PropTypes.bool,
  onLoadMore: PropTypes.func,
  showDetails: PropTypes.bool,
};

MFAActivityTable.defaultProps = {
  showTxStatusLabel: false,
  showUsers: false,
  canLoadMore: false,
};

export default MFAActivityTable;
