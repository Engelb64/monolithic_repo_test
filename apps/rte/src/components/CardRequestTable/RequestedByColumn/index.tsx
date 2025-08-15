import { Avatar } from "@core/ui-legacy";

import { RequestedByText } from "./styles";

type RequestedByColumnProps = {
  requestedFor: {
    ID: string;
    avatarBackgroundColor: string;
    name: string;
  };
  requestor: {
    name: string;
  };
};

const RequestedByColumn = ({ requestedFor, requestor }: RequestedByColumnProps) => (
  <Avatar
    {...{
      userID: requestedFor.ID,
      userColor: requestedFor.avatarBackgroundColor,
      header: requestedFor.name,
      value: requestedFor.name,
      name: requestedFor.name,
      label: <RequestedByText>Requested by: {requestor.name}</RequestedByText>,
    }}
  />
);

export default RequestedByColumn;
