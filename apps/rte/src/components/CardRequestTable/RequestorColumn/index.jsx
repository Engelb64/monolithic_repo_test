import PropTypes from "prop-types";

import { Avatar } from "@core/ui-legacy";

const RequestorColumn = ({ requestor }) => (
  <Avatar
    {...{
      userID: requestor.ID,
      userColor: requestor.avatarBackgroundColor,
      header: requestor.name,
      value: requestor.name,
      name: requestor.name,
      styleName: { fontSize: "0.875rem", fontWeight: 400 },
    }}
  />
);

RequestorColumn.propTypes = {
  requestor: PropTypes.object,
};

export default RequestorColumn;
