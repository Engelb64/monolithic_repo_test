import { get, isEmpty } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Avatar, Heading, Icon, Tooltip } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { ApproverStatus, getApproversList } from "../../utils/expense";

const Wrapper = styled.div`
  display: flex;
  overflow-x: auto;
  padding: 20px 0;
`;

const ApproverItem = styled.div`
  margin-right: 2.5rem;
  flex-shrink: 0;
`;

const ApprovedTag = styled.span`
  color: ${Colors.success_green};
`;

const DeniedTag = styled.span`
  color: ${Colors.danger_red};
`;

const NoApproverSelected = styled.div`
  font-style: italic;
  font-weight: normal;
  font-size: 0.875rem;
  color: ${Colors.midnight};
  padding: 20px 0;
`;

const ApproversList = ({ approvers, currentApprover, approvedBy, rejectedBy }) => {
  const singleApproverId = get(currentApprover, "user.ID", null);
  const singleApproverFullName = get(currentApprover, "user.fullName", null);
  const singleApproverAvatar = get(currentApprover, "user.avatarBackgroundColor", null);

  const hasApprover = !!singleApproverId || (approvers && approvers.length > 0);
  const isSingleApprover = hasApprover && (!approvers || approvers.length === 0);

  const approversToDisplay = getApproversList(
    isSingleApprover
      ? [
          {
            userID: singleApproverId,
            userFullName: singleApproverFullName,
            avatarBackgroundColor: singleApproverAvatar,
          },
        ]
      : approvers || [],
    approvedBy,
    rejectedBy,
  );
  if (!approversToDisplay) return null;

  const tooltipOverlayStyle = {
    overflowWrap: "break-word",
    wordWrap: "break-word",
  };

  const renderStatus = (status) => {
    switch (status) {
      case ApproverStatus.PendingApproval:
      case ApproverStatus.Conditional:
        return "Pending approval";
      case ApproverStatus.Skipped:
        return "Skipped";
      case ApproverStatus.Approved:
        return <ApprovedTag>Approved</ApprovedTag>;
      case ApproverStatus.Rejected:
        return <DeniedTag>Denied</DeniedTag>;
      default:
        return null;
    }
  };

  return (
    <>
      <Heading as="h4">Approval</Heading>
      {isEmpty(approversToDisplay) ? (
        <NoApproverSelected>
          No approver selected.{" "}
          <Tooltip
            overlayStyle={tooltipOverlayStyle}
            title="When no default approver is selected for a user, Center routes expenses to a Finance Manager."
            placement="topRight"
          >
            <Icon type="question-circle" />
          </Tooltip>
        </NoApproverSelected>
      ) : (
        <Wrapper data-testid="approvers-list">
          {approversToDisplay.map(({ userID, userFullName, status, avatarBackgroundColor }) => (
            <ApproverItem data-testid="avatar-approver" key={`${userID}|${status}`}>
              <Avatar
                name={userFullName}
                header={userFullName}
                userID={userID}
                userColor={avatarBackgroundColor}
                label={renderStatus(status)}
                styleAvatar={{
                  color: Colors.white,
                  fontSize: "0.875rem",
                }}
                styleHeader={{
                  fontSize: "0.75rem",
                }}
                styleLabel={{
                  fontSize: "1rem",
                  fontWeight: "400",
                  color: Colors.monumental,
                }}
                styleName={{ fontWeight: 400 }}
              />
            </ApproverItem>
          ))}
        </Wrapper>
      )}
    </>
  );
};

ApproversList.propTypes = {
  approvers: PropTypes.array,
  currentApprover: PropTypes.object,
  approvedBy: PropTypes.object,
  rejectedBy: PropTypes.object,
};

export default ApproversList;
