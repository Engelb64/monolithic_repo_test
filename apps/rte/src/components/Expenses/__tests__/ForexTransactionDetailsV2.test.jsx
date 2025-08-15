import { MockedProvider } from "@apollo/react-testing";
import { render } from "@testing-library/react";

import localResolvers from "../../../services/graphql/resolvers";
import ForexTransactionDetails, { columns } from "../ForexTransactionDetailsV2";

const forexProps = {
  billingAmount: "100.00",
  foreignCurrencyName: "Canadian Dollars",
  exchangeRate: 1.75,
  foreignCrossBorderFee: "1.91",
  billingCurrencySymbol: "$",
  foreignCurrencyCode: "CAD",
  foreignCurrencySymbol: "CA$",
  billingCurrencyCode: "USD",
  crossBorderFee: "3.35",
  billingCurrencyName: "US Dollars",
  foreignAmount: "55.22",
};

describe("ForexTransactionDetails component", () => {
  it("should render if forexProps is provided", () => {
    const { getByText } = render(
      <MockedProvider resolvers={localResolvers.resolvers}>
        <ForexTransactionDetails forexProps={forexProps} />
      </MockedProvider>,
    );

    columns(false).forEach((col) => {
      expect(getByText(col.title)).toBeInTheDocument();
    });
  });

  it("should list exchange rate", () => {
    const { getByText } = render(
      <MockedProvider resolvers={localResolvers.resolvers}>
        <ForexTransactionDetails forexProps={forexProps} />
      </MockedProvider>,
    );
    const { foreignCurrencyCode, billingCurrencyCode, exchangeRate } = forexProps;
    const expected = `1 ${foreignCurrencyCode} = ${exchangeRate} ${billingCurrencyCode}`;
    expect(getByText(expected)).toBeInTheDocument();
  });
});
