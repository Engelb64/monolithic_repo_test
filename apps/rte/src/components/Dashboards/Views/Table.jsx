import { memo, useEffect, useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Avatar, Ellipsis, Empty, FormattedNumber, OverlineLabel } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import DashboardTable from "../DashboardTable";
import DrillDownLink from "../DrillDownLink";

const DashboardTableStyled = styled(DashboardTable)`
  margin-top: -2.125rem;

  .ant-table-tbody {
    tr > td {
      border-color: ${Colors.lunar_gray};
    }
  }

  .ant-table-header {
    background: transparent !important;
  }

  .ant-table-thead > tr:first-child {
    > th {
      border: 0 !important;
    }
  }

  .ant-table-column-has-actions {
    vertical-align: top !important;
  }

  .ant-table-pagination {
    margin: 0 !important;
  }
`;

const Table = ({ data, columns, loading, avatar, showTotal, pivotType, onDrillDownClick }) => {
  const [total, setTotal] = useState(0);
  const [initialData, setData] = useState(data);
  const [sortOrder, setSortOrder] = useState("descend");

  const getTotalSpend = (spendData) => {
    const totalAmount = spendData.reduce((curr, amt) => curr + amt.amount, 0);
    setData(spendData);
    return setTotal(totalAmount);
  };

  useEffect(() => getTotalSpend(data), [data]);

  const getLabelContents = (id, label, amount) => {
    const transaction = amount === 1 ? "expense" : "expenses";
    return (
      <OverlineLabel
        invert
        label={`${amount} ${transaction}`}
        text={
          <DrillDownLink onClick={() => onDrillDownClick(pivotType, id, label)}>
            <Ellipsis tooltip lines={1}>
              {label}
            </Ellipsis>
          </DrillDownLink>
        }
        styleText={{
          fontWeight: "normal",
          fontSize: "0.875rem",
        }}
        styleLabel={{
          color: `${Colors.monumental}`,
          fontSize: "0.75rem",
        }}
      />
    );
  };

  const renderTable = () => (
    <DashboardTableStyled
      rowKey="uid"
      dataSource={initialData}
      sortDirections={["ascend", "descend"]}
      columns={[
        {
          dataIndex: "label",
          align: "left",
          className: "wrap-text",
          render: (val, rec) => {
            const content = getLabelContents(rec.key, val, rec.transactions);
            if (!avatar) return content;
            return (
              <Avatar
                name={val}
                label={content}
                userID={rec.key}
                userColor={rec.userColor}
                styleName={{
                  fontWeight: 400,
                }}
                src={rec.avatar}
              />
            );
          },
        },
        {
          title: columns[0],
          dataIndex: "amount",
          align: "right",
          defaultSortOrder: "descend",
          sorter: (first, second) => (first.amount > second.amount ? 1 : -1),
          render: (val, rec) => <FormattedNumber value={val} currencyCode={rec.currencyCode} />,
          sortOrder,
          onHeaderCell: () => ({
            tabIndex: 0,
            role: "button",
            "aria-label": (() => {
              if (sortOrder === "ascend") {
                return `Sorted by ${columns[0]} ascending. Press Enter or Space to sort descending.`;
              }
              if (sortOrder === "descend") {
                return `Sorted by ${columns[0]} descending. Press Enter or Space to sort ascending.`;
              }
              return `Sort by ${columns[0]}`;
            })(),
            "aria-sort": (() => {
              if (sortOrder === "ascend") return "ascending";
              if (sortOrder === "descend") return "descending";
              return "none";
            })(),
            onKeyDown: (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                event.currentTarget.click();
              }
            },
          }),
        },
      ]}
      footer={() =>
        // Total is shown by default. Using !showTotal interprets the prop as not present, not as a falsey value
        showTotal !== false && (
          <>
            Total:&nbsp;
            <FormattedNumber value={total} />
          </>
        )
      }
      scroll={{ x: false, y: 310 }}
      onChange={(pagination, filters, sorter, extra) => {
        setSortOrder(sorter.order || "ascend");
        getTotalSpend(extra.currentDataSource);
      }}
    />
  );

  if (!loading && (!data || !data.length)) return <Empty />;
  const isloading = loading && (!initialData || !initialData.length);
  return !isloading && <>{renderTable()}</>;
};

Table.propTypes = {
  avatar: PropTypes.bool,
  columns: PropTypes.arrayOf(PropTypes.string),
  data: PropTypes.arrayOf(PropTypes.any),
  loading: PropTypes.bool,
  onDrillDownClick: PropTypes.func,
  pivotType: PropTypes.string,
  showTotal: PropTypes.bool,
};

Table.defaultProps = {
  columns: ["Value"],
};

export default memo(Table);
