import { useQuery } from "react-apollo";
import { useHistory, useParams } from "react-router-dom";

import { Spin } from "@core/ui-legacy";

import PageTitle from "../../components/PageTitle";
import { GET_TRIP } from "../../services/graphql/queries";
import { TripExpenses } from "./TripExpenses";
import { TripOverview } from "./TripOverview";

const MyCardTripDetails = () => {
  const { id } = useParams();
  const history = useHistory();

  const { data, error, loading } = useQuery(GET_TRIP, {
    variables: { tripID: id, withExpenses: true },
  });

  if (error) {
    history.goBack();
    return;
  }

  return (
    <Spin spinning={loading}>
      <PageTitle goBack={() => history.goBack()} goBackTitle="Trips" layoutV2>
        {data?.trip?.name}
      </PageTitle>
      <TripOverview trip={data?.trip} />
      <TripExpenses tripId={id} />
    </Spin>
  );
};

export default MyCardTripDetails;
