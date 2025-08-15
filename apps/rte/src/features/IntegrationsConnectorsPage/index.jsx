import { useContext, useEffect, useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Col, Row, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ERPIntegrationContext from "../../common/contexts/ERPIntegrationContext";
import PageTitle from "../../components/PageTitle";
import { ERP_TYPE_CODE, isQuickbooks } from "../../utils/erp";
import { constructRoute, INTEGRATIONS_SETUP } from "../../utils/routes";
import ERPConnectorPaymentsModal from "./ERPConnectorPaymentsModal";
import ERPConnectorWizard from "./ERPConnectorWizard";
import IntegrationTile from "./IntegrationTile";

const RowStyled = styled(Row)`
  max-width: 81.25rem;
`;

const SubTitle = styled.p`
  color: ${Colors.monumental};
  max-width: 41.875rem;
`;

const subTitle =
  "Center integrates with the software that powers your business. Here you can set up a new connection or configure an existing one.";

const IntegrationsConnectorsPage = ({ history, erpConnectors, loading: loadingConnectors }) => {
  const { getConnector } = useContext(ERPIntegrationContext);

  const [connectorModals, setConnectorModals] = useState({});

  const { showERPConnectorWizard, modalERPType } = connectorModals;

  const [showPaymentsModal, setShowPaymentsModal] = useState(false);

  const [tiles, setTiles] = useState(null);

  useEffect(() => {
    const connectorTiles = [];

    if (erpConnectors) {
      // Add connectors to tiles to display
      erpConnectors.forEach((connector) => {
        if (connector.shortName !== "QuickBooks") {
          connectorTiles.push(connector);
        } else if (connector.connected) {
          connectorTiles.push(connector);
        }
      });

      // If we don't have a quickbooks connector yet, add it
      if (!connectorTiles.find((connector) => isQuickbooks(connector.type))) {
        const quickbooksConnector = erpConnectors.find(
          (connector) => connector.type === ERP_TYPE_CODE.quickbooks,
        );
        if (quickbooksConnector) {
          connectorTiles.push(quickbooksConnector);
        }
      }
    }

    // Set tiles to display
    setTiles(connectorTiles);
  }, [erpConnectors]);

  const handleERPClick = (connected, erpType) => {
    if (connected) {
      history.push(
        constructRoute(INTEGRATIONS_SETUP, {
          erpType,
        }),
      );
    } else if (isQuickbooks(erpType)) {
      setShowPaymentsModal(true);
    } else {
      setConnectorModals({
        showERPConnectorWizard: !showERPConnectorWizard,
        modalERPType: erpType,
      });
    }
  };

  const getActiveErpConnector = () => erpConnectors.find((conn) => conn.connected) || null;

  return (
    <Spin spinning={loadingConnectors} bordered>
      <PageTitle subTitle={<SubTitle>{subTitle}</SubTitle>}>Integrations</PageTitle>
      <RowStyled gutter={[40, 24]}>
        {tiles?.map((connector) => (
          <Col key={connector.ID} lg={8} xs={24}>
            <IntegrationTile
              connected={connector.connected}
              logoUri={connector.logoUri}
              shortName={connector.shortName}
              onClick={() => handleERPClick(connector.connected, ERP_TYPE_CODE[connector.type])}
            />
          </Col>
        ))}
      </RowStyled>
      {showPaymentsModal && (
        <ERPConnectorPaymentsModal
          onClose={() => setShowPaymentsModal(false)}
          onComplete={(isPaymentsEnabled) => {
            setShowPaymentsModal(false);
            setConnectorModals({
              showERPConnectorWizard: !showERPConnectorWizard,
              modalERPType: isPaymentsEnabled
                ? ERP_TYPE_CODE.quickbooks
                : ERP_TYPE_CODE.quickbooksnp,
            });
          }}
        />
      )}
      {showERPConnectorWizard && (
        <ERPConnectorWizard
          existingConnector={getActiveErpConnector()}
          connector={getConnector(modalERPType)}
          onClose={(success) => {
            if (success) {
              handleERPClick(true, ERP_TYPE_CODE[modalERPType]);
            } else {
              setConnectorModals({
                showERPConnectorWizard: false,
                modalERPType: null,
              });
            }
          }}
        />
      )}
    </Spin>
  );
};

IntegrationsConnectorsPage.propTypes = {
  history: PropTypes.object,
  erpConnectors: PropTypes.arrayOf(PropTypes.object),
  loading: PropTypes.bool,
};

export default IntegrationsConnectorsPage;
