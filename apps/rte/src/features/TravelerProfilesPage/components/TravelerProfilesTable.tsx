import { useMediaQuery } from "react-responsive";

import { Avatar } from "@core/ui-legacy";

import type { ISorter } from "..";
import { MQBreakPoints } from "../../../common/core-refactor/MQBreakPoints";
import Table, {
  type ColumnProps,
  type Pagination,
  type PaginationParams,
} from "../../../components/Table";
import type { TravelProfileRecord } from "../types";
import { CellStyled, FullName, WrapperElement } from "./styledComponents";

const TRAVELER_PROFILES_TABLE = "travelerProfilesTable";

const { TABLET_LANDSCAPE } = MQBreakPoints;

type componentPropTypes = {
  handleViewUser: (id: string) => void;
  paginationParams: PaginationParams;
  sortChange: (pagination: Pagination, filter: any, sortOrder: ISorter) => Promise<void>;
  sorter: ISorter;
  travelerProfiles: TravelProfileRecord[];
};

const TravelerProfilesTable = ({
  travelerProfiles,
  sorter,
  sortChange,
  paginationParams,
  handleViewUser,
}: componentPropTypes) => {
  const columns = (isMobile: boolean): ColumnProps<any>[] => [
    {
      title: "User",
      dataIndex: "fullName",
      key: "fullName",
      className: "wrap-text",
      width: "45%",
      render: (val, rec) => {
        return (
          <CellStyled>
            <Avatar
              name={rec.fullName}
              value={rec.fullName}
              userColor={rec.avatarBackgroundColor}
              label={<FullName>{rec.fullName}</FullName>}
              userID={rec.ID}
              styleAvatar={{
                display: isMobile ? "none" : "inline-block",
              }}
              data-testid="traveler-profile-link"
              onClick={() => handleViewUser(rec.ID)}
            />
          </CellStyled>
        );
      },
      sorter: true,
      sortOrder: sorter?.columnKey === "fullName" && sorter.order,
      sortDirections: ["ascend", "descend", "ascend"],
    },
    {
      title: "Cost center",
      dataIndex: "defaultCostCenter.name",
      key: "costCenter",
      className: "wrap-text",
      render: (val, rec) => {
        return (
          <CellStyled>
            <WrapperElement onClick={() => handleViewUser(rec.ID)}>
              {val || "Unassigned"}
            </WrapperElement>
          </CellStyled>
        );
      },
    },
  ];

  const isMobile = useMediaQuery({ query: TABLET_LANDSCAPE.query });

  return (
    <Table
      id={TRAVELER_PROFILES_TABLE}
      data-testid={TRAVELER_PROFILES_TABLE}
      dataSource={travelerProfiles}
      columns={columns(isMobile)}
      rowKey="ID"
      emptyStateParams={{ description: "No traveler profiles yet" }}
      onChange={sortChange}
      paginationParams={paginationParams}
    />
  );
};

export default TravelerProfilesTable;
