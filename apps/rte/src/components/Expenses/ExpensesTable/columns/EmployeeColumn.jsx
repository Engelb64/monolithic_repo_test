import { memo, useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import Highlighter from "react-highlight-words";

import { Avatar, Popover } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import CheckNo from "../../../../assets/imgs/check-no.svg?react";
import CheckYes from "../../../../assets/imgs/check-yes.svg?react";
import { GLOBAL_POLICY_RUN, SYNTHETIC_USER_ID } from "../../../../utils/constants";

export const EmployeeColumn = memo(
  ({
    isMobile,
    val,
    userID,
    avatarBackgroundColor,
    currentApprover,
    approvers,
    renderView,
    approvedBy,
    rejectedBy,
    labelid,
    searchValues,
  }) => {
    const [approversList, setApproversList] = useState(approvers || []);
    const [currentApprovalUser, setCurrentApprovalUser] = useState(currentApprover);

    const isAllsApproved = useMemo(
      () =>
        approversList.filter((approver) => approver.status === "approved").length ===
        approversList.length,
      [approversList],
    );

    const isAllApproverWithCondition = useMemo(() => {
      const approverWithCondiitionLength = approversList?.filter(
        (a) => a.status === "conditional",
      )?.length;

      return approversList.length && approverWithCondiitionLength === approversList.length;
    }, [approversList]);

    const setApprovedByOrRejectedByToApprovalChain = (approvers, approvedByOrRejectedByUser) => {
      const chain = [...approvers];
      const index = chain.findIndex((a) => a.userID === approvedByOrRejectedByUser.userID);
      if (index === -1) {
        chain.push(approvedByOrRejectedByUser);
        return chain;
      }

      chain.splice(index, 1, approvedByOrRejectedByUser);
      return chain;
    };

    useEffect(
      () => {
        // adding user from approvedBy or rejectedBy to the approval chain
        if (approvedBy) {
          setApproversList(
            setApprovedByOrRejectedByToApprovalChain(approversList, {
              status: "approved",
              userFullName: [SYNTHETIC_USER_ID, GLOBAL_POLICY_RUN].includes(approvedBy.userID)
                ? "Auto-Approved"
                : approvedBy.fullName,
              userID: approvedBy.userID,
            }),
          );
          setCurrentApprovalUser(approvedBy);
        }

        if (rejectedBy) {
          setApproversList(
            setApprovedByOrRejectedByToApprovalChain(approversList, {
              status: "rejected",
              userFullName: rejectedBy.fullName,
              userID: rejectedBy.userID,
            }),
          );
          setCurrentApprovalUser(rejectedBy);
        }

        if (isAllsApproved && approversList.length) {
          const lastApprover = approversList.at(-1);
          setCurrentApprovalUser({
            ID: lastApprover.userID,
            fullName: lastApprover.userFullName,
          });
        }

        if (isAllApproverWithCondition) {
          // updating status to first user in the approval chain, if all approvers have the condition status.
          setCurrentApprovalUser({
            ID: approversList[0].userID,
            fullName: approversList[0].userFullName,
          });
          setApproversList(
            approversList.map((a, index) => (index === 0 ? { ...a, status: "pending" } : a)),
          );
        }

        if (!approvedBy && !rejectedBy && !isAllsApproved && !isAllApproverWithCondition) {
          const user = approversList.find((approver) => approver.status === "rejected");
          if (user) {
            setCurrentApprovalUser({
              ID: user.userID,
              fullName: user.userFullName,
            });
          }
        }
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [approvedBy, rejectedBy, isAllsApproved, isAllApproverWithCondition],
    );

    const getApproverFullName = (approver, index) => {
      if (approver.status === "approved") {
        return (
          <div>
            <div>
              <CheckYes role="img" />
            </div>
            {approver.userFullName}
          </div>
        );
      }

      if (approver.status === "pending") {
        return <div>{`${index + 1}. ${approver.userFullName} (pending)`}</div>;
      }

      if (approver.status === "skipped") {
        return <div>{`${index + 1}. ${approver.userFullName} (Skipped)`}</div>;
      }

      if (approver.status === "rejected") {
        return (
          <div>
            <div>
              <CheckNo role="img" />
            </div>
            {approver.userFullName}
          </div>
        );
      }

      return <div>{`${index + 1}. ${approver.userFullName}`}</div>;
    };

    const content = (
      <ul className="ant-popover-inner-content__ul">
        {approversList?.map((approver, index) => (
          <li
            className={`ant-popover-inner-content__ul__li ${approver.status}`}
            key={approver.userID}
            data-testid="approver-element"
          >
            {getApproverFullName(approver, index)}
          </li>
        ))}
      </ul>
    );

    const getCurrentApproverFullName = (currentApproval) => {
      if (!currentApproval) {
        return "Approvers";
      }
      if ([SYNTHETIC_USER_ID, GLOBAL_POLICY_RUN].includes(currentApproval.userID)) {
        return "Auto Approved";
      }
      return (
        <>
          Approver:{" "}
          <Highlighter
            {...{
              searchWords: searchValues,
              autoEscape: true,
              textToHighlight: currentApprovalUser?.fullName,
              highlightStyle: {
                backgroundColor: Colors.highlight_yellow,
                color: Colors.monumental,
                padding: 0,
              },
            }}
          />
        </>
      );
    };

    if (renderView === "hub" && !approversList?.length) {
      return (
        <Avatar
          header={val}
          name={val}
          value={val}
          userID={userID}
          userColor={avatarBackgroundColor}
          label={<div>No approver selected</div>}
          ellipsis={{ lines: 1 }}
          styleName={{ fontSize: "0.875rem", fontWeight: 400 }}
          styleAvatar={{
            display: isMobile ? "none" : "inline-block",
          }}
          styleLabel={{
            color: Colors.monumental,
          }}
          labelid={labelid}
        />
      );
    }

    if (renderView === "hub") {
      return (
        <Avatar
          header={val}
          name={val}
          value={val}
          userID={userID}
          userColor={avatarBackgroundColor}
          label={
            <Popover
              title="Approval Chain"
              content={content}
              overlayClassName="popover-wrapper"
              data-testid="approvers-popover"
              placement="topLeft"
              getPopupContainer={() => document.getElementById(labelid)}
            >
              <div
                data-testid="approvers-label"
                onClick={(event) => event.stopPropagation()}
                aria-hidden="true"
              >
                {getCurrentApproverFullName(currentApprovalUser)}
              </div>
            </Popover>
          }
          ellipsis={{ lines: 1 }}
          styleName={{ fontSize: "0.875rem", fontWeight: 400 }}
          styleAvatar={{
            display: isMobile ? "none" : "inline-block",
          }}
          styleLabel={{
            color: Colors.monumental,
          }}
          labelid={labelid}
        />
      );
    }

    return (
      <Avatar
        name={val}
        value={val}
        label={<div>{val}</div>}
        userID={userID}
        userColor={avatarBackgroundColor}
        ellipsis={{ lines: 1 }}
        styleName={{ fontSize: "0.875rem", fontWeight: 400 }}
        styleAvatar={{
          display: isMobile ? "none" : "inline-block",
        }}
        styleLabel={{
          color: Colors.monumental,
        }}
        labelid={labelid}
      />
    );
  },
);

EmployeeColumn.defaultProps = {
  searchValues: [],
};

EmployeeColumn.propTypes = {
  isMobile: PropTypes.bool,
  val: PropTypes.string,
  userID: PropTypes.string,
  avatarBackgroundColor: PropTypes.string,
  renderView: PropTypes.string,
  approvers: PropTypes.array,
  searchValues: PropTypes.array,
  currentApprover: PropTypes.object,
  approvedBy: PropTypes.object,
  rejectedBy: PropTypes.object,
  labelid: PropTypes.string,
};
