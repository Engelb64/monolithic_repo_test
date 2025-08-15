import PropTypes from "prop-types";
import styled from "styled-components";

import { Heading, KPI, Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { currencyConversionString, getForexTable, getForexValues } from "../../utils/expense";
import DetailsCard from "../Expenses/DetailsCard";

export const columns = () => {
  const cols = [
    {
      title: "Currency",
      dataIndex: "currencyName",
      key: "currencyName",
      align: "left",
    },
    {
      title: "Charge",
      dataIndex: "amount",
      key: "charge",
      align: "right",
    },
    {
      title: "Transaction Fee",
      dataIndex: "crossBorderFee",
      key: "crossBorderFee",
      align: "right",
    },
    {
      title: "Total Amount",
      dataIndex: "totalAmount",
      key: "amount",
      align: "right",
    },
  ];
  return cols;
};

const TableStyled = styled(Table)`
  margin: 0 -12px;
`;

const KPIStyled = styled(KPI)`
  display: inline-block !important;
  margin-top: 0.5rem;
`;

const ItemWrapper = styled.div`
  margin-bottom: 0.5rem;
`;

const ForexDetailsSection = ({ expense, field }) => {
  const { name } = field;
  const { exchangeRate, billingCurrency, originatingCurrency } = expense.fields?.forex;
  const forexProps = getForexValues(expense);

  if (!forexProps) return null;

  const forexTable = getForexTable(forexProps);

  let foreignExchangeRateText;
  if (
    forexProps.exchangeRate &&
    forexProps.foreignCurrencyCode !== forexProps.billingCurrencyCode
  ) {
    foreignExchangeRateText = currencyConversionString(
      originatingCurrency,
      exchangeRate,
      billingCurrency,
    );
  }

  return (
    <DetailsCard>
      <ItemWrapper>
        <Heading as="h4">{name}</Heading>
      </ItemWrapper>
      <TableStyled
        id="forex-transaction-details"
        dataSource={forexTable}
        columns={columns()}
        rowKey="currencyName"
        showHeader
      />
      {foreignExchangeRateText && (
        <KPIStyled>
          <KPI.Label
            label="Exchange rate used"
            styling={{
              color: Colors.midnight,
              fontSize: "0.9rem",
              fontWeight: 600,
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
    </DetailsCard>
  );
};

ForexDetailsSection.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
};

export default ForexDetailsSection;
