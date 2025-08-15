import PropTypes from "prop-types";

import { Icon, Tooltip } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const getUndeliverableTooltipText = (undeliverableReason) => {
  switch (undeliverableReason) {
    case "manual":
      return 'This user’s email status is undeliverable. To change the emails status to “deliverable” toggle their email status to "Emails will be sent to this user".';
    case "bounce":
      return "This user’s email address is invalid and undeliverable. Please verify that this user’s email address is correct.";
    default:
      return 'This user’s email status is undeliverable. To change the emails status to “deliverable” toggle their email status to "Emails will be sent to this user".';
  }
};

const UndeliverableTooltip = ({ undeliverableReason }) => (
  <Tooltip style={{ maxWidth: "400px" }} title={getUndeliverableTooltipText(undeliverableReason)}>
    <Icon
      style={{
        color: Colors.danger_red,
        marginLeft: "0.4rem",
      }}
      role="alert"
      type="exclamation-circle"
      theme="filled"
    />
  </Tooltip>
);

UndeliverableTooltip.propTypes = {
  undeliverableReason: PropTypes.string,
};

export default UndeliverableTooltip;
