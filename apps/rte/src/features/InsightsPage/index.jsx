import React, { useCallback, useEffect, useMemo, useState } from "react";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import { useMediaQuery } from "react-responsive";
import { Link, Route, Switch } from "react-router-dom";
import styled from "styled-components";

import { useFlag } from "@core/feature-flags/clients";
import { Avatar, Breadcrumb, Button, Ellipsis, Heading, Icon } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { generateRandomString } from "@core/ui-legacy/utils";

import { constructFilterQuery } from "../../common/core-refactor/utils";
import useCustomFields from "../../common/useCustomFields";
import usePersistentCache from "../../common/usePersistentCache";
import usePersistentStorage, { KEY_INSIGHTS_BREADCRUMB } from "../../common/usePersistentStorage";
import {
  buildBreadcrumb,
  buildQueryFilter,
  decodePageID,
  encodePageID,
  PivotNames,
  PivotTypes,
} from "../../components/Dashboards/DashboardUtil";
import DefaultDashboard from "../../components/Dashboards/DefaultDashboard";
import DrillDown from "../../components/Dashboards/DrillDown";
import DateRangeBar, { MonthToDate } from "../../components/DateRangeBar";
import PageTitle from "../../components/PageTitle";
import { ASYNC_JOB } from "../../utils/asyncJobs";
import {
  constructRoute,
  INSIGHTS,
  INSIGHTS_DRILL_DOWN,
  INSIGHTS_EXPENSE,
  INSIGHTS_EXPENSE_DRILL_DOWN,
} from "../../utils/routes";
import ExpenseExportModal from "../ExpenseHubPage/ExpenseExportModal";

const BreadcrumbStyled = styled(Breadcrumb)`
  color: ${Colors.monumental} !important;
  margin-bottom: 0.9375rem;
`;

const PageTitleStyled = styled(PageTitle)`
  & > div > span > ul {
    align-items: center !important;
  }
`;

const HeadingStyled = styled(Heading)`
  margin-left: 0.5rem;
`;

const ExportButton = styled(({ margin, ...props }) => <Button {...props} />)`
  margin-left: ${({ margin }) => (margin ? "0.5rem" : "0")};
`;

const IconWithTextWrapper = styled.div`
  position: relative;
  display: inline-block;
  width: 52px;
  height: 52px;
`;

const IconText = styled.span`
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  font-family: GothamSSm-Bold, "Gotham SSm", sans-serif;
  font-size: 10px;
  font-weight: bold;
  letter-spacing: -0.18px;
  color: #001c3d;
  pointer-events: none;
  user-select: none;
`;

const createFilterForInsightsExport = (dateRange, breadcrumb) => {
  const filter = buildQueryFilter({ dateRange, breadcrumb });
  delete filter.postedDateTime;
  const filterStringify = JSON.stringify(constructFilterQuery(filter));
  return filterStringify?.slice(1, -1) || "";
};

const InsightsPage = ({ match }) => {
  const hasTravelInsights = useFlag("release-travel-insights");
  const insightsRoute = hasTravelInsights ? INSIGHTS_EXPENSE : INSIGHTS;
  const insightsDrilldownRoute = hasTravelInsights
    ? INSIGHTS_EXPENSE_DRILL_DOWN
    : INSIGHTS_DRILL_DOWN;
  const { customFields, loading } = useCustomFields("insights", true);
  const [showExportModal, setShowExportModal] = useState(false);
  const [defaultReportName, setDefaultReportName] = useState("");
  const toggleExportModal = () => setShowExportModal(!showExportModal);
  // Media query
  const isDesktopOrLaptop = useMediaQuery({
    query: "(min-width: 1224px)",
  });

  const [defaultRange, setDefaultRange] = usePersistentCache("InsightsPageRange", MonthToDate);

  // Date range
  const dateRange = useMemo(
    () => ({
      ...defaultRange,
      start: moment(defaultRange.start),
      end: moment(defaultRange.end),
    }),
    [defaultRange],
  );

  // Map containing pivotType -> breadcrumb data
  const [breadcrumbData] = usePersistentStorage(KEY_INSIGHTS_BREADCRUMB, {});

  // Breadcrumb
  const [breadcrumb, setBreadcrumb] = useState(() => {
    const pathArray = match.params.id ? decodePageID(match.params.id) : [];
    return pathArray.length ? buildBreadcrumb(pathArray, breadcrumbData) : [];
  });

  const handleDateChange = (range) => {
    setDefaultRange(range);
  };

  const handleBreadcrumbChange = useCallback((crumbs) => {
    setBreadcrumb(crumbs);
  }, []);
  const pivot = breadcrumb.at(-1) || {};
  const src = pivot.type ? PivotTypes[pivot.type].icon : "";

  useEffect(() => {
    setDefaultReportName(
      src || pivot.type === PivotNames.employee
        ? `Insights${breadcrumb.reduce(
            (accumBreadcrumb, item) => `${accumBreadcrumb} / ${item.label}`,
            "",
          )} `
        : "Insights",
    );
  }, [src, pivot.type, breadcrumb]);
  const RenderPageHeading = () => (
    <>
      {breadcrumb && breadcrumb.length ? (
        <BreadcrumbStyled aria-label="Breadcrumb Navigation">
          <Breadcrumb.Item>
            <Link
              to={insightsRoute}
              onClick={() => handleBreadcrumbChange([])}
              aria-label="Return to Insights home"
            >
              <Icon type="left" aria-hidden="true" /> Insights
            </Link>
          </Breadcrumb.Item>
          {breadcrumb.map((item, index) => (
            <Breadcrumb.Item key={generateRandomString("breadcrumb")}>
              <Link
                to={constructRoute(insightsDrilldownRoute, {
                  id: encodePageID(breadcrumb.slice(0, index + 1)),
                })}
                onClick={() => handleBreadcrumbChange(breadcrumb.slice(0, index + 1))}
                aria-label={`Navigate to ${item.label}`}
                aria-current={index === breadcrumb.length - 1 ? "page" : undefined}
              >
                <Ellipsis length={breadcrumb.length > 2 ? 20 : 100}>{item.label}</Ellipsis>
              </Link>
            </Breadcrumb.Item>
          ))}
        </BreadcrumbStyled>
      ) : null}
      <PageTitleStyled
        flex={isDesktopOrLaptop}
        leftStyle={{ whiteSpace: "pre-line" }}
        rightStyle={{ whiteSpace: isDesktopOrLaptop ? "nowrap" : "wrap" }}
        aria-label={`Insights page${pivot.label ? `: ${pivot.label}` : ""}`}
        actions={[
          <DateRangeBar
            onChange={handleDateChange}
            defaultRange={dateRange}
            aria-label={`Date range selector. Current range: ${dateRange.start.format("MMM D, YYYY")} to ${dateRange.end.format("MMM D, YYYY")}`}
            key="date-range-bar"
          />,
          <ExportButton
            id="export-expenses-btn"
            key="export-expenses-btn"
            icon="download"
            size="default"
            type="quaternary"
            onClick={toggleExportModal}
            disabled={false}
            margin={isDesktopOrLaptop}
            aria-label={`Export insights data${breadcrumb.length ? ` for ${pivot.label}` : ""}`}
          >
            Export
          </ExportButton>,
        ]}
      >
        {src || pivot.type === PivotNames.employee ? (
          <Avatar
            name={pivot.label}
            label={<HeadingStyled as="h3">{pivot.label}</HeadingStyled>}
            userID={pivot.id}
            userColor={pivot.avatarURI}
            ellipsis={{ lines: 1 }}
            size={52}
            styleAvatar={{
              display: "inline-block !important",
              border: src ? "none" : `1px solid ${Colors.white}`,
            }}
            src={
              src ? (
                <IconWithTextWrapper role="img" aria-label={`${pivot.label} category icon`}>
                  {React.createElement(src, {
                    style: { width: "100%", height: "100%" },
                    "aria-hidden": "true",
                  })}
                  <IconText aria-label="Dollar sign">$</IconText>
                </IconWithTextWrapper>
              ) : undefined
            }
            aria-label={`Avatar for ${pivot.label}`}
          />
        ) : (
          "Insights"
        )}
      </PageTitleStyled>
    </>
  );

  return (
    <main role="main" aria-label="Insights Dashboard">
      <RenderPageHeading />
      <Switch>
        <Route
          exact
          path={insightsRoute}
          render={(props) => (
            <DefaultDashboard
              {...props}
              dateRange={dateRange}
              queryFilter={buildQueryFilter({ dateRange, breadcrumb })}
              breadcrumb={breadcrumb}
              onBreadcrumbChange={handleBreadcrumbChange}
              customFields={customFields}
              loading={loading}
            />
          )}
        />
        <Route
          exact
          path={insightsDrilldownRoute}
          render={(props) => (
            <DrillDown
              {...props}
              dateRange={dateRange}
              breadcrumb={breadcrumb}
              onBreadcrumbChange={handleBreadcrumbChange}
              loading={loading}
              isVirtualized={false}
            />
          )}
        />
      </Switch>
      {showExportModal && (
        <ExpenseExportModal
          {...{
            onClose: toggleExportModal,
            defaultDateRange: defaultRange,
            defaultReportName,
            jobType: ASYNC_JOB.ExpensesExportsInsights,
            filter: createFilterForInsightsExport(dateRange, breadcrumb),
          }}
          aria-label="Export insights data dialog"
        />
      )}
    </main>
  );
};

InsightsPage.propTypes = {
  match: PropTypes.object,
};

export default InsightsPage;
