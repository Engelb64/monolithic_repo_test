import PropTypes from "prop-types";

import Dashboard from "../Dashboard";
import { PivotNames } from "../DashboardUtil";
import SpendByCostCenter from "../Tiles/SpendByCostCenter";
import SpendByCustomFields from "../Tiles/SpendByCustomFields";
import SpendByEmployeeTable from "../Tiles/SpendByEmployeeTable";
import SpendByExpenseType from "../Tiles/SpendByExpenseType";
import SpendByMerchantTable from "../Tiles/SpendByMerchantTable";

const DefaultDashboard = ({ queryFilter, loading, customFields, ...rest }) => {
  const tileProps = {
    queryFilter,
    loading,
    customFields,
  };
  const tiles = [
    {
      reactNode: (
        <SpendByCostCenter
          key={`${PivotNames.costCenter}${JSON.stringify(queryFilter)}`}
          path={PivotNames.costCenter}
          {...tileProps}
        />
      ),

      key: PivotNames.costCenter,
      size: { sm: 24 },
    },
    {
      reactNode: (
        <SpendByMerchantTable
          key={`${PivotNames.merchant}${JSON.stringify(queryFilter)}`}
          path={PivotNames.merchant}
          {...tileProps}
        />
      ),

      key: PivotNames.merchant,
      size: { sm: 24, md: 12 },
    },
    {
      reactNode: (
        <SpendByEmployeeTable
          key={`${PivotNames.employee}${JSON.stringify(queryFilter)}`}
          path={PivotNames.employee}
          {...tileProps}
        />
      ),

      key: PivotNames.employee,
      size: { sm: 24, md: 12 },
    },
    {
      reactNode: (
        <SpendByExpenseType
          key={`${PivotNames.expenseType}${JSON.stringify(queryFilter)}`}
          path={PivotNames.expenseType}
          {...tileProps}
        />
      ),

      key: PivotNames.expenseType,
      size: { sm: 24 },
    },
  ];
  if (customFields && customFields.length) {
    tiles.push({
      reactNode: (
        <SpendByCustomFields
          key={PivotNames.customFields}
          customFields={customFields}
          {...tileProps}
        />
      ),

      key: PivotNames.customFields,
      size: { sm: 24 },
    });
  }
  return <Dashboard tiles={tiles} {...rest} />;
};

DefaultDashboard.propTypes = {
  queryFilter: PropTypes.object,
  loading: PropTypes.bool,
  customFields: PropTypes.array,
};

export default DefaultDashboard;
