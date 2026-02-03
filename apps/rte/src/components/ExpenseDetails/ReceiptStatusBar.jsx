import { memo } from "react";
import { kebabCase } from "lodash";
import PropTypes from "prop-types";
import styled, { css } from "styled-components";
import { generateMedia } from "styled-media-query";

import { Dropdown, Heading, Icon, Menu } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import { getIsPDF } from "../../utils";
import { ROTATIONS } from "../Receipt/ReceiptImg";
import ReceiptsBinButton from "../ReceiptsBinPanel/ReceiptsBinButton";
import SimpleButton from "../SimpleButton";

const { MOBILE } = MQBreakPoints;

const media = generateMedia({
  medium: `${MOBILE.maxWidth}px`,
});

const StyledMenuItem = styled(Menu.Item)`
  padding: 0;
`;

const buttonStyle = css`
  padding: 5px 12px;
  width: 100%;
  text-align: left;
`;

const StyledSimpleButton = styled(SimpleButton)(...buttonStyle.toString());

const StyledReceiptsBinButton = styled(ReceiptsBinButton)(...buttonStyle.toString());

const CarouselHeader = styled.div`
  display: none;
  ${media.greaterThan("medium")`
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  `};
`;

const CarouselHeaderTopLabel = styled(Heading)`
  flex: 1;
`;

const ReceiptAffidavitSpan = styled.span`
  flex-basis: 100%;
`;

const RotateLeftSVG = () => (
  <svg
    viewBox="64 64 896 896"
    focusable="false"
    className=""
    data-icon="rotate-left"
    width="1em"
    height="1em"
    fill="currentColor"
    aria-hidden="true"
  >
    <defs>
      <style />
    </defs>
    <path d="M672 418H144c-17.7 0-32 14.3-32 32v414c0 17.7 14.3 32 32 32h528c17.7 0 32-14.3 32-32V450c0-17.7-14.3-32-32-32zm-44 402H188V494h440v326z" />
    <path d="M819.3 328.5c-78.8-100.7-196-153.6-314.6-154.2l-.2-64c0-6.5-7.6-10.1-12.6-6.1l-128 101c-4 3.1-3.9 9.1 0 12.3L492 318.6c5.1 4 12.7.4 12.6-6.1v-63.9c12.9.1 25.9.9 38.8 2.5 42.1 5.2 82.1 18.2 119 38.7 38.1 21.2 71.2 49.7 98.4 84.3 27.1 34.7 46.7 73.7 58.1 115.8a325.95 325.95 0 016.5 140.9h74.9c14.8-103.6-11.3-213-81-302.3z" />
  </svg>
);

const LoadingIconSmall = styled(Icon)`
  margin: auto auto auto 1rem;
`;

const TitleMessage = styled.span`
  font-size: 1rem;
  margin-left: 0.5rem;
  line-height: 1.5rem;
`;

const ErrorMessage = styled.span`
  color: ${Colors.danger_red};
  margin-left: 0.5rem;
  line-height: 1.5rem;
  font-size: 1rem;
  font-weight: 300;
`;

const SlideCounter = styled(TitleMessage)`
  font-size: 0.875rem;
  font-weight: normal;
  color: ${Colors.monumental};
`;

const IconStyled = styled(Icon)`
  font-size: 1.125rem;
  vertical-align: 0 !important;
  width: 2.5rem;
  height: 2.5rem;
  background-color: ${Colors.bg_gray};
  line-height: 2.5rem !important;
  border-radius: 50%;
  margin-left: 1rem;
`;

const RotateLeftIcon = styled(IconStyled)`
  position: relative;

  & svg {
    position: absolute;
    left: 0.8125rem;
    bottom: 0.875rem;
  }
`;

const StatusBarActionsWrapper = styled.div`
  display: flex;
  user-select: none;
`;

const ReceiptStatusBar = ({
  receiptAffidavitAvailable,
  uploadingReceipt,
  openFileDialog,
  canEdit,
  onReceiptAffidavit,
  receiptRequired,
  orientations,
  setOrientations,
  currentReceipts,
  receiptLoading,
  unsortedReceipts,
  toggleShowDeleteDetachModal,
  refetch,
  isReceiptValidationError,
  hasReceipts,
}) => {
  const { activeIndex, receipts } = currentReceipts;
  const activeReceipt =
    activeIndex === null ? { fileID: "none", URI: "none" } : receipts[activeIndex]; // This is a fallback to when we delete the last receipts from the carousel and we still have the dialog open

  const dataReady = !receiptLoading && !!unsortedReceipts;

  const handleRotateLeft = async () => {
    const { expires } = receipts[activeIndex];
    const nowMs = Date.now();
    const now = Math.floor(nowMs / 1000);

    if (now >= expires) {
      await refetch();
    }

    setOrientations((o) => {
      const { fileID } = receipts[activeIndex];
      const curr = orientations[fileID] || 0;
      const newOrientations = { ...o };
      switch (curr) {
        case ROTATIONS.NONE:
          // move top to left
          newOrientations[fileID] = ROTATIONS.LEFT_1;
          break;
        case ROTATIONS.LEFT_1:
          // move top from left to bottom
          newOrientations[fileID] = ROTATIONS.LEFT_2;
          break;
        case ROTATIONS.LEFT_2:
          // move top from bottom to right
          newOrientations[fileID] = ROTATIONS.LEFT_3;
          break;
        case ROTATIONS.LEFT_3:
          // move top from right to top
          newOrientations[fileID] = ROTATIONS.NONE;
          break;
        default:
          newOrientations[fileID] = ROTATIONS.LEFT_1;
      }
      return newOrientations;
    });
  };

  const uploadReceiptButton = (text = "choose file", isSmall) => (
    <StyledSimpleButton
      id="upload-receipt-button"
      onClick={openFileDialog}
      inline
      isSmall={isSmall}
      role="button"
      aria-label="Upload a receipt"
    >
      {text}
    </StyledSimpleButton>
  );

  const renderReceiptAffidavitInfo = () => {
    if (receiptAffidavitAvailable) {
      return <ReceiptAffidavitSpan>Marked as missing</ReceiptAffidavitSpan>;
    }

    return null;
  };

  const renderCurrentSlideOfSlides = () => {
    if (!receipts.length) {
      return null;
    }

    return (
      <span role="status" aria-live="polite">
        Receipt {activeIndex + 1} of {receipts.length}
      </span>
    );
  };

  const renderReceiptActions = () => {
    const getActionItems = () => {
      const menuItems = [];

      if (canEdit) {
        menuItems.push({
          actionLabel: "Choose file to upload",
          onClick: () => openFileDialog,
          render: () => uploadReceiptButton("Choose file to upload", "small"),
        });
      }

      menuItems.push(
        {
          actionLabel: "View stored receipts",
          onClick: () => {},
          render: () => <StyledReceiptsBinButton />,
        },
        {
          actionLabel: "Missing receipts?",
          onClick: onReceiptAffidavit,
          render: () => (
            <StyledSimpleButton
              inline
              disabled={receiptAffidavitAvailable || !canEdit || receipts.length > 0}
            >
              Missing receipts?
            </StyledSimpleButton>
          ),
        },
      );

      if (dataReady && receipts.length > 0 && canEdit) {
        menuItems.push({
          actionLabel: "Remove this receipt",
          onClick: toggleShowDeleteDetachModal,
          render: () => <StyledSimpleButton inline>Remove this receipt</StyledSimpleButton>,
        });
      }

      return menuItems.map((m) => {
        const id = `${kebabCase(m.actionLabel)}`;
        return (
          <StyledMenuItem key={id} id={id} disabled={m.disabled} onClick={m.onClick}>
            {m.render()}
          </StyledMenuItem>
        );
      });
    };
    const actionsMenu = <Menu>{getActionItems()}</Menu>;
    return canEdit ? (
      <Dropdown
        id="receipt-actions"
        overlay={actionsMenu}
        trigger={["click"]}
        placement="bottomRight"
      >
        <IconStyled
          type="ellipsis"
          role="img"
          data-testid="receipt-actions"
          aria-label="More options"
        />
      </Dropdown>
    ) : null;
  };

  const renderTitleActions = (withReceipts) => {
    if (uploadingReceipt) {
      return <LoadingIconSmall type="loading" />;
    }

    if (!receiptAffidavitAvailable && isReceiptValidationError && !hasReceipts && receiptRequired) {
      return (
        <>
          <span>*</span>
          <ErrorMessage>Receipt required</ErrorMessage>
        </>
      );
    }

    if (receiptRequired && !withReceipts) {
      return "*";
    }

    if (withReceipts) {
      return (
        <>
          {receiptRequired && <span>*</span>}
          <SlideCounter>{renderCurrentSlideOfSlides()}</SlideCounter>
        </>
      );
    }

    return null;
  };

  return (
    <CarouselHeader>
      <CarouselHeaderTopLabel as="h4">
        Receipts
        {canEdit && renderTitleActions(dataReady && receipts.length)}
      </CarouselHeaderTopLabel>
      <StatusBarActionsWrapper>
        {dataReady && receipts.length > 0 && !getIsPDF(activeReceipt.type) && (
          <RotateLeftIcon
            component={RotateLeftSVG}
            onClick={handleRotateLeft}
            role="button"
            aria-label="Rotate receipt left"
          />
        )}
        {renderReceiptActions()}
      </StatusBarActionsWrapper>
      {dataReady && receipts.length === 0 && renderReceiptAffidavitInfo()}
    </CarouselHeader>
  );
};

ReceiptStatusBar.propTypes = {
  receiptAffidavitAvailable: PropTypes.bool,
  uploadingReceipt: PropTypes.bool,
  openFileDialog: PropTypes.func,
  canEdit: PropTypes.bool,
  onReceiptAffidavit: PropTypes.func,
  receiptRequired: PropTypes.bool,
  orientations: PropTypes.object,
  setOrientations: PropTypes.func,
  currentReceipts: PropTypes.object,
  receiptLoading: PropTypes.bool,
  isReceiptValidationError: PropTypes.bool,
  unsortedReceipts: PropTypes.arrayOf(
    PropTypes.shape({
      URI: PropTypes.string,
      expires: PropTypes.string,
      fileID: PropTypes.string,
      type: PropTypes.string,
      uploadDate: PropTypes.string,
    }),
  ),
  toggleShowDeleteDetachModal: PropTypes.func,
  refetch: PropTypes.func,
  hasReceipts: PropTypes.bool,
};

export default memo(ReceiptStatusBar);
