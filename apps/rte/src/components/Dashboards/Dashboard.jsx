import { cloneElement, useEffect } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { useFlag } from "@core/feature-flags/clients";
import { Col, Row } from "@core/ui-legacy";

import usePersistentStorage, { KEY_INSIGHTS_BREADCRUMB } from "../../common/usePersistentStorage";
import {
  constructRoute,
  INSIGHTS_DRILL_DOWN,
  INSIGHTS_EXPENSE_DRILL_DOWN,
} from "../../utils/routes";
import { buildBreadcrumb, decodePageID, encodePageID } from "./DashboardUtil";

const DashboardCol = styled(Col)`
  margin-bottom: 16px;
`;

const Dashboard = ({ tiles, breadcrumb, onBreadcrumbChange, match, history }) => {
  // Map containing pivotType -> breadcrumb data
  const [breadcrumbData, setBreadcrumbData] = usePersistentStorage(KEY_INSIGHTS_BREADCRUMB, {});
  const hasTravelInsights = useFlag("release-travel-insights");
  const route = hasTravelInsights ? INSIGHTS_EXPENSE_DRILL_DOWN : INSIGHTS_DRILL_DOWN;
  useEffect(() => {
    // User clicked forward/back, rebuild breadcrumb, and notify parent
    const pathArray = match.params.id ? decodePageID(match.params.id) : [];
    const bc = pathArray.length ? buildBreadcrumb(pathArray, breadcrumbData) : [];
    if (bc.length !== breadcrumb.length) {
      onBreadcrumbChange(bc);
    }
  }, [breadcrumb.length, breadcrumbData, match.params.id, onBreadcrumbChange]);

  const handleDrillDownClick = (pivotType, id, label) => {
    breadcrumbData[pivotType] = { id, label };
    setBreadcrumbData(breadcrumbData);
    history.push(
      constructRoute(route, {
        id: encodePageID([{ type: pivotType, id, label }]),
      }),
    );
    onBreadcrumbChange([{ type: pivotType, id, label }]);
  };

  const renderTiles = () => {
    tiles.forEach((tile) => {
      tile.reactNode = cloneElement(tile.reactNode, {
        onDrillDownClick: handleDrillDownClick,
      });
    });

    return tiles.map((tile) => (
      <DashboardCol key={tile.key} {...tile.size}>
        {tile.reactNode}
      </DashboardCol>
    ));
  };

  return <Row gutter={16}>{renderTiles()}</Row>;
};

Dashboard.propTypes = {
  tiles: PropTypes.array,
  breadcrumb: PropTypes.array,
  onBreadcrumbChange: PropTypes.func,
  match: PropTypes.object,
  history: PropTypes.object,
};

export default Dashboard;
