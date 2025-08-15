import PropTypes from "prop-types";

import { Checkbox, Notifier, Table } from "@core/ui-legacy";

import { useUpdateTravelDetails } from "../../../common/useTravelDetails";
import { StyledCell } from "./styledComponents";

const TRAVEL_DETAILS_TABLE = "travelDetailsTable";

const TravelDetailsTable = ({ data, isDisable, travelDetailId, lockedFields, refetch }) => {
  const { updateTravelDetails } = useUpdateTravelDetails();

  const onSelect = async (el) => {
    const field = data?.find((f) => f.ID === el.target.id);

    try {
      await updateTravelDetails({
        variables: {
          fieldID: field.referenceID,
          sectionID: travelDetailId,
          input: {
            isRequired: el.target.checked,
          },
        },
      });
      refetch();
    } catch {
      Notifier.notification({
        type: "error",
        message: "Changes save",
        description: `Travel detail have been not changed.`,
      });
    }
  };

  const columns = () => {
    const cols = [
      {
        title: "Require if missing",
        dataIndex: "require",
        key: "require",
        className: "wrap-text",
        defaultSortOrder: "ascend",
        width: "8.5rem",
        render: (_, rec) => (
          <StyledCell>
            <Checkbox
              checked={rec.isRequired}
              onChange={onSelect}
              id={rec.ID}
              data-testid={`${rec.name.toLowerCase()}-checkbox`}
              disabled={isDisable || lockedFields?.includes(rec.referenceID)}
            />
          </StyledCell>
        ),
      },
      {
        title: "Booking detail",
        dataIndex: "booking",
        key: "booking",
        className: "wrap-text",
        defaultSortOrder: "ascend",
        render: (_, rec) => <span data-testid={`${rec.name.toLowerCase()}-name`}>{rec.name}</span>,
      },
    ];

    return cols;
  };

  return (
    <Table
      id={TRAVEL_DETAILS_TABLE}
      data-testid={TRAVEL_DETAILS_TABLE}
      dataSource={data}
      columns={columns()}
      rowKey="ID"
      emptyStateParams={{ description: "No Travel Details yet" }}
    />
  );
};

TravelDetailsTable.propTypes = {
  data: PropTypes.array,
  isDisable: PropTypes.bool,
  travelDetailId: PropTypes.string,
  lockedFields: PropTypes.array,
  refetch: PropTypes.func,
};

export default TravelDetailsTable;
