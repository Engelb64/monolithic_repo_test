import PropTypes from "prop-types";
import styled from "styled-components";
import { generateMedia } from "styled-media-query";

import { Button, Checkbox } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import DropSVGIcon from "../../assets/imgs/drop-csv.svg?react";
import { CSV_MIME_TYPES } from "../../utils/constants";
import { EXPENSE_FIELDS_EDIT, USERS } from "../../utils/routes";
import Dropzone from "../Dropzone";

const media = generateMedia({
  medium: "62.75rem",
});

const InfoContent = styled.p`
  color: ${Colors.midnight};
  font-weight: 350;
`;

const ActionsWrapper = styled.div`
  display: flex;
  justify-content: space-between;
  margin-top: 0.25rem;
  padding-bottom: 1.5rem;

  button:not(:last-child) {
    margin-right: 0.5rem;
  }

  button:first-child {
    display: flex;
    align-items: center;
    margin-right: auto !important;
    margin-left: 0 !important;
    padding-right: 1.2rem;
    min-width: 85%;
  }
`;

const DropWrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
`;

const ChooseFileButton = styled(Button)`
  margin: 0.5rem 0;
`;

const DownloadListItemsButton = sansProps(styled, { visible: true })(Button)`
  visibility: ${({ visible }) => (visible ? "visible" : "hidden")};
  span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  i {
    margin-bottom 0.25rem;
  }
  \ &:not(.ant-btn-background-ghost):not([disabled]) {
    border: 0 !important;
    color: #166fbd !important;
  }

  :disabled {
    border: 0 !important;
    background-color: white;
  }
`;

const DropzoneStyled = sansProps(styled, { loading: true })(Dropzone)`
  ${media.greaterThan("medium")`
    height: 100%;
    max-height: 100%;
    overflow: hidden;
  `};

  & > .ant-spin-nested-loading,
  & > .ant-spin-nested-loading > div {
    height: ${({ loading }) => (loading ? "auto" : "100%")};
    margin: ${({ loading }) => (loading ? "2rem 1.5rem 0" : "inherit")};
`;

const CheckboxStyled = styled(Checkbox)`
  margin: 0 !important;
`;

const ImportOptions = styled.p`
  color: ${Colors.dark_gray};
  font-weight: 375;
  font-size: 12px;
  text-transform: uppercase;
  margin: 0;
`;

const CheckboxesWrapper = styled.div`
  display: flex;
  margin: 2rem 0 1rem 1rem !important;
  flex-direction: column;
  row-gap: 0.5rem;
`;

const SelectCSVFile = ({
  flowTextObject,
  onCancel,
  navigate,
  handleDrop,
  onDropRejected,
  deactivateExistingItems,
  setDeactivateItemsCheckbox,
  deactivateVisibilityRules,
  setDeactivateVisibilityRulesCheckbox,
  disabledDeactivateVisibilityRulesCheckbox,
  handleDownloadFile,
  isDownloadingFile,
  isDropzoneDisabled,
  showVisibilityRulesCheckbox,
  match,
}) => {
  const renderActions = () => (
    <ActionsWrapper>
      <DownloadListItemsButton
        icon="file-text"
        onClick={handleDownloadFile}
        loading={isDownloadingFile}
        visible={!!flowTextObject.downloadBtn}
      >
        {flowTextObject.downloadBtn}
      </DownloadListItemsButton>
      <Button
        id="cancel-csv-dialog-btn"
        key="cancel-csv-dialog-btn"
        data-testid="cancel-csv-dialog-btn"
        type="cancel"
        size="large"
        onClick={onCancel}
      >
        Cancel
      </Button>
    </ActionsWrapper>
  );

  return (
    <>
      <InfoContent>{flowTextObject.subTitle("", handleDownloadFile)}</InfoContent>
      <DropzoneStyled
        onDrop={(accepted) => handleDrop(accepted, navigate)}
        maxSize={25000000}
        onDropRejected={(rejected) => onDropRejected(rejected, navigate)}
        accept={CSV_MIME_TYPES}
        data-testid="csv-import-dropzone"
        disabled={isDropzoneDisabled}
      >
        {({ openFileDialog }) => (
          <>
            <DropWrapper>
              <DropSVGIcon />
              <h3>Drop CSV file to upload</h3>
              or
              <ChooseFileButton
                id="csv-load-choose-btn"
                data-testid="csv-load-choose-btn"
                key="csv-load-choose-btn"
                type="primary"
                size="large"
                onClick={openFileDialog}
                disabled={isDropzoneDisabled}
              >
                Choose file
              </ChooseFileButton>
            </DropWrapper>
            {[USERS].includes(match?.path) ? null : (
              <CheckboxesWrapper>
                {[EXPENSE_FIELDS_EDIT].includes(match?.path) ? (
                  <ImportOptions>import options</ImportOptions>
                ) : null}
                <CheckboxStyled
                  defaultChecked={deactivateExistingItems}
                  onChange={(e) => setDeactivateItemsCheckbox(e.target.checked)}
                >
                  {flowTextObject.deactivateCheckbox}
                </CheckboxStyled>
                {[EXPENSE_FIELDS_EDIT].includes(match?.path) && showVisibilityRulesCheckbox ? (
                  <CheckboxStyled
                    defaultChecked={deactivateVisibilityRules}
                    onChange={(e) => setDeactivateVisibilityRulesCheckbox(e.target.checked)}
                    disabled={disabledDeactivateVisibilityRulesCheckbox}
                  >
                    {flowTextObject.deactivateVisibilityRulesCheckbox}
                  </CheckboxStyled>
                ) : null}
              </CheckboxesWrapper>
            )}
          </>
        )}
      </DropzoneStyled>
      {renderActions()}
    </>
  );
};

SelectCSVFile.propTypes = {
  flowTextObject: PropTypes.object.isRequired,
  match: PropTypes.object,
  deactivateExistingItems: PropTypes.bool,
  setDeactivateItemsCheckbox: PropTypes.func,
  deactivateVisibilityRules: PropTypes.bool,
  setDeactivateVisibilityRulesCheckbox: PropTypes.func,
  disabledDeactivateVisibilityRulesCheckbox: PropTypes.bool,
  navigate: PropTypes.func,
  handleDrop: PropTypes.func,
  onDropRejected: PropTypes.func,
  onCancel: PropTypes.func,
  handleDownloadFile: PropTypes.func,
  isDownloadingFile: PropTypes.bool,
  isDropzoneDisabled: PropTypes.bool,
  showVisibilityRulesCheckbox: PropTypes.bool,
};

export default SelectCSVFile;
