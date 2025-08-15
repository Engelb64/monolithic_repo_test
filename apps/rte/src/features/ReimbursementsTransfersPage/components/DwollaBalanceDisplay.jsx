import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import styled from "styled-components";

import { Icon } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { GET_DWOLLA_BALANCE } from "../../../services/graphql/queries";

const BankIconStyled = styled(Icon)`
  border-radius: 50%;
  width: 40px;
  height: 40px;
  background: rgb(0 28 61 / 10%);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;

  svg {
    width: 20px;
    height: 20px;
  }
`;

const DwollaBalanceContainerStyled = styled("div")`
  border-radius: 8px;
  background: ${Colors.bg_gray};
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-evenly;
  width: 300px;
  height: 92px;

  dwolla-balance-display {
    width: 60% !important;
    height: 60% !important;
  }
`;

const DwollaBalanceDisplayContainerStyled = styled("div")`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: space-around;
  width: 60%;
`;

const DwollaBalanceLabelStyled = styled("span")`
  font-family: "Whitney A", "Whitney B", sans-serif;
  font-style: normal;
  font-weight: 375;
  font-size: 0.75rem;
  line-height: 20px;
  color: ${Colors.midnight};
`;

const DwollaBalanceAmount = styled("span")`
  font-family: "Whitney A", "Whitney B", sans-serif;
  font-style: normal;
  font-weight: 350;
  font-size: 1rem;
  line-height: 24px;
  color: ${Colors.midnight};
`;

const DwollaBalanceDisplay = ({ customerID }) => {
  const { loading: isCustomerBalanceLoading, data } = useQuery(GET_DWOLLA_BALANCE, {
    variables: {
      customerID,
    },
    fetchPolicy: "network-only",
  });

  const amountFormatted = (amount) => {
    const formatter = new Intl.NumberFormat(["en-US"], {
      style: "currency",
      currency: amount.currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
      trailingZeroDisplay: "auto",
    });
    return `${formatter.format(amount.value)}`;
  };

  return (
    <>
      {!isCustomerBalanceLoading && Number.parseFloat(data?.dwollaCustomerBalance?.value) !== 0 && (
        <DwollaBalanceContainerStyled id="dwolla-balance">
          <BankIconStyled type="bank" className="balance-icon" />
          <DwollaBalanceDisplayContainerStyled>
            <DwollaBalanceLabelStyled>Account Balance</DwollaBalanceLabelStyled>
            <DwollaBalanceAmount>{amountFormatted(data.dwollaCustomerBalance)}</DwollaBalanceAmount>
          </DwollaBalanceDisplayContainerStyled>
        </DwollaBalanceContainerStyled>
      )}
    </>
  );
};

DwollaBalanceDisplay.propTypes = {
  customerID: PropTypes.string,
};

export default DwollaBalanceDisplay;
