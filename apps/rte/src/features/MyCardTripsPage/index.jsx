import { useCallback, useState } from "react";

import { Button } from "@core/ui-legacy";

import TripModal from "../../components/Expenses/TripModal";
import PageTitle from "../../components/PageTitle";
import MyTripsList from "./MyTripsList";

const MyCardTripsPage = () => {
  const [isVisible, setModalVisibility] = useState(false);

  const handleOpenModal = () => setModalVisibility(true);
  const handleCloseModal = () => setModalVisibility(false);

  const getAction = useCallback(
    () => (
      <Button
        id="create_trip-button-id"
        type="primary"
        icon="plus"
        size="large"
        onClick={handleOpenModal}
      >
        Create a new trip
      </Button>
    ),
    [],
  );

  return (
    <>
      <TripModal
        dataLoading={false}
        modalType="create"
        visible={isVisible}
        onClose={handleCloseModal}
        withExpenseUpdate={false}
      />
      <PageTitle actions={[getAction()]}>Trips</PageTitle>
      <MyTripsList />
    </>
  );
};

export default MyCardTripsPage;
