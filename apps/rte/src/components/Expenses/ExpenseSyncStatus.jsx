import { get } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Icon, Tag, Tooltip } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import useConnectedERPConnector from "../../common/useConnectedERPConnector";

const TagStyled = sansProps(styled, { textcolor: true })(Tag)`
  && {
    border-radius: 2px;
    color: ${({ textcolor }) => textcolor};
    font-size: 0.5rem;
    font-weight: 500;
    letter-spacing: 0;
    line-height: 0.875rem;
    margin-right: 0;
    margin-bottom: 0;
    padding: 0 0.25rem;
    text-transform: uppercase;
  }
`;

const IconStyled = styled(Icon)`
  vertical-align: 1px !important;
`;

const ExpenseSyncStatus = ({ exportStatus, withSplits }) => {
  const { connectedErpConnector } = useConnectedERPConnector();
  const isSynced = get(exportStatus, "status") === "success";
  const errors = get(exportStatus, "errors", []);

  const getTooltipText = () => {
    const shortName = get(connectedErpConnector, "shortName", "the ERP");
    const errorMessage = errors.join();

    if (!withSplits) {
      return (
        errorMessage ||
        `Oh no! Something went wrong and 
      this expense has not been synced with ${shortName}.`
      );
    }

    return `Oh no! Something went wrong and one or more 
    of these splits were not synced with ${shortName}.`;
  };

  const ExpenseSyncStatusTag = (
    <TagStyled
      // icon prop is available with antd 4.X only
      color={isSynced ? Colors.lunar_gray : Colors.danger_red}
      textcolor={isSynced ? Colors.monumental : Colors.white}
    >
      {isSynced ? (
        <>
          <IconStyled type="check" /> Synced
        </>
      ) : (
        "Sync Error"
      )}
    </TagStyled>
  );

  if (!isSynced) {
    return (
      <Tooltip
        placement="bottomRight"
        title={getTooltipText()}
        getPopupContainer={(trigger) => trigger.parentNode}
      >
        {ExpenseSyncStatusTag}
      </Tooltip>
    );
  }

  return ExpenseSyncStatusTag;
};

ExpenseSyncStatus.propTypes = {
  withSplits: PropTypes.bool.isRequired,
  exportStatus: PropTypes.shape({
    errors: PropTypes.array,
    status: PropTypes.string,
  }).isRequired,
};

export default ExpenseSyncStatus;
