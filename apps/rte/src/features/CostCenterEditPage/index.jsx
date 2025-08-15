import gql from "graphql-tag";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import styled from "styled-components";

import { Notifier, Skeleton } from "@core/ui-legacy";

import ComponentError from "../../components/ComponentError";
import skeletonProps from "../../components/Forms/skeleton";
import PageTitle from "../../components/PageTitle";
import { GET_COST_CENTERS_LIST } from "../../services/graphql/queries";
import * as Routes from "../../utils/routes";
import CostCenterEditForm from "./CostCenterEditForm";

export const GET_PAGE_CONTEXT = gql`
  query pageContext($costCenterId: ID!) {
    costCenter(id: $costCenterId) {
      ID
      name
      parentID
      archived
      parent @client {
        name
      }
      spenders
      spendersWithNames {
        ID
        fullName
      }
    }
  }
`;

const SkeletonStyled = styled(Skeleton)`
  max-width: 37.5rem !important;
  width: 100%;
`;

const CostCenterEditPage = ({ match, history }) => {
  const {
    data: pageContextData = {},
    loading: pageContextLoading,
    error: pageContextError,
  } = useQuery(GET_PAGE_CONTEXT, {
    variables: { costCenterId: match.params.id },
    fetchPolicy: "network-only",
  });

  const {
    data: costCentersData = {},
    loading: costCentersLoading,
    error: costCentersError,
  } = useQuery(GET_COST_CENTERS_LIST);

  const error = pageContextError || costCentersError;
  const loading = pageContextLoading || costCentersLoading;

  if (error) return <ComponentError size="large" />;
  const { costCenter } = pageContextData;
  const { costCenters } = costCentersData;

  const goToCostCenterList = () => {
    history.replace(Routes.COST_CENTERS);
  };

  const handleSaveComplete = () => {
    Notifier.notification({
      type: "success",
      message: "Edit cost center",
      description: "Cost center updated successfully.",
    });
    goToCostCenterList();
  };

  const handleSaveError = () => {
    Notifier.notification({
      type: "error",
      message: "Edit cost center",
      description: "Failed to edit cost center. Please try again.",
    });
  };

  return (
    <SkeletonStyled loading={loading} active paragraph={skeletonProps}>
      <PageTitle goBack={goToCostCenterList} goBackTitle="Cost Centers">
        Edit cost center
      </PageTitle>
      <CostCenterEditForm
        costCenter={costCenter}
        costCenters={costCenters}
        onSaveComplete={handleSaveComplete}
        onSaveError={handleSaveError}
        onCancel={goToCostCenterList}
        history={history}
      />
    </SkeletonStyled>
  );
};

CostCenterEditPage.propTypes = {
  history: PropTypes.object,
  match: PropTypes.object,
};

export default CostCenterEditPage;
