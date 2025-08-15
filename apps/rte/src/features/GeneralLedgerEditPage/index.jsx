import gql from "graphql-tag";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import styled from "styled-components";

import { Notifier, Skeleton } from "@core/ui-legacy";

import ComponentError from "../../components/ComponentError";
import PageTitle from "../../components/PageTitle";
import * as Routes from "../../utils/routes";
import GeneralLedgerEditForm from "./GeneralLedgerEditForm";
import skeletonProps from "./skeleton";

export const GET_PAGE_CONTEXT = gql`
  query pageContext($glId: ID!) {
    generalLedgerAccount(id: $glId) {
      ID
      code
      name
      externalID
      connectorID
      connectorTypeCode
    }
  }
`;

const SkeletonStyled = styled(Skeleton)`
  max-width: 37.5rem !important;
  width: 100%;
`;

const GeneralLedgerEditPage = (props) => {
  const { history, match } = props;
  const { data, loading, error } = useQuery(GET_PAGE_CONTEXT, {
    variables: { glId: match.params.id },
  });

  if (error) return <ComponentError size="large" />;

  const { generalLedgerAccount } = data || {};

  const handleSaveComplete = () => {
    Notifier.notification({
      type: "success",
      message: "Edit GL account",
      description: "GL account updated successfully.",
    });
    history.replace(Routes.GENERAL_LEDGER);
  };

  const handleSaveError = () => {
    Notifier.notification({
      type: "error",
      message: "Edit GL account",
      description: "Failed to update GL account. Please try again.",
    });
  };

  const handleCancel = () => {
    history.replace(Routes.GENERAL_LEDGER);
  };

  return (
    <SkeletonStyled loading={loading} active paragraph={skeletonProps}>
      <PageTitle
        goBack={() => history.replace(Routes.GENERAL_LEDGER)}
        goBackTitle="General Ledger Accounts"
      >
        Edit GL account
      </PageTitle>
      <GeneralLedgerEditForm
        gl={generalLedgerAccount}
        onSaveComplete={handleSaveComplete}
        onSaveError={handleSaveError}
        onCancel={handleCancel}
      />
    </SkeletonStyled>
  );
};

GeneralLedgerEditPage.propTypes = {
  history: PropTypes.object,
  match: PropTypes.object,
};

export default GeneralLedgerEditPage;
