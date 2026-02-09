import { memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import ReactRouterPropTypes from "react-router-prop-types";
import styled from "styled-components";
import { generateMedia } from "styled-media-query";

import { Permissions, RoleCode } from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";
import { PaymentType } from "@core/rule-builder";
import { Col, Form, Notifier, Row, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import DelegateOfContext from "../../common/contexts/DelegateOfContext";
import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import withAuthUser from "../../common/core-refactor/withUserAuth";
import { ExpenseBulkActionContext } from "../../common/ExpenseBulkActionContext";
import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { LockExpenseContext } from "../../common/ExpenseLockProvider";
import useDelegateUser from "../../common/useDelegateUser";
import useExpenseUpdate from "../../common/useExpenseUpdate";
import { useIsExpenseLocked } from "../../common/useIsExpenseLocked";
import useLoadNextExpenseIDs from "../../common/useLoadNextExpenseIDs";
import usePersistentStorage, {
  EXPENSE_SORT_VALUE,
  MY_EXPENSES_PAGE_SORT_VALUE,
} from "../../common/usePersistentStorage";
import { userHasFeatures } from "../../common/userHasFeatures";
import useValidation from "../../common/useValidation";
import ActivityTabs from "../../components/ActivityTabs";
import { ErrorContainer } from "../../components/ComponentError";
import fieldTypeMap from "../../components/ExpenseDetails/FieldTypesMap";
import SectionDetails from "../../components/ExpenseDetails/SectionDetails";
import TransactionDetails from "../../components/ExpenseDetails/TransactionDetails";
import ActionBar from "../../components/ExpenseDetailsHeader";
import ApproversList from "../../components/Expenses/ApproversList";
import CommentField from "../../components/Expenses/CommentField";
import DetailsCard from "../../components/Expenses/DetailsCard";
import { useIsBulkActionsV2Enabled } from "../../components/Expenses/useExpenseBulkActions/useIsBulkActionsEnabled";
import PageTitle from "../../components/PageTitle";
import {
  GET_EXPENSE,
  GET_ORG_DWOLLA_CUSTOMER_INFO,
  GET_USER_DWOLLA_CUSTOMER_INFO,
} from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { definePriorityRole as determineRole } from "../../utils";
import { INSIGHT_DRILL_DOWN_ID } from "../../utils/constants";
import { useExpensePermissions, useIsUserEntitledTo } from "../../utils/entitlements";
import { ApproverStatus, ExpenseStatuses } from "../../utils/expense";
import { featureFlags } from "../../utils/featureFlags";
import {
  constructRoute,
  EXPENSE_HUB,
  EXPENSEHUB_EXPENSE_DETAILS,
  INSIGHTS_DRILL_DOWN,
  INSIGHTS_EXPENSE,
  INSIGHTS_EXPENSE_DRILL_DOWN,
  MY_APPROVALS,
  MY_APPROVALS_EXPENSES,
  MYCARD_EXPENSES,
  SPEND_EXPENSES,
} from "../../utils/routes";
import { useLoadingFieldsReducer } from "../../utils/useLoadingFieldsReducer";
import WarningBookingModal from "./WarningBookingModal";

const { MOBILE } = MQBreakPoints;

const media = generateMedia({
  medium: `${MOBILE.maxWidth}px`,
});

// We have to alter DOM to workaround issues in styling library
// https://github.com/styled-components/styled-components/issues/3179
// One more reason to hate styled-components
const PageWrapper = styled.div`
  height: 100%;

  & > .ant-spin-nested-loading,
  & > .ant-spin-nested-loading > div {
    height: 100%;
  }
`;

const Main = styled.div`
  min-height: 100px;
  max-height: 100%;
  height: 100%;
  padding: 0;
  display: flex;
  flex-direction: column;
`;

const Header = styled.header`
  display: flex;
  place-content: center space-between;
  padding: 1.5rem 2.5rem 0.75rem;

  ${media.lessThan("medium")`
  flex-direction: column;
  align-items: start;
  gap: 0.5rem;
  `}
`;

const HeaderBottomBar = styled.div`
  position: relative;
  display: flex;
  ${({ smartReceiptViewerEnhancements }) =>
    smartReceiptViewerEnhancements
      ? `
  :after {
    content: "";
    position: absolute;
    bottom: 0;
    left: 2.5rem;
    width: calc(100% - 5rem);
    height: 1px;
    background-color: ${Colors.fog_gray};
  }
  :before {
    content: "";
    position: absolute;
    top: 0;
    left: 2.5rem;
    width: calc(100% - 5rem);
    height: 1px;
    background-color: ${Colors.fog_gray};
  }
  `
      : `
  border-top: 1px solid ${Colors.fog_gray};
  border-bottom: 1px solid ${Colors.fog_gray};
  `}
`;

const RightColumnHeader = styled.div`
  display: none;
  ${media.greaterThan("medium")`
  padding: 0.6875rem 2.5rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-left: 1px solid ${Colors.fog_gray};
  flex-basis: 40%;
  `};
`;

const PageTitleStyled = styled(PageTitle)`
  display: flex;
  flex-direction: column;
  justify-content: center;
  margin-bottom: 0;
`;

const ExpenseWrapperRow = styled(Row)`
  overflow-y: auto;
  flex-grow: 1;
  height: 100%;
  ${media.greaterThan("medium")`
    flex-wrap: nowrap!important;
  `};
  ${media.greaterThan("1170px")`
    padding-right: 0;
  `};
  ${media.lessThan("991px")`
    padding-top: 0.875rem;
    padding-left: 0;
    padding-right: 0;
  `};
`;

const LeftColumn = styled(Col)`
  height: 100%;
  flex-grow: 1;
  display: flex;
  flex-direction: column;
`;

const LeftSectionScrollable = styled.article`
  position: relative;
  height: 100%;
  flex-grow: 1;
  overflow: auto;
  padding: 1.5rem 2.5rem;
  margin-left: -0.5rem;
`;

const RightColumn = styled.div`
  min-width: 200px;
  height: 100%;
  width: 100%;
  max-height: 100%;
  overflow: hidden;
  ${({ smartReceiptViewerEnhancements }) =>
    !smartReceiptViewerEnhancements && `border-left: 1px solid ${Colors.fog_gray};`}
  ${media.greaterThan("medium")`    
    flex-basis: 40%;
    flex-shrink: 0;
    width: 100%;
  `};
  ${media.greaterThan("1170px")`
    flex-basis: 40%;
    margin: 0;
  `};
`;

const dropDownStyle = `
    color: ${Colors.midnight} !important;
    background-color: ${Colors.sky};
    border-radius: 0.25rem;
`;

const iconStyle = `
    color: ${Colors.link_blue};
    font-size: 1rem;
`;

const FormStyled = styled(Form)`
  width: 100%;

  .ant-form-item-label {
    font-weight: 700;
  }

  .ant-form-item {
    width: 100%;
    padding-bottom: 0;

    .ant-select-selection,
    .ant-input,
    .ant-input-number {
      border-radius: 0.25rem !important;
      height: 2.25rem;
    }

    li.ant-select-selection__choice {
      background-color: ${Colors.sky} !important;
      border-radius: 6.25rem !important;
      color: ${Colors.classic_blue};
      border-color: ${Colors.white} !important;
      display: flex;
      align-items: center;

      i {
        color: ${Colors.classic_blue};
        vertical-align: 0.063rem !important;
      }
    }
  }

  .ant-select-dropdown {
    padding: 0 0.75rem;

    li.ant-select-dropdown-menu-item {
      font-weight: normal !important;
      padding-top: 0.563rem;
      padding-bottom: 0.563rem;

      &:hover {
        ${dropDownStyle};
        .anticon {
          ${iconStyle};
        }
      }
    }

    li.ant-select-dropdown-menu-item-selected {
      ${dropDownStyle};
      font-weight: 600 !important;

      .anticon {
        ${iconStyle};
      }
    }
  }
`;

const allExpensesTitleMap = {
  [RoleCode.SP]: "Expenses",
  [RoleCode.EA]: "My Approvals",
  [RoleCode.FM]: "Expense Hub",
  [RoleCode.insightsViewer]: "Insights",
};

const allKeysSortValueMap = {
  [RoleCode.SP]: MY_EXPENSES_PAGE_SORT_VALUE,
  [RoleCode.EA]: EXPENSE_SORT_VALUE,
  [RoleCode.FM]: EXPENSE_SORT_VALUE,
};

const ExpenseDetailsPage = ({ match, history, form }) => {
  const hasTravelInsights = useFlag("release-travel-insights");
  const { useOnBulkUpdateHandler } = useContext(ExpenseBulkActionContext);
  const { setLockedExpenseMap } = useContext(LockExpenseContext);
  const isBulkActionsV2Enabled = useIsBulkActionsV2Enabled();

  const formRef = useRef(form);
  formRef.current = form;

  const {
    params: { id: ID },
    path,
  } = match;
  const prioritizeRole = determineRole(match) || RoleCode.SP;

  const [, setSort] = usePersistentStorage(allKeysSortValueMap[prioritizeRole], null);

  const [rightColumnRef, setRightColumnRef] = useState(null);
  const [rightColumnHeaderRef, setRightColumnHeaderRef] = useState(null);
  const [loadingNextExpense, setLoadingNextExpense] = useState(false);
  const [loadingFields, setLoadingFields] = useLoadingFieldsReducer([]);
  const [needRefetchExpense, setNeedRefetchExpense] = useState(false);
  const [showBookingWarningModal, setBookingWarningModal] = useState(false);
  const updatingRef = useRef(false);
  updatingRef.current = !!loadingFields?.length;
  const loadingFieldsRef = useRef([]);
  loadingFieldsRef.current = loadingFields;
  const isSubmitOrApprovePressedRef = useRef(false);

  const authUser = useContext(AuthUserContext);
  const { ID: userID, toggles, organization } = authUser;

  const isFM = useIsUserEntitledTo({
    roles: [RoleCode.FM],
  });

  const userHasFeaturesBound = useCallback(
    (featureToggles) => userHasFeatures(toggles, featureToggles),
    [toggles],
  );

  const hasVirtualMultiCardsFlag = userHasFeatures(toggles, [featureFlags.VIRTUAL_MULTI_CARD]);

  const orgID = organization?.ID;

  const [delegateUser] = useDelegateUser();
  const delegateOf = delegateUser && prioritizeRole === RoleCode.SP ? delegateUser.ID : undefined;

  const { nextExpenseIDs } = useLoadNextExpenseIDs({
    expenseID: ID,
    pathPage: path,
    delegateOf,
  });

  const isReimbursementsEnabled = userHasFeaturesBound([featureFlags.REIMBURSEMENTS]);

  // TODO - consider placing orgDwollaCustomerData into something like authUser
  const { data: orgDwollaCustomerData } = useQuery(GET_ORG_DWOLLA_CUSTOMER_INFO, {
    skip: !orgID || !isReimbursementsEnabled,
    variables: {
      orgID,
    },
    onError: (err) => {
      API.logError(API.LogLevel.error, {
        message: "orgDwollaCustomerInfo GraphQL error",
        details: {
          error: err,
        },
      });
    },
    fetchPolicy: "network-only",
  });

  const handleRedirectToAllExpenses = useCallback(() => {
    const allExpensesRedirectMap = {
      [RoleCode.SP]: hasVirtualMultiCardsFlag ? SPEND_EXPENSES : MYCARD_EXPENSES,
      [RoleCode.EA]: MY_APPROVALS,
      [RoleCode.FM]: EXPENSE_HUB,
      [RoleCode.insightsViewer]: INSIGHTS_EXPENSE,
    };

    // Need to add the useStoredSort property to use the stored sort on the Expense Hub/My Approvals pages.
    setSort((prevState) => ({ ...prevState, useStoredSort: true }));
    if (
      userHasFeatures(toggles, [featureFlags.TRAVEL_GUEST_TRAVELER]) &&
      isFM &&
      prioritizeRole === RoleCode.EA
    ) {
      history.push(MY_APPROVALS_EXPENSES);
    } else {
      let redirectRoute = allExpensesRedirectMap[prioritizeRole];

      if (redirectRoute === INSIGHTS_EXPENSE) {
        const insightDetailId = sessionStorage.getItem(INSIGHT_DRILL_DOWN_ID);
        if (insightDetailId) {
          const newRoute = constructRoute(
            hasTravelInsights ? INSIGHTS_EXPENSE_DRILL_DOWN : INSIGHTS_DRILL_DOWN,
            {
              id: insightDetailId,
            },
          );
          redirectRoute = newRoute;
        }
      }
      history.push(redirectRoute);
    }
  }, [
    hasVirtualMultiCardsFlag,
    setSort,
    toggles,
    isFM,
    prioritizeRole,
    history,
    hasTravelInsights,
  ]);

  const handleRedirectToNextExpense = useCallback(() => {
    if (nextExpenseIDs.length) {
      setLoadingNextExpense(true);
      const nextExpense = nextExpenseIDs[0];
      history.push(
        constructRoute(path, {
          id: nextExpense.ID,
        }),
      );
      formRef.current.resetFields();
    } else {
      handleRedirectToAllExpenses();
    }
  }, [handleRedirectToAllExpenses, history, nextExpenseIDs, path]);

  useEffect(() => {
    history.listen(() => {
      // redirect to approvals/hub page if browser
      // back button is used to view a sent back expense
      if (history.action === "POP") {
        handleRedirectToAllExpenses();
      }
    });
  }, [handleRedirectToAllExpenses, history]);

  const {
    data: { expense: expenseData } = {},
    error,
    loading,
    client,
    refetch,
  } = useQuery(GET_EXPENSE, {
    variables: {
      id: ID,
      delegateOf,
      prioritizeRole,
    },
    fetchPolicy: "network-only",
  });

  // Make sure we have the latest expense data
  useEffect(() => {
    if (!expenseData || !isBulkActionsV2Enabled) return;
    setLockedExpenseMap((prevLockedExpenseMap) => {
      const newMap = new Map(prevLockedExpenseMap);
      const isExpenseLocked = expenseData?.lockInfo?.isLocked;
      if (!isExpenseLocked) newMap.delete(expenseData.ID);
      return newMap;
    });
  }, [expenseData, isBulkActionsV2Enabled, setLockedExpenseMap]);

  useOnBulkUpdateHandler({
    key: "expenseDetails",
    id: expenseData?.ID,
    onUpdate: {
      id: "expenseDetails",
      action: refetch,
    },
  });

  let expense = expenseData;

  if (expenseData && expenseData.ID === ID) {
    // useQuery doesnot always take updated expense from cache
    const data = client.readQuery({
      query: GET_EXPENSE,
      variables: {
        id: ID,
        delegateOf,
        prioritizeRole,
      },
    });
    expense = data.expense;
  }

  const spenderID = expense?.userID;
  const { data: userDwollaCustomerData } = useQuery(GET_USER_DWOLLA_CUSTOMER_INFO, {
    skip: !spenderID || !isReimbursementsEnabled,
    variables: {
      userID: spenderID,
    },
    onError: (err) => {
      API.logError(API.LogLevel.error, {
        message: "userDwollaCustomerInfo GraphQL error",
        details: {
          error: err,
        },
      });
    },
    fetchPolicy: "network-only",
  });

  useEffect(() => {
    if (needRefetchExpense) {
      refetch();
      setNeedRefetchExpense(false);
    }
  }, [needRefetchExpense, refetch]);

  useEffect(() => {
    if (!loading) {
      setLoadingNextExpense(false);
    }
  }, [loading]);

  const validation = useValidation(expense, prioritizeRole);
  const { updateExpense } = useExpenseUpdate(ID, delegateOf, prioritizeRole, setLoadingFields);

  // TODO remove logic approvedBy and rejectedBy from ApproversList when expence move to MongoDB
  // add it to the end of approvers list through the local resolver or fix it on cloud side
  const {
    approvedBy,
    approvers,
    fields,
    events,
    currentApprover,
    merchant,
    paymentType,
    status,
    rejectedBy,
  } = expense || {};
  const { isLocked } = useIsExpenseLocked(expense);
  const bookingID = fields?.travel?.booking?.ID ?? null;
  const tripContextEnabled = userHasFeatures(authUser.toggles, [featureFlags.EXPENSE_TRIP_CONTEXT]);
  const shouldUseIsTripPortal =
    !bookingID && !expense?.fields?.travel?.isTrip && tripContextEnabled;

  const permissions = useExpensePermissions(expense ?? {});
  const canEdit = useMemo(() => {
    if (isLocked) {
      return false;
    }

    if (prioritizeRole === RoleCode.FM && !permissions.has(Permissions.expenses.edit)) {
      return false;
    }

    if (prioritizeRole === RoleCode.SP) {
      return (
        status === ExpenseStatuses.Unsubmitted ||
        status === ExpenseStatuses.PendingSettlement ||
        status === ExpenseStatuses.ReadyToSubmit
      );
    }

    const hasFMPriority =
      prioritizeRole === RoleCode.FM || (isFM && prioritizeRole === RoleCode.insightsViewer);
    const isPendingApprover =
      approvers?.find((x) => x.userID === userID)?.status === ApproverStatus.PendingApproval;

    return status !== ExpenseStatuses.ReadyToPost && (isPendingApprover || hasFMPriority);
  }, [approvers, isLocked, permissions, prioritizeRole, status, userID, isFM]);

  const canComment =
    prioritizeRole === RoleCode.FM ? permissions.has(Permissions.expenses.edit) : true;

  const tmcEnabled =
    userHasFeatures(authUser.toggles, [featureFlags.TMC_UI_ENABLED]) &&
    prioritizeRole !== RoleCode.EA &&
    status !== ExpenseStatuses.ReadyToPost;

  const smartReceiptViewerEnhancements = userHasFeatures(authUser.toggles, [
    featureFlags.SMART_RECEIPT_VIEWER_ENHANCEMENTS,
  ]);

  const isMatcherVisible = useCallback(() => {
    if (!expense?.form?.fields || !tmcEnabled) {
      return false;
    }
    const tripDetailsSection = expense?.form?.fields.find(
      (field) => field.name === "Travel Details",
    );
    if (!tripDetailsSection?.isVisible) {
      return false;
    }
    const bookingSection = tripDetailsSection.fields.find((field) => field.name === "Booking");
    if (!bookingSection?.isVisible) {
      return false;
    }
    const matcher = bookingSection.fields.find(
      (field) => field.property === "message.travel.bookingDataIncomplete",
    );
    if (!matcher) {
      return false;
    }
    return matcher.isVisible;
  }, [expense?.form?.fields, tmcEnabled]);

  const toggleBookingWarningModal = useCallback(
    () => setBookingWarningModal(!showBookingWarningModal),
    [showBookingWarningModal],
  );

  // Don't put anything that can change into context
  // All data below is static within this page
  // TODO check ref in deps
  // Only FM viewing from Expense Hub should bypass visibility rules for list fields (FIR-1168)
  const isExpenseHubView = path === EXPENSEHUB_EXPENSE_DETAILS && isFM;

  const expenseDetailsContext = useMemo(
    () => ({
      canEdit,
      delegateOf,
      fieldTypeMap,
      form,
      isExpenseHubView,
      loadingFieldsRef,
      orgDwollaCustomerData,
      prioritizeRole,
      rightColumnRef,
      rightColumnHeaderRef,
      setLoadingFields,
      updateExpense,
      updatingRef,
      userHasFeatures: userHasFeaturesBound,
      validation,
      isSubmitOrApprovePressedRef,
      needRefetchExpense,
      setNeedRefetchExpense,
      shouldUseIsTripPortal,
      tmcEnabled,
      isMatcherVisible: isMatcherVisible(),
      toggleBookingWarningModal,
      permissions,
    }),
    [
      canEdit,
      delegateOf,
      form,
      isExpenseHubView,
      loadingFieldsRef,
      orgDwollaCustomerData,
      prioritizeRole,
      rightColumnRef,
      rightColumnHeaderRef,
      setLoadingFields,
      updateExpense,
      updatingRef,
      userHasFeaturesBound,
      validation,
      isSubmitOrApprovePressedRef,
      needRefetchExpense,
      setNeedRefetchExpense,
      shouldUseIsTripPortal,
      tmcEnabled,
      isMatcherVisible,
      toggleBookingWarningModal,
      permissions,
    ],
  );

  const isOOPUnsubmitted =
    paymentType !== PaymentType.Card &&
    (status === ExpenseStatuses.Unsubmitted || status === ExpenseStatuses.ReadyToSubmit);

  useEffect(() => {
    if (!isLocked) return () => {};
    const toastId = Notifier.notification({
      type: "info",
      message: "Expense is being updated",
      description:
        "Editing is disabled while the expense is being updated by another user. Please try again later.",
      placement: "top-center",
      duration: 0,
      hideCloseIcon: true,
      style: {
        top: "40px",
        position: "relative",
      },
    });

    return () => {
      Notifier.destroy(toastId);
    };
  }, [isLocked]);

  if (error) return <ErrorContainer error={error} onRefresh={refetch} />;

  return (
    <ExpenseDetailsContext.Provider value={expenseDetailsContext}>
      <DelegateOfContext.Provider value={delegateUser}>
        <PageWrapper>
          <Spin spinning={loading && (!expense || loadingNextExpense)} bordered>
            <Main>
              {expense && !loadingNextExpense && smartReceiptViewerEnhancements && (
                <>
                  <ExpenseWrapperRow type="flex">
                    <LeftColumn>
                      <Header>
                        <PageTitleStyled
                          goBack={handleRedirectToAllExpenses}
                          goBackTitle={allExpensesTitleMap[prioritizeRole]}
                          layoutV2={smartReceiptViewerEnhancements}
                        >
                          {paymentType === PaymentType.Mileage
                            ? "Mileage"
                            : merchant?.name || "Untitled Expense"}
                        </PageTitleStyled>
                        <ActionBar
                          {...{
                            expense,
                            orgDwollaCustomerData,
                            userDwollaCustomerData,
                            goBack: handleRedirectToAllExpenses,
                            goNext: handleRedirectToNextExpense,
                            updating: updatingRef.current,
                            refetchExpense: () => {
                              setNeedRefetchExpense(true);
                            },
                          }}
                        />
                      </Header>
                      <HeaderBottomBar
                        smartReceiptViewerEnhancements={smartReceiptViewerEnhancements}
                      >
                        <TransactionDetails
                          {...{
                            isApprover: prioritizeRole === RoleCode.EA,
                            data: expense,
                            orgDwollaCustomerData,
                            isCurrencyLoading: [
                              "fields.forex.originatingCurrency.name",
                              "fields.forex.originatingCurrency.amountRaw",
                              "dateTime",
                              "fields.mileage.distance",
                              "fields.mileage.distanceMode",
                              "fields.mileage.route",
                              "fields.mileage.isRoundTrip",
                              "customFields.route",
                              "customFields.isRoundTrip",
                            ].some((property) => loadingFields.includes(property)),
                            hideExportSyncStatus: prioritizeRole !== RoleCode.FM,
                          }}
                        />
                      </HeaderBottomBar>
                      <LeftSectionScrollable id="left-scrollable-container">
                        <FormStyled>
                          <SectionDetails {...{ expense, fields: expense?.form?.fields }} />
                        </FormStyled>
                        {!isOOPUnsubmitted && (
                          <DetailsCard>
                            <ApproversList
                              {...{
                                approvers,
                                approvedBy,
                                rejectedBy,
                                currentApprover,
                              }}
                            />
                          </DetailsCard>
                        )}
                        <DetailsCard>
                          <ActivityTabs data={{ events }} />
                          {canComment && (
                            <CommentField data={{ ID, delegateOf }} disabled={isLocked} />
                          )}
                        </DetailsCard>
                      </LeftSectionScrollable>
                    </LeftColumn>
                    <RightColumn
                      ref={setRightColumnRef}
                      smartReceiptViewerEnhancements={smartReceiptViewerEnhancements}
                    />
                  </ExpenseWrapperRow>
                  {showBookingWarningModal && (
                    <WarningBookingModal closeDialog={toggleBookingWarningModal} />
                  )}
                </>
              )}
              {expense && !loadingNextExpense && !smartReceiptViewerEnhancements && (
                <>
                  <Header>
                    <PageTitleStyled
                      goBack={handleRedirectToAllExpenses}
                      goBackTitle={allExpensesTitleMap[prioritizeRole]}
                      layoutV2={smartReceiptViewerEnhancements}
                    >
                      {paymentType === PaymentType.Mileage
                        ? "Mileage"
                        : merchant?.name || "Untitled Expense"}
                    </PageTitleStyled>
                    <ActionBar
                      {...{
                        expense,
                        orgDwollaCustomerData,
                        userDwollaCustomerData,
                        goBack: handleRedirectToAllExpenses,
                        goNext: handleRedirectToNextExpense,
                        updating: updatingRef.current,
                        refetchExpense: () => {
                          setNeedRefetchExpense(true);
                        },
                      }}
                    />
                  </Header>
                  <HeaderBottomBar>
                    <TransactionDetails
                      {...{
                        isApprover: prioritizeRole === RoleCode.EA,
                        data: expense,
                        orgDwollaCustomerData,
                        isCurrencyLoading: [
                          "fields.forex.originatingCurrency.name",
                          "fields.forex.originatingCurrency.amountRaw",
                          "dateTime",
                          "fields.mileage.distance",
                          "fields.mileage.distanceMode",
                          "fields.mileage.route",
                          "fields.mileage.isRoundTrip",
                          "customFields.route",
                          "customFields.isRoundTrip",
                        ].some((property) => loadingFields.includes(property)),
                        hideExportSyncStatus: prioritizeRole !== RoleCode.FM,
                      }}
                    />
                    <RightColumnHeader ref={setRightColumnHeaderRef} />
                  </HeaderBottomBar>
                  <ExpenseWrapperRow type="flex">
                    <LeftColumn>
                      <LeftSectionScrollable id="left-scrollable-container">
                        <FormStyled>
                          <SectionDetails {...{ expense, fields: expense?.form?.fields }} />
                        </FormStyled>
                        {!isOOPUnsubmitted && (
                          <DetailsCard>
                            <ApproversList
                              {...{
                                approvers,
                                approvedBy,
                                rejectedBy,
                                currentApprover,
                              }}
                            />
                          </DetailsCard>
                        )}
                        <DetailsCard>
                          <ActivityTabs data={{ events }} />
                          {canComment && (
                            <CommentField data={{ ID, delegateOf }} disabled={isLocked} />
                          )}
                        </DetailsCard>
                      </LeftSectionScrollable>
                    </LeftColumn>
                    <RightColumn ref={setRightColumnRef} smartReceiptViewerEnhancements={false} />
                  </ExpenseWrapperRow>
                  {showBookingWarningModal && (
                    <WarningBookingModal closeDialog={toggleBookingWarningModal} />
                  )}
                </>
              )}
            </Main>
          </Spin>
        </PageWrapper>
      </DelegateOfContext.Provider>
    </ExpenseDetailsContext.Provider>
  );
};

ExpenseDetailsPage.propTypes = {
  match: ReactRouterPropTypes.match.isRequired,
  history: ReactRouterPropTypes.history.isRequired,
  form: PropTypes.object,
  authUser: PropTypes.object,
};

export default memo(Form.create()(withAuthUser(ExpenseDetailsPage)));
