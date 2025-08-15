import _get from "lodash/get";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Col, Row } from "@core/ui-legacy";

import { AUTH_DATE_LABEL, POSTED_DATE_LABEL } from "../../utils/constants";
import DateTimeTooltip from "../DateTimeTooltip";
import ReadOnlyField from "../ReadOnlyField";

const LABELS = {
  TRANSACTION_DATE: AUTH_DATE_LABEL,
  POSTED_DATE: POSTED_DATE_LABEL,
  MERCHANT_INFO: "Merchant Info",
  LOCATION: "Location",
};

const StyledP = styled.p`
  margin: 0;
`;

const TransactionDetails = ({ data }) => {
  const { transactionDate, postedDate, description, location, merchantCategoryCode } = data;

  const columnSize = { xs: 24, md: 12 };

  const showPostedDate = _get(data, "info.status", null) !== "Pending";

  const renderDate = (val) => (
    // Tooltip to display additional time info
    <DateTimeTooltip dateTime={val}>{moment(val).format("MMM DD, YYYY")}</DateTimeTooltip>
  );

  return (
    <>
      <Row gutter={24}>
        <Col {...columnSize}>
          <ReadOnlyField label={LABELS.TRANSACTION_DATE} text={renderDate(transactionDate)} />
        </Col>
        {showPostedDate && (
          <Col {...columnSize}>
            <ReadOnlyField label={LABELS.POSTED_DATE} text={renderDate(postedDate)} />
          </Col>
        )}
      </Row>
      <Row gutter={24}>
        <Col {...columnSize}>
          <ReadOnlyField
            label={LABELS.MERCHANT_INFO}
            text={
              <>
                <StyledP>{description}</StyledP>
                {merchantCategoryCode && <StyledP>MCC: {merchantCategoryCode}</StyledP>}
              </>
            }
          />
        </Col>
        <Col {...columnSize}>
          <ReadOnlyField label={LABELS.LOCATION} text={location} />
        </Col>
      </Row>
    </>
  );
};

TransactionDetails.propTypes = {
  data: PropTypes.object.isRequired,
};

export default TransactionDetails;
