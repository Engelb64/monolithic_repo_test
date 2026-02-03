import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Axis, Chart, Tooltip as ChartTooltip, Geom } from "bizcharts";
import PropTypes from "prop-types";
import styled from "styled-components";
import media from "styled-media-query";

import { Checkbox, Col, Ellipsis, Empty, FormattedNumber, Pagination, Row } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { convertToPennies, formatNumber } from "@core/ui-legacy/utils";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import withAuthUser from "../../../common/core-refactor/withUserAuth";
import { paginate } from "../../../utils";
import DashboardTable from "../DashboardTable";
import DrillDownLink from "../DrillDownLink";

const FormattedNumberStyled = styled(FormattedNumber)``;

const DashboardTableStyled = styled(DashboardTable)`
  .ant-table {
    color: ${Colors.monumental};
  }

  .ant-table-tbody > tr > td {
    border: none !important;
  }

  ${media.between("medium", "large")`
    ${FormattedNumberStyled} { /* Doesn't affect screens larger than 1170px */
      padding-right: 0.7rem;
    }
  `};
`;

const EllipsisStyled = styled(Ellipsis)`
  color: ${Colors.midnight} !important;
`;

const ColLeftStyled = styled(Col)`
  ${media.greaterThan("medium")`
    border-right: 1px solid ${Colors.lunar_gray} !important;
    padding-bottom: 15px !important;
  `};
`;

const ColRightStyled = styled(Col)`
  ${media.greaterThan("medium")`
    padding-left: 0 !important;
  `};
`;

const CheckboxStyled = sansProps(styled, { color: true })(Checkbox)`
  .ant-checkbox-checked, .ant-checkbox-inner,
  .ant-checkbox-inner {
    border-radius: 1px;
    background-color: ${({ color }) => color} !important;
    border-color: ${Colors.cool_gray} !important;
  }
`;

const Total = styled.div`
  text-align: right;
`;

const PaginationStyled = styled(Pagination)`
  float: right;

  ${media.lessThan("medium")`
    padding: 1rem 0.2rem !important;
  `};
`;

const BarChart = ({
  authUser,
  data: initialData,
  columns,
  disabledItems,
  loading,
  pivotType,
  onDrillDownClick,
}) => {
  const initialPageSize = 12;

  const chartEl = useRef(null);

  // Data for the table
  const [data, setData] = useState(initialData);

  // Data for the chart
  const [chartData, setChartData] = useState(initialData);

  // Data for the current chart page
  const [page, setPage] = useState(null);

  // Chart page size setting
  const [pageSize, setPageSize] = useState(initialPageSize);

  // Current chart page number
  const [pageNumber, setPageNumber] = useState(null);

  // Sum of all checked amount in the table
  const [total, setTotal] = useState(0);

  // State of check-all checkbox
  const [indeterminate, setIndeterminate] = useState(false);

  // Sort order of the table for multiple columns
  const [sortState, setSortState] = useState({ field: "y", order: "descend" });

  const handleTableDataChange = useCallback(
    (newData) => {
      // Returns an array of data in the table with a checkbox
      const checkedData = newData.filter((cur) => cur.checked);

      // Returns the sum amount of data in the table with a checkbox
      const checkedTotal = newData.reduce((prev, cur) => (cur.checked ? prev + cur.y : prev), 0);

      // Set the check-all checkbox state
      setIndeterminate(!!checkedData.length && checkedData.length < data.length);

      setData(newData);
      setChartData(checkedData);
      setPage(paginate(checkedData, 1, pageSize));
      setPageNumber(1);
      setTotal(checkedTotal);
    },
    [data.length, pageSize],
  );

  useEffect(() => {
    handleTableDataChange(initialData);
  }, [handleTableDataChange, initialData]);

  if (!loading && !initialData?.length) {
    return <Empty />;
  }

  // When user changes the page number
  const handleOnPageChange = (newPage) => {
    setPageNumber(newPage);
    setPage(paginate(chartData, newPage, pageSize));
  };

  // When user changes the page size
  const handleOnShowSizeChange = (current, size) => {
    setPageSize(size);
    setPage(paginate(chartData, 1, size));
  };

  // Check-All on the table
  const handleOnCheckboxAllChange = (e) => {
    data.forEach((item) => {
      item.checked = e.target.checked;
    });
    setIndeterminate(false);
    handleTableDataChange(data);
  };

  // Checkbox on the table
  const handleOnCheckboxChange = (e) => {
    data.find((item) => item.key === e.target.id).checked = e.target.checked;
    handleTableDataChange(data);
  };
  const renderXAxis = () => (
    <Axis
      name="x"
      label={{
        // Custom label rendering. Ugly, but necessary to support ellipsis.
        htmlTemplate: (text) => {
          const labelsWidth = page ? 90 * page.length : 0;
          const chartWidth = chartEl.current ? chartEl.current.parentNode.clientWidth : 0;
          if (labelsWidth > chartWidth) {
            return `<div style='width: 75px; padding-top: 12px; text-align: right; font-size: 0.75rem; color: #5C6B7A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transform: rotate(-30deg) translateX(-40%);'>${text}</div>`;
          }
          return `<div style='width: 75px; padding-top: 12px; text-align: center; font-size: 0.75rem; color: #5C6B7A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transform: rotate(0deg) translateX(0%);'>${text}</div>`;
        },
      }}
    />
  );

  const renderYAxis = () => (
    <Axis
      name="y"
      label={{
        textStyle: {
          fill: "#5C6B7A",
        },
        formatter: (val) =>
          formatNumber({
            value: val,
            style: "currency",
            currencyCode: authUser.organization.currencyCode,
            shortFormat: true,
          }),
      }}
    />
  );

  const renderTooltip = () => (
    <ChartTooltip
      g2-tooltip={{
        minWidth: "200px",
        // Ensure tooltip is accessible to screen readers
        container: "body",
        // Use HTML content for better accessibility
        htmlContent: (title, items) => {
          const tooltipContent = items
            .map((item) => {
              const value = formatNumber({
                value: item.value,
                style: "currency",
                currencyCode: authUser.organization.currencyCode,
              });
              return `<div style="padding: 4px 0; font-size: clamp(12px, 1rem, 16px); line-height: 1.4;">
              <span style="color: ${item.color}; font-weight: bold;">●</span>
              <span style="margin-left: 8px;">${item.name}: ${value}</span>
            </div>`;
            })
            .join("");

          const announcementText = `${title} - ${items
            .map((item) => {
              const value = formatNumber({
                value: item.value,
                style: "currency",
                currencyCode: authUser.organization.currencyCode,
              });
              return `${item.name}: ${value}`;
            })
            .join(", ")}`;

          // Update live region for screen readers
          setTimeout(() => {
            const liveRegion = document.querySelector("#bar-chart-announcements");
            if (liveRegion) {
              liveRegion.textContent = announcementText;
            }
          }, 0);

          return `<div style="
            background: white;
            border: 1px solid #d9d9d9;
            border-radius: 6px;
            padding: 12px 16px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.15);
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            font-size: clamp(12px, 1rem, 16px);
          ">
            <div style="font-weight: bold; margin-bottom: 8px; color: #262626;">${title}</div>
            ${tooltipContent}
          </div>`;
        },
      }}
      crosshairs={false}
    />
  );

  const renderPagination = () => (
    <PaginationStyled
      size="small"
      current={pageNumber}
      total={chartData.length}
      pageSize={pageSize}
      showSizeChanger
      hideOnSinglePage={chartData.length <= initialPageSize}
      pageSizeOptions={["12", "24"]}
      onChange={handleOnPageChange}
      onShowSizeChange={handleOnShowSizeChange}
    />
  );

  const renderChart = () => (
    <div ref={chartEl}>
      <div id="bar-chart-long-description" className="sr-only">
        This bar chart displays spending data grouped by categories. Each bar represents a category
        with its corresponding spending amount. The chart shows the distribution of expenses and
        allows filtering through the associated table. The vertical axis shows spending amounts in
        currency, and the horizontal axis shows the category names.
      </div>
      <div
        role="img"
        aria-label="Bar chart showing spending data by category"
        aria-describedby="bar-chart-long-description"
        aria-roledescription="bar chart"
      >
        <Chart height={386} data={page} forceFit>
          {renderXAxis()}
          {renderYAxis()}
          {renderTooltip()}
          <Geom
            type="interval"
            position="x*y"
            color={["color", (color) => color]}
            tooltip={[
              "x*y*tx",
              (x, y, tx) => ({
                title: x,
                name: `${tx} Expenses`,
                value: `${formatNumber({
                  value: y,
                  style: "currency",
                  currencyCode: authUser.organization.currencyCode,
                })} in Spend`,
              }),
            ]}
          />
        </Chart>
      </div>
      {renderPagination()}
      {/* Accessible live region for screen readers */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
        id="bar-chart-announcements"
      />
    </div>
  );

  const renderTable = () => (
    <DashboardTableStyled
      data-testid="dashboard-table"
      dataSource={data}
      sortDirections={["descend", "ascend", "descend"]}
      columns={[
        {
          title: () => (
            <CheckboxStyled
              defaultChecked
              indeterminate={indeterminate}
              onChange={(e) => {
                handleOnCheckboxAllChange(e);
              }}
              aria-label="Select all items"
            />
          ),
          dataIndex: "check",
          align: "center",
          width: 40,
          render: (val, rec) => (
            <CheckboxStyled
              id={rec.key}
              color={rec.color}
              checked={rec.checked}
              onChange={(e) => {
                handleOnCheckboxChange(e);
              }}
              aria-label={`Select ${rec.x}`}
            />
          ),
        },
        {
          title: columns[0],
          dataIndex: "x",
          align: "left",
          className: "wrap-text",
          sorter: (itemA, itemB) => itemA.x.localeCompare(itemB.x),
          sortOrder: sortState.field === "x" ? sortState.order : null,
          render: (text, val) => {
            const ellipsis = (
              <EllipsisStyled data-testid="bar-chart-table-label-col" lines={1}>
                {text}
              </EllipsisStyled>
            );
            if (onDrillDownClick && !disabledItems?.includes(val.key)) {
              return (
                <DrillDownLink
                  onClick={() => {
                    onDrillDownClick(pivotType, val.key, val.x);
                  }}
                >
                  {ellipsis}
                </DrillDownLink>
              );
            }
            return ellipsis;
          },
        },
        {
          title: columns[1],
          dataIndex: "y",
          align: "right",
          defaultSortOrder: "descend",
          sorter: (itemA, itemB) => (itemA.y > itemB.y ? 1 : -1),
          sortOrder: sortState.field === "y" ? sortState.order : null,
          render: (val) => <FormattedNumberStyled value={convertToPennies(val)} />,
        },
      ]}
      footer={() => (
        <Total>
          Total: &nbsp;
          <FormattedNumber value={convertToPennies(total, 2)} />
        </Total>
      )}
      scroll={{ x: false, y: 344 }}
      onChange={(_pagination, _filters, sorter, extra) => {
        setSortState({
          field: sorter.field,
          order: sorter.order || null,
        });
        handleTableDataChange(extra.currentDataSource, pageSize);
      }}
    />
  );

  const isloading = loading && !initialData?.length;

  return isloading ? null : (
    <Row gutter={16}>
      <ColLeftStyled md={16}>{renderChart()}</ColLeftStyled>
      <ColRightStyled md={8}>{renderTable()}</ColRightStyled>
    </Row>
  );
};

BarChart.propTypes = {
  authUser: PropTypes.object,
  data: PropTypes.arrayOf(PropTypes.any),
  columns: PropTypes.arrayOf(PropTypes.string),
  disabledItems: PropTypes.arrayOf(PropTypes.string),
  loading: PropTypes.bool,
  pivotType: PropTypes.string,
  onDrillDownClick: PropTypes.func,
};

BarChart.defaultProps = {
  columns: ["Name", "Value"],
  loading: false,
};

export default withAuthUser(memo(BarChart));
