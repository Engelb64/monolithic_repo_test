import { useEffect, useRef, useState } from "react";
import gql from "graphql-tag";
import { get } from "lodash";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import { useRouteMatch } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Icon } from "@core/ui";

import InfoIcon from "../../../assets/imgs/info-blue.svg?react";
import Link from "../../../components/Link";
import * as Routes from "../../../utils/routes";
import { parseIfJSON } from "../../../utils/rules";
import { useTimeRestricted } from "../../../utils/useTimeRestricted";

const GET_SECTION_FIELDS = gql`
  query sections {
    sections {
      fields {
        property
        decorations
      }
    }
  }
`;

const POLL_INTERVAL = 5 * 60 * 1000; // 5 minutes

const ReimbursementRateStatusCheck = ({ children }) => {
  const [isHidden, setIsHidden] = useState(false);

  const { data, loading, error, refetch, stopPolling } = useQuery(GET_SECTION_FIELDS, {
    fetchPolicy: "network-only",
    pollInterval: POLL_INTERVAL,
  });

  const matchUrl = !!useRouteMatch({ path: Routes.EXPENSE_FORMS, exact: true });
  const prevMatchUrl = useRef(true);

  useEffect(() => {
    const doRefetch = async () => {
      await refetch();
    };
    if (!prevMatchUrl.current && matchUrl) {
      doRefetch();
    }
    prevMatchUrl.current = matchUrl;
  }, [matchUrl, refetch]);

  useEffect(() => {
    if (data?.sections?.length > 0) {
      const reimbursementRateField = data.sections
        .flatMap((section) => section.fields)
        .find((field) => field?.property?.includes("reimbursementRate"));
      try {
        const decorations = JSON.parse(reimbursementRateField?.decorations);
        const defaultValue = parseIfJSON(get(decorations, "defaultValue", null));
        if (defaultValue) {
          stopPolling();
          setIsHidden(true);
        }
      } catch {
        /* Ignore catch */
      }
    }
  }, [data, stopPolling]);

  if (isHidden || (loading && !data) || error) {
    return null;
  }
  return <>{children}</>;
};

const getDismissedKey = (userID) => `${userID}-reimbursementBanner-dismissed`;

export const ReimbursementRateResetBanner = ({ startDate, endDate, userRoles, userID }) => {
  const isWithinTimeRange = useTimeRestricted({
    startDate: new Date(startDate),
    endDate: new Date(endDate),
  });
  const initialDismissedValue = sessionStorage.getItem(getDismissedKey(userID)) === "true";
  const [isDismissed, setIsDismissed] = useState(initialDismissedValue);

  const shouldShow = isWithinTimeRange && !isDismissed && userRoles?.indexOf(RoleCode.FM) >= 0;
  if (!shouldShow) return null;

  const handleCloseClick = () => {
    setIsDismissed(true);
    sessionStorage.setItem(getDismissedKey(userID), "true");
  };
  return (
    <ReimbursementRateStatusCheck>
      <div className="flex w-full items-center bg-accent-400 px-4 py-3">
        <InfoIcon className="inline-flex size-6 shrink-0 items-center justify-center" />
        <div className="mx-4 min-w-0 flex-1">
          <div className="max-w-[1100px] px-4 text-text-500">
            <div className="font-bold">
              As of January 1, 2026, your mileage reimbursement rate has been reset to $0 per mile.
            </div>
            Please update your organization’s mileage reimbursement rate for 2026. Center will no
            longer update or provide guidance on the mileage reimbursement rate. For more
            information, please refer to your inbox for a communication with the subject line
            “Mileage Reimbursement Rate Reset”.&nbsp;
            <Link id="reimbursement-edit" to={Routes.EXPENSE_FORMS} arrowDirection="right">
              Update now
            </Link>
          </div>
        </div>
        <button
          type="button"
          onClick={handleCloseClick}
          aria-label="Close Mileage Reimbursement Rate reset banner"
          className="inline-flex shrink-0 cursor-pointer items-center justify-center border-none bg-transparent"
        >
          <Icon color="text-500" name="X" size="medium" />
        </button>
      </div>
    </ReimbursementRateStatusCheck>
  );
};

ReimbursementRateResetBanner.propTypes = {
  userRoles: PropTypes.array,
  userID: PropTypes.string,
  startDate: PropTypes.string,
  endDate: PropTypes.string,
};
