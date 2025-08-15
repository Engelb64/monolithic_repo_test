import PropTypes from "prop-types";
import styled from "styled-components";

import { Collapse, KPI, Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { getForexTable } from "../../utils/expense";

const { Panel } = Collapse;

export const columns = (isMobile) => {
  const cols = [
    {
      title: "Currency",
      dataIndex: "currencyName",
      key: "currencyName",
      className: isMobile ? "wrap-text" : "",
    },
    {
      title: "Charge",
      dataIndex: "amount",
      key: "charge",
      className: isMobile ? "wrap-text" : "",
    },
    {
      title: "Transaction Fee",
      dataIndex: "crossBorderFee",
      key: "crossBorderFee",
      className: isMobile ? "wrap-text" : "",
    },
    {
      title: "Total Amount",
      dataIndex: "totalAmount",
      key: "amount",
      className: isMobile ? "wrap-text" : "",
    },
  ];
  return cols;
};

const CollapseStyled = styled(Collapse)`
  .ant-collapse-item {
    border-bottom: none !important;
  }

  .ant-collapse-content > .ant-collapse-content-box {
    padding: 0 !important;
    padding-bottom: 0.75rem;
  }

  .ant-collapse-header {
    padding-left: 1rem !important;

    i {
      left: 0 !important;
    }
  }
`;

const PanelStyled = styled(Panel)`
  margin-bottom: 2rem;

  .ant-collapse-header {
    font-weight: 700;
  }
`;

const KPIStyled = styled(KPI)`
  display: inline-block !important;
  margin: 18px 12px;
`;

const ForexTransactionDetails = ({ forexProps, isMobile, isLoading }) => {
  if (!forexProps) return null;

  const forexTable = getForexTable(forexProps);

  let foreignExchangeRateText;
  if (
    forexProps.exchangeRate &&
    forexProps.foreignCurrencyCode !== forexProps.billingCurrencyCode
  ) {
    foreignExchangeRateText = `1 ${forexProps.foreignCurrencyCode} = ${forexProps.exchangeRate} ${forexProps.billingCurrencyCode}`;
  }

  return (
    <div className="className" data-testid="forex-transaction-details">
      <CollapseStyled accordion bordered={false} defaultActiveKey={["1"]}>
        <PanelStyled header="Transaction Details" key="1" forceRender>
          <Table
            id="forex-transaction-details"
            dataSource={forexTable}
            columns={columns(isMobile)}
            rowKey="currencyName"
            showHeader
            loading={isLoading}
          />
          {foreignExchangeRateText && (
            <KPIStyled>
              <KPI.Label
                label="Exchange rate used"
                styling={{
                  color: Colors.midnight,
                  fontSize: "1rem",
                  fontWeight: 700,
                }}
              />
              <KPI.Value
                value={foreignExchangeRateText}
                styling={{
                  fontSize: "1rem",
                  fontWeight: 100,
                }}
              />
            </KPIStyled>
          )}
        </PanelStyled>
      </CollapseStyled>
    </div>
  );
};

ForexTransactionDetails.propTypes = {
  forexProps: PropTypes.shape({
    billingCurrencyCode: PropTypes.string,
    billingCurrencyName: PropTypes.string,
    billingCurrencySymbol: PropTypes.string,
    billingCharge: PropTypes.string,
    billingCrossBorderFee: PropTypes.string,
    exchangeRate: PropTypes.number,
    foreignAmount: PropTypes.string,
    foreignCurrencyCode: PropTypes.string,
    foreignCurrencyName: PropTypes.string,
    foreignCurrencySymbol: PropTypes.string,
    foreignCharge: PropTypes.string,
    foreignCrossBorderFee: PropTypes.string,
  }),
  isMobile: PropTypes.bool,
  isLoading: PropTypes.bool,
};

export default ForexTransactionDetails;
