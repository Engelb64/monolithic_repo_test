import { useContext, useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Button, FormattedNumber, Wizard } from "@core/ui-legacy";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import useAsyncJobs from "../../../common/useAsyncJobs";
import ComponentError from "../../../components/ComponentError";
import ReadOnlyField from "../../../components/ReadOnlyField";
import { ASYNC_JOB, ASYNC_JOB_STATUS } from "../../../utils/asyncJobs";

const { DialogFooter } = Wizard;

const DialogFooterStyled = styled(DialogFooter)`
  li:first-child {
    margin-right: auto !important;
  }
`;

const IntegrationSyncReview = ({
  data,
  erpType,
  erpName,
  hidePostingDate,
  previousStep,
  onClose,
}) => {
  const { toggles } = useContext(AuthUserContext);
  const { erpChangeList, postingDate } = data;
  const [, upsertAsyncJob] = useAsyncJobs();
  const [isLoading, setIsLoading] = useState(false);

  const handleSync = async () => {
    if (!erpChangeList.changeSets || erpChangeList.changeSets.length === 0) {
      onClose();
      return;
    }

    setIsLoading(true);
    await upsertAsyncJob({
      jobType: ASYNC_JOB.ExpenseERPExport,
      message: `Exporting to ${erpName}`,
      variables: {
        input: {
          operationType: ASYNC_JOB.ExpenseERPExport,
          operations: erpChangeList.changeSets.map((operation) =>
            JSON.stringify({
              expenseID: operation.expenseID,
              errors: operation.errors,
              changes: operation.changes.map((change) => ({
                target: change.target,
                entityType: change.entityType,
                data: JSON.parse(change.data),
              })),
            }),
          ),
        },
      },
    });

    setIsLoading(false);
    onClose();
  };

  const styleLabel = {
    fontWeight: "normal !important",
    fontSize: "1.75rem !important",
  };

  const styleText = {
    lineHeight: "2.25rem",
    fontSize: "1.75rem",
  };

  if (!erpChangeList) {
    return <ComponentError bordered={false} size="large" />;
  }

  return (
    <>
      <ReadOnlyField
        styleLabel={styleLabel}
        styleText={styleText}
        label="Amount"
        text={<FormattedNumber value={erpChangeList.total || 0} />}
      />
      {hidePostingDate || (
        <ReadOnlyField
          styleLabel={styleLabel}
          styleText={styleText}
          label="Posting date"
          text={postingDate.format("MMM DD, YYYY")}
        />
      )}
      <p>
        Expenses totaling <FormattedNumber value={erpChangeList.total || 0} /> will be synced with{" "}
        {erpName}
        {hidePostingDate || ` for the ${postingDate.format("MMMM")} posting period`}.
      </p>
      <DialogFooterStyled
        items={[
          <Button
            id="integraton-sync-review-cancel-btn"
            key="cancel-btn"
            type="link"
            onClick={onClose}
          >
            Cancel
          </Button>,
          <Button
            id="integration-sync-review-prev-btn"
            key="prev-btn"
            onClick={() => {
              previousStep(data);
            }}
          >
            Back
          </Button>,
          <Button
            id="integration-sync-next-btn"
            key="next-btn"
            type="primary"
            onClick={handleSync}
            loading={isLoading}
          >
            Sync with {erpName}
          </Button>,
        ]}
      />
    </>
  );
};

IntegrationSyncReview.propTypes = {
  data: PropTypes.shape({
    postingDate: PropTypes.any.isRequired,
    syncRange: PropTypes.array,
    erpChangeList: PropTypes.shape({
      total: PropTypes.number,
      changeSets: PropTypes.array.isRequired,
    }).isRequired,
  }),
  erpType: PropTypes.string,
  erpName: PropTypes.string,
  hidePostingDate: PropTypes.bool,
  onClose: PropTypes.func,
  previousStep: PropTypes.func,
};

export default IntegrationSyncReview;
