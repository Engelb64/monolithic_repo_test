import { useContext } from "react";
import PropTypes from "prop-types";
import { Redirect } from "react-router-dom";
import styled from "styled-components";

import { Notifier, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ERPIntegrationContext from "../../common/contexts/ERPIntegrationContext";
import PageTitle from "../../components/PageTitle";
import { ERP_SOURCE_TYPES } from "../../utils/erp";
import { constructRoute, INTEGRATIONS, INTEGRATIONS_SETUP } from "../../utils/routes";
import ExportSettingsForm from "./ExportSettingsForm";

const PageWrapper = styled.div`
  max-width: 57.5rem;
  padding: 1.25rem 2rem 0;
`;

const PageTitleStyled = styled(PageTitle)`
  h2 {
    font-size: 1.375rem;
  }
`;

const FullDescription = styled.p`
  color: ${Colors.monumental};
  margin-bottom: 1.5rem !important;
  max-width: 47.5rem;
`;

const IntegrationsExportPage = ({ match, history, loading }) => {
  const { getConnector } = useContext(ERPIntegrationContext);
  const { source, erpType } = match.params;
  const connector = getConnector(erpType);
  const CONFIGURATION_PAGE = constructRoute(INTEGRATIONS_SETUP, { erpType });

  if (!loading && !connector?.connected) {
    return <Redirect exact to={INTEGRATIONS} />;
  }

  const handleSaveComplete = () => {
    Notifier.notification({
      type: "success",
      message: "Update export settings",
      description: "Export settings updated successfully.",
    });
    history.replace(CONFIGURATION_PAGE);
  };

  const handleCancel = () => {
    history.replace(CONFIGURATION_PAGE);
  };

  return (
    <Spin spinning={loading} bordered>
      <PageWrapper>
        <PageTitleStyled
          goBack={() => history.replace(CONFIGURATION_PAGE)}
          goBackTitle={`${connector.name} Settings`}
          headingAs="h2"
          subTitle={
            <FullDescription>
              Configure how you want Center to export your data to {connector.shortName}. Choose a
              transaction type and an account to credit for each type of expense.
            </FullDescription>
          }
        >
          Export Settings
        </PageTitleStyled>
        {!loading && ERP_SOURCE_TYPES.settings === source && (
          <ExportSettingsForm
            connectorName={connector.shortName}
            connectorType={connector.type}
            onSaveComplete={handleSaveComplete}
            onCancel={handleCancel}
          />
        )}
      </PageWrapper>
    </Spin>
  );
};

IntegrationsExportPage.propTypes = {
  match: PropTypes.object,
  history: PropTypes.object,
  loading: PropTypes.bool,
};

export default IntegrationsExportPage;
