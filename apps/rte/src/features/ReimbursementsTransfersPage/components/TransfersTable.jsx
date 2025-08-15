import PropTypes from "prop-types";
import MediaQuery from "react-responsive";
import styled from "styled-components";
import media from "styled-media-query";

import { Avatar, Date, Ellipsis, Table, Tag } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { convertToDollars, formatNumber } from "@core/ui-legacy/utils";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import { MQBreakPoints } from "../../../common/core-refactor/MQBreakPoints";

const { MOBILE } = MQBreakPoints;

const TableStyled = styled(Table)`
  .ant-empty-image {
    display: none;
  }

  .ant-empty-description {
    > span {
      margin-top: 0;
    }
  }

  td {
    ${media.lessThan("medium")`
      font-size: 0.75rem;
    `};
  }
`;

const TableInfoWrapperStyled = styled.span`
  display: flex;
  flex-direction: column;
  margin-top: 1.7rem;
`;

const TableInfoMessageStyled = styled.span`
  font-size: 1rem;
  line-height: 1.5rem;
  margin-top: 0.5rem;
`;

const BoldTitle = sansProps(styled, {
  textcolor: true,
})("div")`
  color: ${({ textcolor }) => textcolor}!important;
  font-weight: 350,
  font-size: '16px'
`;

const TagStyled = sansProps(styled, {
  textcolor: true,
})(Tag)`
  font-size: 0.625rem !important;
  font-weight: 600 !important;
  line-height: 14px !important;
  padding: 0.125rem 0.5rem !important;
  border: none;
  border-radius: 0.75rem !important;
  color: ${({ textcolor }) => textcolor || Colors.midnight}!important;
  background-color: #f0f0f0;
  letter-spacing: 0 !important;
  margin-right: 0.25rem !important;
  margin-bottom: 0 !important;
  text-transform: uppercase;
`;

const GREEN_TAG = (text) => <TagStyled textcolor="#008C73">{text}</TagStyled>;

const RED_TAG = (text) => <TagStyled textcolor="#AF2712">{text}</TagStyled>;

const GREY_TAG = (text) => <TagStyled textcolor="#6C7580">{text}</TagStyled>;

const PAGE_SIZE_OPTIONS = ["5", "10", "25", "50"];

const TransfersTable = ({ dataSource, loading, currentPage, currentPageSize, onPageChanged }) => {
  const columns = (isMobile) => {
    const cols = [
      {
        title: "Date",
        dataIndex: "updatedDateTime",
        className: isMobile ? "wrap-text" : "",
        render: (val) => (
          <Date
            date={val}
            mode="horizontal"
            styling={{ fontSize: "16px", fontWeight: 350 }}
            showYear
          />
        ),
      },
      {
        title: "Transfer",
        dataIndex: "spender",
        className: isMobile ? "wrap-text" : "",
        render: (val) => (
          <Avatar
            header={`To: ${val?.firstName} ${val?.lastName}`}
            name={`${val?.firstName} ${val?.lastName}`}
            value={`${val?.firstName} ${val?.lastName}`}
            ellipsis={{ lines: 1 }}
            styleName={{
              fontSize: "16px",
              fontWeight: 350,
              color: Colors.midnight,
            }}
            styleAvatar={{
              background: `${val?.avatar.color}`,
            }}
          />
        ),
      },
      {
        title: "Status",
        dataIndex: "status",
        className: isMobile ? "wrap-text" : "",
        render: (val) => {
          switch (val) {
            case "Paid - Direct":
            case "Paid - Indirect":
              return GREEN_TAG(val);
            case "Payment Error":
            case "Payment Cancelled":
              return RED_TAG(val);
            case "Payment Requested":
            case "Pending Payment":
              return GREY_TAG(val);
            default:
              return "";
            // TODO add bubble for 'Payment Requested'
          }
        },
      },
      {
        title: "Amount",
        dataIndex: "totalAmount",
        className: isMobile ? "wrap-text" : "",
        render: (val) => {
          const formattedAmount = formatNumber({
            value: val,
            transform: (value) => convertToDollars(value),
          });
          return (
            <Ellipsis lines={1}>
              <BoldTitle textcolor={val < 0 ? Colors.success_green : Colors.midnight}>{`${
                val > 0 ? "-" : ""
              }$${formattedAmount}`}</BoldTitle>
            </Ellipsis>
          );
        },
      },
    ];

    return cols.filter(({ hideOnSmall = false }) => !(isMobile && hideOnSmall));
  };

  const renderEmptyState = () => (
    <TableInfoWrapperStyled>
      <TableInfoMessageStyled>You have no transfers.</TableInfoMessageStyled>
    </TableInfoWrapperStyled>
  );

  function handlePaginationClick(newPage, newPageSize) {
    currentPage = newPage;
    if (newPageSize) {
      currentPageSize = newPageSize;
      currentPage = 1;
    }
    onPageChanged(currentPage, currentPageSize);
  }

  return (
    <MediaQuery {...MOBILE}>
      {(isMobile) => (
        <TableStyled
          id="transfers-table"
          dataSource={dataSource.items}
          columns={columns(isMobile)}
          showHeader
          emptyStateParams={{
            description: renderEmptyState(),
          }}
          loading={loading}
          pagination={{
            onShowSizeChange: handlePaginationClick,
            defaultPageSize: currentPageSize || 50,
            current: currentPage || 1,
            hideOnSinglePage: false,
            pageSizeOptions: PAGE_SIZE_OPTIONS,
            position: "both",
            showSizeChanger: true,
            showTotal: (total, range) => `${range[0]}-${range[1]} of ${total}`,
            total: dataSource?.pagination?.totalItems,
          }}
          onPaginationClick={handlePaginationClick}
        />
      )}
    </MediaQuery>
  );
};

TransfersTable.propTypes = {
  dataSource: PropTypes.any,
  currentPage: PropTypes.number,
  currentPageSize: PropTypes.number,
  loading: PropTypes.bool,
  onPageChanged: PropTypes.func,
};

export default TransfersTable;
