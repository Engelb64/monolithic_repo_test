import { useEffect } from "react";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";

import { RoleCode } from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";
import { Col, Row } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import usePersistentStorage, { KEY_INSIGHTS_BREADCRUMB } from "../../common/usePersistentStorage";
import { userHasFeatures } from "../../common/userHasFeatures";
import { GET_ORG_DWOLLA_CUSTOMER_INFO } from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { stringifyObjectArrayByProperty } from "../../utils";
import { INSIGHT_DRILL_DOWN_ID } from "../../utils/constants";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import featureFlags from "../../utils/featureFlags";
import {
  constructRoute,
  INSIGHTS_DRILL_DOWN,
  INSIGHTS_EXPENSE_DETAILS,
  INSIGHTS_EXPENSE_DRILL_DOWN,
} from "../../utils/routes";
import { DateRangeObject } from "../DateRangeBar";
import ExpenseTabs from "../ExpenseTabs";
import Section from "../Section";
import {
  buildBreadcrumb,
  buildQueryFilter,
  decodePageID,
  encodePageID,
  PivotTypes,
} from "./DashboardUtil";
import SpendByCostCenterTable from "./Tiles/SpendByCostCenterTable";
import SpendByEmployeeTable from "./Tiles/SpendByEmployeeTable";
import SpendByExpenseTypeTable from "./Tiles/SpendByExpenseTypeTable";
import SpendByMerchantTable from "./Tiles/SpendByMerchantTable";
import SpendSummary from "./Tiles/SpendSummary";

const DrillDown = ({
  dateRange,
  breadcrumb,
  onBreadcrumbChange,
  match,
  history,
  loading,
  authUser,
  isVirtualized,
}) => {
  const { toggles, organization } = authUser;
  // Map containing pivotType -> breadcrumb data
  const [breadcrumbData, setBreadcrumbData] = usePersistentStorage(KEY_INSIGHTS_BREADCRUMB, {});

  const orgID = organization?.ID;
  const isReimbursementsEnabled = userHasFeatures(toggles, [featureFlags.REIMBURSEMENTS]);

  sessionStorage.setItem(INSIGHT_DRILL_DOWN_ID, match?.params?.id);

  // TODO - consider placing orgDwollaCustomerData into something like authUser
  const { data: orgDwollaCustomerData } = useQuery(GET_ORG_DWOLLA_CUSTOMER_INFO, {
    skip: !orgID || !isReimbursementsEnabled,
    variables: {
      orgID,
    },
    onError: (err) => {
      API.logError(API.LogLevel.error, {
        message: "orgDwollaCustomerInfo GraphQL error",
        details: {
          error: err,
        },
      });
    },
    fetchPolicy: "no-cache",
  });

  useEffect(() => {
    // User clicked forward/back, rebuild breadcrumb, and notify parent
    const pathArray = match.params.id ? decodePageID(match.params.id) : [];
    const bc = pathArray.length ? buildBreadcrumb(pathArray, breadcrumbData) : [];
    if (bc.length !== breadcrumb.length) {
      onBreadcrumbChange(bc);
    }
  }, [match.params.id, breadcrumb.length, breadcrumbData, onBreadcrumbChange]);

  const isInsightsViewer = useIsUserEntitledTo({
    roles: [RoleCode.insightsViewer],
  });

  const hasTravelInsights = useFlag("release-travel-insights");
  const route = hasTravelInsights ? INSIGHTS_EXPENSE_DRILL_DOWN : INSIGHTS_DRILL_DOWN;
  const handleDrillDownClick = (pivotType, id, label) => {
    // Add a crumb
    const crumbs = [...breadcrumb, { type: pivotType, id, label }];
    // b.push({ type: pivotType, id, label });

    // Save breadcrumb data
    breadcrumbData[pivotType] = { id, label };
    setBreadcrumbData(breadcrumbData);

    // Navigate
    history.push(
      constructRoute(route, {
        id: encodePageID(crumbs),
      }),
    );

    // Notify parent
    onBreadcrumbChange(crumbs);
  };

  const handleExpenseClick = (id) => {
    const expenseDetailsRoute = constructRoute(INSIGHTS_EXPENSE_DETAILS, {
      id,
    });

    history.push(expenseDetailsRoute);
  };

  const renderSpendSummary = () => {
    const path = stringifyObjectArrayByProperty(breadcrumb, "type") || "0";
    const pivot = breadcrumb.length ? breadcrumb.at(-1) : {};

    return (
      <Section>
        <SpendSummary
          key={path}
          path={path}
          loading={loading}
          dateRange={dateRange}
          queryFilter={buildQueryFilter({ dateRange, breadcrumb })}
          pivotType={pivot.type}
          itemID={pivot.id}
        />
      </Section>
    );
  };
  const queryFilter = buildQueryFilter({ dateRange, breadcrumb });
  const path = stringifyObjectArrayByProperty(breadcrumb, "type") || "0";

  const renderTiles = () => {
    const tables = [
      <SpendByCostCenterTable
        path={path}
        dateRange={dateRange}
        loading={loading}
        queryFilter={queryFilter}
        onDrillDownClick={handleDrillDownClick}
      />,
      <SpendByExpenseTypeTable
        path={path}
        dateRange={dateRange}
        loading={loading}
        queryFilter={queryFilter}
        onDrillDownClick={handleDrillDownClick}
      />,
      <SpendByEmployeeTable
        path={path}
        dateRange={dateRange}
        loading={loading}
        queryFilter={queryFilter}
        onDrillDownClick={handleDrillDownClick}
      />,
      <SpendByMerchantTable
        path={path}
        dateRange={dateRange}
        loading={loading}
        queryFilter={queryFilter}
        onDrillDownClick={handleDrillDownClick}
      />,
    ];

    const tiles = [];

    Object.keys(PivotTypes).forEach((key, i) => {
      if (!breadcrumb.some((e) => e.type === key)) {
        tiles.push({
          key: `${key}${JSON.stringify(queryFilter)}`,
          reactNode: tables[i],
        });
      }
    });

    const colWidth = 24 / tiles.length;

    return tiles.map((tile) => (
      <Col key={tile.key} md={24} lg={colWidth}>
        <Section>{tile.reactNode}</Section>
      </Col>
    ));
  };

  return breadcrumb.length ? (
    <>
      {renderSpendSummary()}
      <Section>
        <Row gutter={16}>{renderTiles()}</Row>
      </Section>
      <ExpenseTabs
        queryFilter={buildQueryFilter({ dateRange, breadcrumb, wrapCustomFields: true })}
        showAllTabFirst
        hideDateFilter
        hideAmountFilter
        onExpenseClick={isInsightsViewer ? null : handleExpenseClick}
        renderView="insights"
        isVirtualized={isVirtualized}
        orgDwollaCustomerData={orgDwollaCustomerData}
      />
    </>
  ) : null;
};

DrillDown.propTypes = {
  authUser: PropTypes.object,
  dateRange: DateRangeObject,
  breadcrumb: PropTypes.array,
  onBreadcrumbChange: PropTypes.func,
  match: PropTypes.object,
  history: PropTypes.object,
  loading: PropTypes.bool,
  isVirtualized: PropTypes.bool,
};

export default withAuthUser(DrillDown);
