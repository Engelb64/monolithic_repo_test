import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import styled from "styled-components";

import { Notifier, Skeleton } from "@core/ui-legacy";

import skeletonProps from "../../components/Forms/skeleton";
import PageTitle from "../../components/PageTitle";
import { GET_COST_CENTERS_LIST } from "../../services/graphql/queries";
import * as Routes from "../../utils/routes";
import CostCenterCreateForm from "./CostCenterCreateForm";

const SkeletonStyled = styled(Skeleton)`
  max-width: 37.5rem !important;
  width: 100%;
`;

const CostCenterCreatePage = (props) => {
  const { history } = props;
  const { data: costCentersData = {}, loading } = useQuery(GET_COST_CENTERS_LIST);

  const handleSaveComplete = () => {
    Notifier.notification({
      type: "success",
      message: "Create new cost center",
      description: "New cost center created successfully.",
    });
    history.replace(Routes.COST_CENTERS);
  };

  const handleSaveError = (
    errorMessage = "Failed to create new cost center. Please try again.",
  ) => {
    Notifier.notification({
      type: "error",
      message: "Create new cost center",
      description: errorMessage,
    });
  };

  const handleCancel = () => {
    history.replace(Routes.COST_CENTERS);
  };

  return (
    <SkeletonStyled loading={loading} active paragraph={skeletonProps}>
      <PageTitle
        goBack={() => history.replace(Routes.COST_CENTERS)}
        goBackTitle="Cost Centers"
        aria-label="Create new cost center"
      >
        Create new cost center
      </PageTitle>
      <CostCenterCreateForm
        costCenters={costCentersData.costCenters}
        onSaveComplete={handleSaveComplete}
        onSaveError={handleSaveError}
        onCancel={handleCancel}
      />
    </SkeletonStyled>
  );
};

CostCenterCreatePage.propTypes = {
  history: PropTypes.object,
};

export default CostCenterCreatePage;
