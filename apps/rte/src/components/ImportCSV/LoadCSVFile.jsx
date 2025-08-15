import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Button, Icon, Progress, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const ProgressContainer = styled.div`
  width: 100%;
  height: 15.5rem;
  margin-top: 0.5rem;
  display: flex;
  align-items: center;
  flex-direction: row;
  border: 1px dashed ${Colors.placeholder_gray};
`;

const ProgressWrapper = styled.div`
  width: 90%;
  padding: 0 1.25rem;
  margin: 1.5rem 0;
  display: flex;
  align-items: flex-start;
  flex-direction: column;
`;

const FileNameWrapper = styled.div`
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.875rem;
  color: ${Colors.midnight};
  margin-bottom: 0;
  height: 1.7rem;
`;

const ProgressText = styled.p`
  font-size: 0.75rem;
  color: ${Colors.monumental};
  margin-bottom: 0;
`;

const ActionsWrapper = styled.div`
  display: flex;
  justify-content: flex-end;
  padding: 1.5rem 0;
`;

const CancelIcon = styled(Icon)`
  cursor: pointer;
`;

const DropSVGLargeIcon = styled(Icon)`
  margin-left: 1rem;
  font-size: 3.25rem;
  color: ${Colors.placeholder_gray};
`;

const LoadCSVFile = ({
  fileName,
  onCancel,
  progress,
  nextStep,
  navigate,
  setFileName,
  onCancelJob,
}) => {
  const [isCancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (progress === 100) {
      nextStep();
    }
  }, [progress, nextStep]);

  const onRemoveFile = async () => {
    setCancelling(true);
    await onCancelJob();
    setFileName(null);
    setCancelling(false);
    navigate(0);
  };

  return (
    <>
      <ProgressContainer>
        <DropSVGLargeIcon type="file" />
        <ProgressWrapper>
          <FileNameWrapper>
            {fileName}
            {isCancelling ? <Spin /> : <CancelIcon onClick={onRemoveFile} type="close" />}
          </FileNameWrapper>
          <Progress
            id="sync-progress"
            percent={progress}
            status="active"
            showInfo={false}
            strokeColor={`${Colors.link_blue}`}
          />
          <ProgressText>Uploading</ProgressText>
        </ProgressWrapper>
      </ProgressContainer>
      <ActionsWrapper>
        <Button
          id="cancel-csv-dialog-btn"
          key="cancel-csv-dialog-btn"
          type="cancel"
          size="large"
          onClick={onCancel}
        >
          Cancel
        </Button>
      </ActionsWrapper>
    </>
  );
};

LoadCSVFile.propTypes = {
  fileName: PropTypes.string,
  onCancel: PropTypes.func,
  progress: PropTypes.number,
  nextStep: PropTypes.func,
  navigate: PropTypes.func,
  setFileName: PropTypes.func,
  onCancelJob: PropTypes.func,
};

export default LoadCSVFile;
