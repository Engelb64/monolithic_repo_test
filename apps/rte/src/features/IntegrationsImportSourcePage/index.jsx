import { useContext, useMemo } from "react";
import PropTypes from "prop-types";
import { Redirect } from "react-router-dom";
import styled from "styled-components";

import { Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ERPIntegrationContext from "../../common/contexts/ERPIntegrationContext";
import withAuthUser from "../../common/core-refactor/withUserAuth";
import PageTitle from "../../components/PageTitle";
import { ERP_SOURCE_TYPES, ERP_TYPE_CODE } from "../../utils/erp";
import { constructRoute, INTEGRATIONS, INTEGRATIONS_SETUP } from "../../utils/routes";
import ERPAccountsWizard from "./ERPAccountsImport/ERPAccountsWizard";
import ERPCostCentersWizard from "./ERPCostCentersImport/ERPCostCentersWizard";

const SubTitle = styled.p`
  color: ${Colors.monumental};
  padding-bottom: 1.25rem;
  border-bottom: 1px solid ${Colors.lunar_gray};
  margin-bottom: 1.5rem;
`;

const IntegrationsImportSourcePage = ({ match, history, loading }) => {
  const { source, erpType } = match.params;
  const { getConnector, refetchConnectors } = useContext(ERPIntegrationContext);
  const connector = getConnector(erpType);

  // TODO: This should ultimately be saved in the connector (or selected by the user) so that we only need
  // to track it in one place.

  // Classes are believed to be the most commmon source for cost centers so that will be used as a default.
  const costCenterSource = useMemo(() => {
    const costCenterSources = {
      [ERP_TYPE_CODE.quickbooks]: { plural: "classes", singular: "class" },
      [ERP_TYPE_CODE.quickbooksnp]: { plural: "classes", singular: "class" },
      [ERP_TYPE_CODE.intacct]: {
        plural: "departments",
        singular: "department",
      },
      [ERP_TYPE_CODE.netsuite]: {
        plural: "departments",
        singular: "department",
      },
    };
    return (
      (connector && costCenterSources[connector.type]) ||
      costCenterSources[ERP_TYPE_CODE.quickbooks]
    );
  }, [connector]);

  if (!loading) {
    if (!connector?.connected) {
      return <Redirect to={INTEGRATIONS} />;
    }
    if (!ERP_SOURCE_TYPES[source]) {
      return <Redirect to={constructRoute(INTEGRATIONS_SETUP, { erpType })} />;
    }
  }

  const getTitle = () => {
    switch (source) {
      case ERP_SOURCE_TYPES.expensetypes:
        return {
          title: "Configure Expense types",
          subTitle: `Import expense accounts from ${connector.shortName} as expense types.`,
        };
      case ERP_SOURCE_TYPES.costcenters:
        return {
          title: "Configure Cost Centers",
          subTitle: `Import ${costCenterSource.plural} from ${connector.shortName} as cost centers.`,
        };
      default:
        return "";
    }
  };

  const pageTitle = getTitle();

  const handleImportFinished = () => {
    refetchConnectors();
    history.push(
      constructRoute(INTEGRATIONS_SETUP, {
        erpType,
      }),
    );
  };

  const handleImportCancel = () => history.replace(constructRoute(INTEGRATIONS_SETUP, { erpType }));

  return (
    <Spin spinning={loading} bordered>
      <PageTitle subTitle={<SubTitle>{pageTitle.subTitle}</SubTitle>}>{pageTitle.title}</PageTitle>
      {!loading && source === ERP_SOURCE_TYPES.expensetypes && (
        <ERPAccountsWizard
          connector={connector}
          onImportFinished={handleImportFinished}
          onImportCancel={handleImportCancel}
        />
      )}
      {!loading && source === ERP_SOURCE_TYPES.costcenters && (
        <ERPCostCentersWizard
          costCenterSource={costCenterSource}
          connector={connector}
          onImportFinished={handleImportFinished}
          onImportCancel={handleImportCancel}
        />
      )}
    </Spin>
  );
};

IntegrationsImportSourcePage.propTypes = {
  match: PropTypes.object,
  history: PropTypes.object,
  loading: PropTypes.bool,
};

export default withAuthUser(IntegrationsImportSourcePage);
