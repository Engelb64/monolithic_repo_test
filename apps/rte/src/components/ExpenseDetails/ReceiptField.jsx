import { useContext, useEffect, useState } from "react";
import PropTypes from "prop-types";
import { useApolloClient } from "react-apollo";
import ReactDOM from "react-dom";
import styled from "styled-components";
import { generateMedia } from "styled-media-query";

import { Form, Notifier } from "@core/ui-legacy";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import useExpenseReceipts from "../../common/useExpenseReceipts";
import { userHasFeatures } from "../../common/userHasFeatures";
import { RECEIPT_MIME_TYPES } from "../../utils/constants";
import { featureFlags } from "../../utils/featureFlags";
import Dropzone from "../Dropzone";
import ReceiptsBinPanel from "../ReceiptsBinPanel";
import ExpenseReceiptsCarousel from "./ExpenseReceiptsCarousel";
import ExpenseReceiptsCarouselV2 from "./ExpenseReceiptsCarouselV2";
import ReceiptAffidavitModal from "./ReceiptAffidavitModal";
import ReceiptStatusBar from "./ReceiptStatusBar";
import ReceiptStatusBarV2 from "./ReceiptStatusBarV2";

const media = generateMedia({
  medium: "62.75rem",
});

const { Field } = Form;

const DropzoneStyled = sansProps(styled, { loading: true })(Dropzone)`
  ${media.greaterThan("medium")`
    height: 100%;
    max-height: 100%;
    margin-bottom: -2.5rem;
    overflow: hidden;
  `};
  & > .ant-spin-nested-loading,
  & > .ant-spin-nested-loading > div {
    height: 100%;
    margin: ${({ loading }) => (loading ? "2rem 1.5rem 0" : "inherit")};
`;

const Wrapper = styled.div`
  position: relative;
  height: 100%;
  background: ${({ smartReceipt }) => (smartReceipt ? "#606060" : "inherit")};

  .ant-form-item,
  .ant-form-item-control-wrapper,
  .ant-form-item-control {
    height: 100% !important;
  }

  .ant-form-item-control {
    line-height: 1.3125rem !important;
  }
`;

const initialCurrentReceipts = {
  activeIndex: null,
  receipts: [],
};

const ReceiptField = ({ expense, field, isFieldUpdating }) => {
  const client = useApolloClient();
  const [isModalVisible, setShowReceiptModalOpen] = useState(false);
  const showReceiptModal = () => {
    setShowReceiptModalOpen(true);
  };
  const closeReceiptModal = () => setShowReceiptModalOpen(false);

  const { ID, fields, user, receiptAffidavit } = expense;
  const { isRequired } = field;

  const { toggles } = useContext(AuthUserContext);
  const smartReceiptViewerEnhancements = userHasFeatures(toggles, [
    featureFlags.SMART_RECEIPT_VIEWER_ENHANCEMENTS,
  ]);

  const expenseReceiptsCarouselData = {
    expenseId: ID,
    userId: user?.ID,
    receiptAffidavitAvailable: receiptAffidavit && receiptAffidavit.receiptAffidavitAvailable,
  };

  // Get refs from context to render Receipt header and body
  const { form, canEdit, delegateOf, rightColumnRef, rightColumnHeaderRef } =
    useContext(ExpenseDetailsContext);

  const [orientations, setOrientations] = useState({});

  const [currentReceipts, setCurrentReceipts] = useState(initialCurrentReceipts);
  const receiptCount = currentReceipts.receipts.length;

  const {
    getReceipts,
    getReceiptsCalled,
    addReceipt,
    loading: uploadingReceipt,
    getReceiptsLoading: receiptLoading,
    receipts: unsortedReceipts,
    error: receiptError,
    refetch,
  } = useExpenseReceipts({
    expenseId: ID,
    delegateOf,
    form,
  });

  const distanceMode = fields?.mileage?.distanceMode;
  const allowReceipt = distanceMode !== "Calculate by route";

  if (!getReceiptsCalled) {
    getReceipts();
  }

  const [showReceiptAffidavitModal, setShowReceiptAffidavitModal] = useState(false);
  const onReceiptAffidavit = () => {
    setShowReceiptAffidavitModal(!showReceiptAffidavitModal);
  };

  const handleDrop = async (files) => {
    if (files && files.length > 0) {
      try {
        await addReceipt(files[0]);
      } catch (receiptsError) {
        Notifier.notification({
          type: "error",
          message: "Upload Receipt",
          description: receiptsError.message,
        });
      }
    } else {
      Notifier.notification({
        type: "error",
        message: "Upload Receipt",
        description: "Only jpeg, png, gif and pdf files under 25MB are allowed",
      });
    }
  };

  const hasReceipts = unsortedReceipts?.length ?? 0;

  useEffect(() => {
    if (receiptLoading || receiptError) {
      return;
    }

    if (!hasReceipts && !receiptCount) return;

    if (!hasReceipts && receiptCount) {
      setCurrentReceipts({
        activeIndex: null,
        receipts: [],
      });
    }
    if (hasReceipts) {
      setCurrentReceipts(({ activeIndex = 0 }) => ({
        activeIndex: Math.min(Math.max(activeIndex, 0), unsortedReceipts.length - 1),
        receipts: unsortedReceipts,
      }));
    }
  }, [receiptLoading, receiptError, unsortedReceipts, receiptCount, hasReceipts, form]);

  const [showDeleteDetachModal, setShowDeleteDetachModal] = useState(false);
  const toggleShowDeleteDetachModal = () => setShowDeleteDetachModal(!showDeleteDetachModal);

  const initialValue = [...(currentReceipts.receipts ?? [])];

  // If receipt marked as missing -> add receiptAffidavit obj to initial value
  // for validation purpose
  if (receiptAffidavit.receiptAffidavitAvailable && !initialValue.length) {
    initialValue.push({
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
    });
  }

  useEffect(
    () => () =>
      client.getResolvers().Mutation.setShowReceiptsBinPanel(
        null,
        {
          visible: false,
        },
        { cache: client.cache },
      ),
    [client],
  );
  return smartReceiptViewerEnhancements ? (
    <>
      <ReceiptsBinPanel />
      <DropzoneStyled
        onDrop={handleDrop}
        disabled={!canEdit}
        accept={RECEIPT_MIME_TYPES}
        maxSize={25000000}
      >
        {({ openFileDialog }) => (
          <>
            {rightColumnRef && allowReceipt
              ? ReactDOM.createPortal(
                  <Wrapper smartReceipt>
                    <ReceiptStatusBarV2
                      receiptAffidavitAvailable={
                        receiptAffidavit && receiptAffidavit.receiptAffidavitAvailable
                      }
                      hasReceipts={!!hasReceipts}
                      isReceiptValidationError={!!form.getFieldError("receipt")}
                      uploadingReceipt={uploadingReceipt}
                      openFileDialog={openFileDialog}
                      canEdit={canEdit}
                      onReceiptAffidavit={onReceiptAffidavit}
                      receiptRequired={isRequired}
                      orientations={orientations}
                      setOrientations={setOrientations}
                      currentReceipts={currentReceipts}
                      receiptLoading={receiptLoading}
                      unsortedReceipts={unsortedReceipts}
                      toggleShowDeleteDetachModal={toggleShowDeleteDetachModal}
                      refetch={refetch}
                      showReceiptModal={showReceiptModal}
                    />
                    <Field
                      as={ExpenseReceiptsCarouselV2}
                      options={{
                        id: "receipt",
                        rules: [
                          {
                            required: isRequired,
                            message: "Receipt required",
                          },
                        ],
                        initialValue,
                      }}
                      item={{
                        form,
                      }}
                      element={{
                        isModalVisible,
                        closeReceiptModal,
                        data: expenseReceiptsCarouselData,
                        uploadingReceipt,
                        openFileDialog,
                        onReceiptAffidavit,
                        canEdit,
                        refetch,
                        receiptRequired: isRequired,
                        orientations,
                        setOrientations,
                        currentReceipts,
                        setCurrentReceipts,
                        loading: receiptLoading,
                        receiptError,
                        unsortedReceipts,
                        showDeleteDetachModal,
                        toggleShowDeleteDetachModal,
                        delegateOf,
                        user,
                        receiptAffidavitAvailable:
                          receiptAffidavit && receiptAffidavit.receiptAffidavitAvailable,
                        hasReceipts: !!hasReceipts,
                        isReceiptValidationError: !!form.getFieldError("receipt"),
                      }}
                    />
                  </Wrapper>,
                  rightColumnRef,
                )
              : null}
            {showReceiptAffidavitModal && (
              <ReceiptAffidavitModal
                expense={expense}
                field={field}
                isFieldUpdating={isFieldUpdating}
                onClose={onReceiptAffidavit}
              />
            )}
          </>
        )}
      </DropzoneStyled>
    </>
  ) : (
    <>
      <ReceiptsBinPanel />
      <DropzoneStyled
        onDrop={handleDrop}
        disabled={!canEdit}
        accept={RECEIPT_MIME_TYPES}
        maxSize={25000000}
      >
        {({ openFileDialog }) => (
          <>
            {rightColumnHeaderRef && allowReceipt
              ? ReactDOM.createPortal(
                  <ReceiptStatusBar
                    receiptAffidavitAvailable={
                      receiptAffidavit && receiptAffidavit.receiptAffidavitAvailable
                    }
                    hasReceipts={!!hasReceipts}
                    isReceiptValidationError={!!form.getFieldError("receipt")}
                    uploadingReceipt={uploadingReceipt}
                    openFileDialog={openFileDialog}
                    canEdit={canEdit}
                    onReceiptAffidavit={onReceiptAffidavit}
                    receiptRequired={isRequired}
                    orientations={orientations}
                    setOrientations={setOrientations}
                    currentReceipts={currentReceipts}
                    receiptLoading={receiptLoading}
                    unsortedReceipts={unsortedReceipts}
                    toggleShowDeleteDetachModal={toggleShowDeleteDetachModal}
                    refetch={refetch}
                  />,
                  rightColumnHeaderRef,
                )
              : null}
            {rightColumnRef && allowReceipt
              ? ReactDOM.createPortal(
                  <Wrapper>
                    <Field
                      as={ExpenseReceiptsCarousel}
                      options={{
                        id: "receipt",
                        rules: [
                          {
                            required: isRequired,
                            message: "Receipt required",
                          },
                        ],
                        initialValue,
                      }}
                      item={{
                        form,
                      }}
                      element={{
                        data: expenseReceiptsCarouselData,
                        uploadingReceipt,
                        openFileDialog,
                        onReceiptAffidavit,
                        canEdit,
                        refetch,
                        receiptRequired: isRequired,
                        orientations,
                        setOrientations,
                        currentReceipts,
                        setCurrentReceipts,
                        loading: receiptLoading,
                        receiptError,
                        unsortedReceipts,
                        showDeleteDetachModal,
                        toggleShowDeleteDetachModal,
                        delegateOf,
                        user,
                        isModalVisible,
                        setShowReceiptModalOpen,
                      }}
                    />
                  </Wrapper>,
                  rightColumnRef,
                )
              : null}
            {showReceiptAffidavitModal && (
              <ReceiptAffidavitModal
                {...{
                  expense,
                  field,
                  isFieldUpdating,
                  onClose: onReceiptAffidavit,
                }}
              />
            )}
          </>
        )}
      </DropzoneStyled>
    </>
  );
};

ReceiptField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
  isFieldUpdating: PropTypes.bool,
};

export default ReceiptField;
