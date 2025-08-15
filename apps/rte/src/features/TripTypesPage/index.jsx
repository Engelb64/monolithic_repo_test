import { useCallback, useState } from "react";
import PropTypes from "prop-types";

import { Button, Modal, Notifier, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import useTripTypes, { useUpdateTripType } from "../../common/useTripTypes";
import SearchBox from "../../components/SearchBox";
import NewTripTypeForm from "./components/NewTripTypeForm";
import TripTypesTable from "./components/TripTypesTable";
import { Wrapper } from "./styledComponents";

const TripTypesPage = ({ history }) => {
  const [searchWord, setSearch] = useState("");
  const [isAddNewTripType, setShowAddNewTripType] = useState(false);
  const [showStatusDialog, setShowStatusDialog] = useState(null);
  const { error, loading, tripTypes, tripTypeField, tripTypeCategories } = useTripTypes();

  const { mutationRequest: updateTripType, loading: loadingUpdateTripType } = useUpdateTripType(
    tripTypeField?.ID,
  );

  const handleSearch = (searchValue) => {
    setSearch(searchValue);
  };
  const handleEnterClick = (e) => e.key === "Enter" && e.preventDefault();
  const handleAddTripTypeClick = () => {
    setShowAddNewTripType(true);
  };

  const changeStatus = async (tripType) => {
    try {
      await updateTripType(
        {
          ...tripType,
          isDeleted: !tripType.isDeleted,
        },
        tripType.ID,
      );

      Notifier.notification({
        type: "success",
        message: "Changes saved",
        description: `Trip type have been ${
          showStatusDialog?.isDeleted ? "activated" : "deactivated"
        }.`,
      });

      setShowStatusDialog(null);
    } catch (e) {
      console.warn(e);
      Notifier.notification({
        type: "error",
        message: "Changes saved",
        description: `Trip type have not been ${
          showStatusDialog?.isDeleted ? "activated" : "deactivated"
        }.`,
      });
    }
  };

  const closeForm = useCallback(() => setShowAddNewTripType(false), [setShowAddNewTripType]);

  const getStatusModal = () => (
    <Modal
      visible={!!showStatusDialog}
      title={`${showStatusDialog?.isDeleted ? "Activate" : "Deactivate"} trip type?`}
      okText={showStatusDialog?.isDeleted ? "Activate" : "Deactivate"}
      onOk={() => changeStatus(showStatusDialog)}
      okButtonProps={{
        loading: loadingUpdateTripType,
        type: "quaternary",
        "data-testid": "ok-status-modal",
        style: {
          color: showStatusDialog?.isDeleted ? Colors.success_green : Colors.danger_red,
          backgroundColor: Colors.lunar_gray,
        },
      }}
      onCancel={() => setShowStatusDialog(null)}
      cancelButtonProps={{
        type: "quaternary",
        "data-testid": "cancel-status-modal",
        style: {
          color: Colors.midnight,
          backgroundColor: Colors.lunar_gray,
        },
      }}
    >
      {`Are you sure that you want to ${
        showStatusDialog?.isDeleted ? "activate" : "deactivate"
      } this trip type?`}
    </Modal>
  );

  return (
    <Wrapper>
      <Wrapper.Title>Trip Types</Wrapper.Title>
      <Spin spinning={loading}>
        <Wrapper.SearchBlock>
          <SearchBox
            value={searchWord}
            onSearch={handleSearch}
            onKeyPress={handleEnterClick}
            iconOption="suffix"
            data-testid="search-box"
          />
        </Wrapper.SearchBlock>
        <Wrapper.AddItemBlock>
          <Button
            id="add-trip-type-btn"
            data-testid="add-trip-type-btn"
            type="quaternary"
            icon="plus"
            onClick={handleAddTripTypeClick}
            disabled={isAddNewTripType}
          >
            Add trip type
          </Button>
        </Wrapper.AddItemBlock>
        <Wrapper.TableBlock>
          <TripTypesTable
            data={tripTypes}
            error={error}
            loading={loading}
            history={history}
            fieldID={tripTypeField?.ID}
            searchWord={searchWord}
            onActivate={setShowStatusDialog}
            onDeactivate={setShowStatusDialog}
            categoriesList={tripTypeCategories}
          />
        </Wrapper.TableBlock>
        <Wrapper.ItemFormBlock>
          {isAddNewTripType ? (
            <NewTripTypeForm
              tripTypes={tripTypes}
              closeForm={closeForm}
              fieldID={tripTypeField?.ID}
              categoriesList={tripTypeCategories}
            />
          ) : null}
        </Wrapper.ItemFormBlock>
      </Spin>
      {getStatusModal()}
    </Wrapper>
  );
};

TripTypesPage.propTypes = {
  history: PropTypes.object,
};

export default withAuthUser(TripTypesPage);
