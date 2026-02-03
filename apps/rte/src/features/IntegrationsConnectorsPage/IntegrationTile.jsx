import PropTypes from "prop-types";
import styled from "styled-components";

import { Card } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

const CardStyled = sansProps(styled, { connected: true })(Card)`
  max-height: 11.625rem;
  min-height: 186px;
  .ant-card-head {
    min-height: 0px !important;
    .ant-card-extra {
      padding-bottom: 0 !important;
    }
  }
  .ant-card-body {
    padding: ${({ connected }) => (connected ? "0px" : "2.5rem")} !important;
  }
  .ant-card-actions {
    background: ${Colors.white} !important;
  }
`;

const Logo = styled.img`
  display: block;
  margin: 0 auto;
  width: 100%;
  max-width: 15rem;
`;

const ConnectedLabel = styled.div`
  color: ${Colors.success_green};
`;

const IntegrationTile = ({ connected, logoUri, shortName, onClick }) => (
  <CardStyled
    hoverable
    connected={connected}
    extra={connected && <ConnectedLabel>Connected</ConnectedLabel>}
    actions={connected && ["Configure settings"]}
    onClick={onClick}
    aria-label={`Configure integration with ${shortName}`}
  >
    <Logo alt={shortName} src={logoUri} />
  </CardStyled>
);

IntegrationTile.propTypes = {
  connected: PropTypes.bool,
  logoUri: PropTypes.string,
  shortName: PropTypes.string,
  onClick: PropTypes.func,
};

export default IntegrationTile;
