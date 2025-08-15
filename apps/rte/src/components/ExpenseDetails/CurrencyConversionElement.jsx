import PropTypes from "prop-types";
import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

import { currencyConversionString } from "../../utils/expense";

const StyledP = styled.p`
  font-size: 0.75rem;
  color: ${Colors.monumental};
`;

const CurrencyConversionElement = ({ forex, isRender }) => {
  const { exchangeRate, billingCurrency, originatingCurrency } = forex || {};

  return (
    <>
      {exchangeRate && billingCurrency?.name && originatingCurrency?.name && isRender && (
        <StyledP>
          {currencyConversionString(originatingCurrency, exchangeRate, billingCurrency)}
        </StyledP>
      )}
    </>
  );
};

CurrencyConversionElement.propTypes = {
  forex: PropTypes.object,
  isRender: PropTypes.bool,
};

export default CurrencyConversionElement;
