import { PureComponent } from "react";
import { propType } from "graphql-anywhere";
import gql from "graphql-tag";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Card, OverlineLabel } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import CardImage from "../../assets/imgs/centercard-card.svg?react";
import CardStatus from "../../components/CardStatus";
import ComponentError from "../../components/ComponentError";

const MyCenterCardStatus = styled(CardStatus)`
  margin-top: 24px;
`;

const CardImageStyled = styled(CardImage)`
  width: 6.25rem;
  fill: none;
`;

class MyCenterCard extends PureComponent {
  renderTitle = (last4, statusCode) => {
    let text;
    if (statusCode === "IssuedInactive") {
      text = "";
    } else if (last4) {
      text = `(...${last4})`;
    } else {
      text = "No card available";
    }

    return (
      <OverlineLabel
        text={text}
        label="My CenterCard"
        styleLabel={{
          color: Colors.midnight,
          fontSize: "1rem",
          fontWeight: 700,
        }}
        styleText={{
          color: Colors.monumental,
          fontSize: "0.875rem",
          fontWeight: 400,
        }}
      />
    );
  };

  render() {
    const { loading, error, data } = this.props;
    if (error) return <ComponentError />;
    const { card: { last4, statusCode, statusLabel } = {} } = data || {};

    return (
      <Card title={this.renderTitle(last4, statusCode)} loading={loading}>
        <CardImageStyled role="img" aria-label="CenterCard illustration" />
        <MyCenterCardStatus
          statusLabel={statusLabel || "No Card Issued"}
          statusCode={statusCode || "NoCardIssued"}
        />
      </Card>
    );
  }
}

MyCenterCard.fragments = {
  cardActivity: gql`
    fragment MyCenterCardFragment on CardActivity {
      card(id: $id) {
        ID
        last4
        statusCode
        statusLabel
        isActive
        isAdminLocked
      }
    }
  `,
};

MyCenterCard.propTypes = {
  loading: PropTypes.bool,
  error: PropTypes.object,
  data: propType(MyCenterCard.fragments.cardActivity),
};

export default MyCenterCard;
