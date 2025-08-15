import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import styled from "styled-components";
import media from "styled-media-query";

import { Permissions, RoleCode } from "@core/access-checker";
import {
  Button,
  Text,
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@core/ui";
import { Heading, Notifier, Skeleton, Wizard } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import useAuthUserHasFeatures from "../../common/useFeatureFlag";
import { INSUFFICIENT_PERMISSION_LEVEL_TEXT } from "../../components/InsufficientPermissionLevelTooltip";
import PageTitle from "../../components/PageTitle";
import Section from "../../components/Section";
import {
  GET_DWOLLA_CUSTOMER,
  GET_DWOLLA_FUNDING_SOURCES,
  GET_ORG_DWOLLA_CUSTOMER_INFO,
  GET_USER_DWOLLA_CUSTOMER_INFO,
} from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import featureFlags from "../../utils/featureFlags";
import {
  REIMBURSEMENTS_POLICY,
  REIMBURSEMENTS_SETTINGS,
  REIMBURSEMENTS_TRANSFERS,
} from "../../utils/routes";
import AddBankAccountModal from "./components/AddBankAccountModal";
import BankAccountsTable from "./components/BankAccountsTable";
import BankAccountsTableDeprecated from "./components/BankAccountsTableDeprecated";
import DeleteBankAccountModal from "./components/DeleteBankAccountModal";
import ReimbursementPolicy from "./components/ReimbursementPolicy";
import ReimbursementPolicyFormDeprecated from "./components/ReimbursementPolicyFormDeprecated";
import VerifyBusinessModal from "./components/VerifyBusiness/VerifyBusinessModal";
import VerifyMicroDepositsModal from "./components/VerifyMicroDeposits/VerifyMicroDepositsModal";
import WhitelistAchIdModal from "./components/WhitelistAchIdModal";

const PageTitleStyled = styled(PageTitle)`
  &.reimbursements-page-title__subtitle {
    white-space: pre-line;
  }

  ${media.lessThan("small")`
    &.reimbursements-page-title__inlinestyled {
      flex-direction: column;
    }

    &.reimbursements-page-title__subtitle {
      white-space: normal;
    }
  `};

  ul {
    align-items: center;
  }

  li:first-child {
    padding-right: 0.5rem;
  }
`;

const PageTitleStyledDeprecated = styled(PageTitle)`
  &.reimbursements-page-title__subtitle {
    white-space: pre-line;
  }

  ${media.lessThan("small")`
    &.reimbursements-page-title__inlinestyled {
      flex-direction: column;
    }

    &.reimbursements-page-title__subtitle {
      white-space: normal;
    }
  `};

  ul {
    align-items: center;
  }

  li:first-child {
    padding-right: 0.5rem;
  }
`;

const SkeletonStyled = styled(Skeleton)`
  &.ant-skeleton {
    width: 7.938rem;
  }

  .ant-skeleton-content .ant-skeleton-title {
    margin-top: 0;
    margin-bottom: 0;
    height: 2.5rem;
    border-radius: 4px;
  }
`;

const CenteredSection = styled(Section)`
  max-width: 58rem;
  margin: auto;
`;

const ReimbursementsAddBankPage = ({ authUser, location }) => {
  const orgID = authUser?.organization?.ID;
  const userID = authUser?.ID;

  const [customerID, setCustomerID] = useState(null);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [isSuspended, setIsSuspended] = useState(false);
  const [isBusinessVerified, setIsBusinessVerified] = useState(false);
  const [dwollaCustomer, setDwollaCustomer] = useState(null);

  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.reimbursements.admin],
  });

  const isPolicyView = location.pathname === REIMBURSEMENTS_POLICY;
  const isTransfersView = location.pathname === REIMBURSEMENTS_TRANSFERS;
  const isSettingsView = location.pathname === REIMBURSEMENTS_SETTINGS;

  const [showBeneficialOwners, setShowBeneficialOwners] = useState(false);

  const [selectedPolicy, setSelectedPolicy] = useState(false);

  /** Modals ****************************** */
  const [isBankAccountModalOpen, setIsBankAccountModalOpen] = useState(false);
  const [isVerifyBusinessModalOpen, setIsVerifyBusinessModalOpen] = useState(false);
  const [isVerifyMDModalOpen, setIsVerifyMDModalOpen] = useState(false);
  const [isDeleteBankAccountModalOpen, setIsDeleteBankAccountModalOpen] = useState(false);

  const hasReimbursementSchedulerFeautre = useAuthUserHasFeatures([
    featureFlags.REIMBURSEMENTS_SCHEDULER,
  ]);

  const isBankAdded = !!bankAccounts.length;
  const hasVerifiedBankAccount = bankAccounts.some((acc) => acc.status === "verified");

  const haveMicroDepositsOccurred = isBankAdded
    ? bankAccounts[0]._links.verifyMicroDeposits !== null
    : false;

  const {
    loading: getOrgDwollaCustomerInfoLoading,
    refetch: refetchOrgDwollaCustomerInfo,
    data: orgDwollaCustomerData,
  } = useQuery(GET_ORG_DWOLLA_CUSTOMER_INFO, {
    variables: {
      orgID,
    },
    onCompleted: (data) => {
      if (isPolicyView) {
        setCustomerID(() => data?.orgDwollaCustomerInfo?.customerID);
      }
    },
    onError: (err) => {
      API.logError(API.LogLevel.error, {
        message: "orgDwollaCustomerInfo GraphQL error",
        details: {
          error: err,
        },
      });
      Notifier.notification({
        type: "error",
        message: "Failed to fetch org information",
        description: "Error in getting user organization info. Please refresh page and try again.",
        duration: 0,
      });
    },
    fetchPolicy: "no-cache",
    skip: isSettingsView,
  });

  const { refetch: refetchDwollaCustomer, loading: getDwollaCustomerLoading } = useQuery(
    GET_DWOLLA_CUSTOMER,
    {
      variables: {
        customerID,
      },
      onCompleted: (data) => {
        setDwollaCustomer(data?.dwollaCustomer);
        if (data?.dwollaCustomer?.status === "suspended") {
          setIsSuspended(true);
        } else if (data?.dwollaCustomer?.status === "verified") {
          setIsBusinessVerified(true);
          if (
            ["corporation", "llc", "partnership"].includes(data?.dwollaCustomer?.businessType) &&
            "certifyBeneficialOwnership" in data?.dwollaCustomer?._links &&
            data?.dwollaCustomer?._links?.certifyBeneficialOwnership
          ) {
            setShowBeneficialOwners(true);
          }
        }
      },
      onError: (err) => {
        API.logError(API.LogLevel.error, {
          message: "dwollaCustomer GraphQL error",
          details: {
            error: err,
          },
        });
      },
      notifyOnNetworkStatusChange: true,
      fetchPolicy: "no-cache",
      skip: isSettingsView || isTransfersView || customerID === null,
    },
  );

  useQuery(GET_USER_DWOLLA_CUSTOMER_INFO, {
    variables: {
      userID,
    },
    onCompleted: (data) => {
      if (isSettingsView) {
        setCustomerID(() => data?.userDwollaCustomerInfo?.customerID);
      }
    },
    onError: (err) => {
      API.logError(API.LogLevel.error, {
        message: "userDwollaCustomerInfo GraphQL error",
        details: {
          error: err,
        },
      });
      Notifier.notification({
        type: "error",
        message: "Failed to fetch user information",
        description: "Error in getting user user info. Please refresh page and try again.",
        duration: 0,
      });
    },
    fetchPolicy: "network-only",
    skip: isPolicyView || isTransfersView,
  });

  const { loading: isFundingSourcesLoading, refetch: refetchBankAccounts } = useQuery(
    GET_DWOLLA_FUNDING_SOURCES,
    {
      variables: {
        customerID,
      },
      onCompleted: async (data) => {
        if (data) {
          setBankAccounts(
            data?.dwollaFundingSources?.filter(
              // filter out removed funding sources and non bank funding sources
              (item) => !item.removed && item.type === "bank",
            ),
          );
        }
      },
      onError: (err) => {
        API.logError(API.LogLevel.error, {
          message: "dwollaFundingSources GraphQL error",
          details: {
            error: err,
          },
        });
        Notifier.notification({
          type: "error",
          message: "Failed to fetch bank accounts",
          description: "Error in fetching bank accounts. Please refresh page and try again.",
          duration: 0,
        });
      },
      skip: customerID === null || isBankAccountModalOpen,
      fetchPolicy: "network-only",
      notifyOnNetworkStatusChange: true,
    },
  );

  /**
   * click handlers/actions
   */

  // Add bank account
  const onAddBankAccountClick = () => {
    setIsBankAccountModalOpen(true);
  };

  const onAddBankAccountModalSuccess = (res) => {
    setIsBankAccountModalOpen(false);
    if (res?.resource?.endsWith("funding-sources")) {
      Notifier.notification({
        type: "warning",
        message: "Bank account pending verification",
        description:
          "In 1-3 business days, we’ll make two small deposits (less than $1) into the account " +
          "you provided. Please note the amounts and return to this page in order to finish " +
          "verifying your account.",
        duration: 0,
      });
    }
  };

  const onAddBankAccountModalError = () => {
    setIsBankAccountModalOpen(false);
  };

  const handleAddBankAccountModalCancel = () => {
    setIsBankAccountModalOpen(false);
  };

  const isBusinessVerificationStatusLoading =
    getOrgDwollaCustomerInfoLoading || getDwollaCustomerLoading;

  // Verify Business
  const onVerifyBusinessClick = () => {
    setIsVerifyBusinessModalOpen(true);
  };

  const getActions = () => {
    const actionsArray = isPolicyView
      ? [
          <Tooltip key="add-bank-account-tooltip">
            <TooltipTrigger asChild>
              <Button
                id="add-bank-account-btn"
                key="add-bank-account-btn"
                data-testid="add-bank-account-btn"
                variant="primary"
                iconName="Plus"
                iconPosition="left"
                size="large"
                onClick={onAddBankAccountClick}
                disabled={
                  isBusinessVerificationStatusLoading ||
                  !isBusinessVerified ||
                  showBeneficialOwners ||
                  isBankAdded ||
                  !hasAdminAccess
                }
                type="button"
                text="Add bank account"
              />
            </TooltipTrigger>
            <TooltipContent
              side="bottom"
              align="end"
              alignOffset={-15}
              className={`max-w-[21.875rem] px-4 py-2 shadow-card ${
                hasAdminAccess && isBusinessVerified && !isBankAdded ? "hidden" : ""
              }`}
            >
              <Text color="primary-600" variant="subtext">
                {!hasAdminAccess && INSUFFICIENT_PERMISSION_LEVEL_TEXT}
                {hasAdminAccess &&
                  isBusinessVerified &&
                  "Only 1 bank account can be added. To add a new bank account first delete the existing bank account."}
                {hasAdminAccess &&
                  !isBusinessVerified &&
                  "You must verify your business before you can add a bank account to CenterCard."}
              </Text>
              <TooltipArrow className="fill-white" />
            </TooltipContent>
          </Tooltip>,
        ]
      : [
          <Tooltip key="add-bank-account-tooltip">
            <TooltipTrigger asChild>
              <Button
                id="add-bank-account-btn"
                key="add-bank-account-btn"
                data-testid="add-bank-account-btn"
                variant="primary"
                iconName="Plus"
                iconPosition="left"
                size="large"
                onClick={onAddBankAccountClick}
                disabled={isBankAdded}
                type="button"
                text="Add bank account"
              />
            </TooltipTrigger>
            <TooltipContent
              side="bottom"
              align="end"
              alignOffset={-15}
              className={`max-w-[21.875rem] px-4 py-2 shadow-card ${isBankAdded ? "" : "hidden"}`}
            >
              <Text color="primary-600" variant="subtext">
                Only 1 bank account can be added. To add a new bank account first delete the
                existing bank account.
              </Text>
              <TooltipArrow className="fill-white" />
            </TooltipContent>
          </Tooltip>,
        ];
    if (isPolicyView && isBusinessVerificationStatusLoading) {
      return [<SkeletonStyled active paragraph={false} />, ...actionsArray];
    }

    return (!isBusinessVerified || showBeneficialOwners) && isPolicyView
      ? [
          <Tooltip key="verify-business-tooltip">
            <TooltipTrigger asChild>
              <Button
                id="verify-business-btn"
                key="verify-business-btn"
                data-testid="verify-business-btn"
                variant="primary"
                type="button"
                size="large"
                onClick={onVerifyBusinessClick}
                disabled={isSuspended || !hasAdminAccess}
                text="Verify Business"
              />
            </TooltipTrigger>
            <TooltipContent
              side="bottom"
              align="end"
              alignOffset={-15}
              className={`max-w-[21.875rem] px-4 py-2 shadow-card ${
                isSuspended || !hasAdminAccess ? "" : "hidden"
              }`}
            >
              <Text color="primary-600" variant="subtext">
                {!hasAdminAccess && INSUFFICIENT_PERMISSION_LEVEL_TEXT}
                {hasAdminAccess &&
                  isSuspended &&
                  "Business Verification Suspended. Please contact support@getcenter.com for more information."}
              </Text>
              <TooltipArrow className="fill-white" />
            </TooltipContent>
          </Tooltip>,
          ...actionsArray,
        ]
      : actionsArray;
  };

  // Verify Micro Deposits
  const onVerifyMicroDepositsClick = () => {
    setIsVerifyMDModalOpen(true);
  };

  const onVerifyMDModalClose = () => {
    setIsVerifyMDModalOpen(false);
  };

  const onVerifyMDModalSuccess = async () => {
    setIsVerifyMDModalOpen(false);
    Notifier.notification({
      type: "success",
      message: "Bank account verified",
      description: `The account "${bankAccounts[0]?.name}" has been verified.`,
    });
    refetchBankAccounts();
  };

  const onVerifyMDModalBlocked = () => {
    setIsVerifyMDModalOpen(false);
    Notifier.notification({
      type: "error",
      message: "Bank Account Blocked",
      description:
        "You’ve reached the max attempts allowed. This account has been blocked. In order to retry, delete the bank account, and re-add for verification after 48 hours.",
      duration: 0,
    });
    refetchBankAccounts();
  };

  const onVerifyBusinessModalClose = () => {
    setIsVerifyBusinessModalOpen(false);
    if (customerID !== null) {
      // recheck verification status of business customer
      refetchDwollaCustomer()
        .then((result) => {
          const { businessType, status, _links } = result?.data?.dwollaCustomer;
          if (status === "suspended") {
            setIsSuspended(true);
            Notifier.notification({
              type: "error",
              message: "Business Verification Suspended",
              description: "Please contact support@getcenter.com for more information.",
              duration: 0,
            });
          } else if (status === "document") {
            Notifier.notification({
              type: "warning",
              message: "Business Verification in Process",
              description: "This may take up to three business days.",
              duration: 0,
            });
          } else if (status === "verified") {
            setIsBusinessVerified(true);
            if (
              (["corporation", "llc", "partnership"].includes(businessType) &&
                !("certifyBeneficialOwnership" in _links && _links.certifyBeneficialOwnership)) ||
              businessType === "soleProprietorship"
            ) {
              Notifier.notification({
                type: "success",
                message: "Business Verified",
                description: "Your business has been verified and you can now add a bank account.",
              });
            }
          }
        })
        .catch((err) => {
          console.log("refetchDwollaCustomer error", err);
        });
    }
  };

  const isDirectReimbursable =
    orgDwollaCustomerData?.orgDwollaCustomerInfo?.isDirectReimbursable ?? false;

  // This is an explicit check for false which indicates that this was an intentional choice
  const isDailyScheduleAllowed =
    orgDwollaCustomerData?.orgDwollaCustomerInfo?.isDailyScheduleAllowed !== false;

  useEffect(() => {
    setSelectedPolicy(isDirectReimbursable);
  }, [isDirectReimbursable]);

  const wizardModals = [
    {
      content: (
        <AddBankAccountModal
          authUser={authUser}
          customerID={customerID}
          isBusinessAccount={isPolicyView}
          refetchBankAccounts={refetchBankAccounts}
          setCustomerID={setCustomerID}
          successHandler={onAddBankAccountModalSuccess}
          errorHandler={onAddBankAccountModalError}
          onClose={handleAddBankAccountModalCancel}
        />
      ),
    },
  ];

  if (isPolicyView) {
    wizardModals.unshift({
      content: <WhitelistAchIdModal onCancel={handleAddBankAccountModalCancel} />,
    });
  }

  return (
    <TooltipProvider>
      {isPolicyView && hasReimbursementSchedulerFeautre && (
        <>
          <CenteredSection>
            <PageTitleStyled
              actions={getActions()}
              className="reimbursements-page-title"
              subTitle={
                "Choose between Indirect and Direct Reimbursement policies. A bank " +
                "account must be added and verified to enable direct reimbursement. " +
                "Also, please ensure the bank you are adding is a business account " +
                "which is intended to send funds."
              }
              subTitleOptions={{ restrictWidth: true }}
            >
              Policy
            </PageTitleStyled>
            <ReimbursementPolicy
              hasVerifiedBankAccount={hasVerifiedBankAccount}
              isDirectPolicyEnabled={isDirectReimbursable}
              isDailyScheduleAllowed={isDailyScheduleAllowed}
              orgID={orgID}
              refetchOrgDwollaCustomerInfo={refetchOrgDwollaCustomerInfo}
              selectedPolicy={selectedPolicy}
              setSelectedPolicy={setSelectedPolicy}
              paymentSchedule={orgDwollaCustomerData?.orgDwollaCustomerInfo?.paymentSchedule}
              loading={getOrgDwollaCustomerInfoLoading}
              disabled={!hasAdminAccess}
            />
            <BankAccountsTable
              dataSource={bankAccounts}
              loading={isFundingSourcesLoading}
              refetchBankAccounts={refetchBankAccounts}
              onVerifyMicroDepositsClick={onVerifyMicroDepositsClick}
              setIsDeleteBankAccountModalOpen={setIsDeleteBankAccountModalOpen}
              disabled={!hasAdminAccess}
            />
          </CenteredSection>
          {isVerifyBusinessModalOpen && (
            <VerifyBusinessModal
              orgID={orgID}
              customerID={customerID}
              dwollaCustomer={dwollaCustomer}
              setCustomerID={setCustomerID}
              showBeneficialOwners={showBeneficialOwners}
              setShowBeneficialOwners={setShowBeneficialOwners}
              refetchDwollaCustomer={refetchDwollaCustomer}
              onClose={onVerifyBusinessModalClose}
            />
          )}
        </>
      )}
      {isPolicyView && !hasReimbursementSchedulerFeautre && (
        <>
          <PageTitleStyledDeprecated
            actions={getActions()}
            className="reimbursements-page-title"
            subTitle={
              "Choose between Indirect and Direct Reimbursement policies. In the Indirect policy, reimbursement\n" +
              "for out of pocket expenses (OOP) takes place outside of Center. In the direct policy, approved OOP\n" +
              "expenses will be reimbursed via semi-monthly ACH deposits through Center. Bank accounts from\n" +
              "both parties must be added and verified to enable direct reimbursements."
            }
          >
            Policy
          </PageTitleStyledDeprecated>
          <Section>
            <Heading as="h5">Policies</Heading>
            <ReimbursementPolicyFormDeprecated
              id="policy-form"
              hasVerifiedBankAccount={hasVerifiedBankAccount}
              orgID={orgID}
              isDirectPolicyEnabled={isDirectReimbursable}
              refetchOrgDwollaCustomerInfo={refetchOrgDwollaCustomerInfo}
              disabled={!hasAdminAccess}
            />
            <BankAccountsTableDeprecated
              dataSource={bankAccounts}
              loading={isFundingSourcesLoading}
              refetchBankAccounts={refetchBankAccounts}
              onVerifyMicroDepositsClick={onVerifyMicroDepositsClick}
              setIsDeleteBankAccountModalOpen={setIsDeleteBankAccountModalOpen}
              disabled={!hasAdminAccess}
            />
          </Section>
          {isVerifyBusinessModalOpen && (
            <VerifyBusinessModal
              orgID={orgID}
              customerID={customerID}
              dwollaCustomer={dwollaCustomer}
              setCustomerID={setCustomerID}
              showBeneficialOwners={showBeneficialOwners}
              setShowBeneficialOwners={setShowBeneficialOwners}
              refetchDwollaCustomer={refetchDwollaCustomer}
              onClose={onVerifyBusinessModalClose}
            />
          )}
        </>
      )}
      {isSettingsView && (
        <>
          <PageTitleStyledDeprecated
            actions={getActions()}
            className="reimbursements-page-title"
            subTitle={
              "Add a personal bank account to receive payments for all approved\n" +
              "reimbursable expenses via direct deposit. Only one bank account can be\n" +
              "added at a time."
            }
          >
            Reimbursements
          </PageTitleStyledDeprecated>

          <Section>
            <Heading as="h5">Banks</Heading>
            <BankAccountsTableDeprecated
              dataSource={bankAccounts}
              loading={isFundingSourcesLoading}
              refetchBankAccounts={refetchBankAccounts}
              onVerifyMicroDepositsClick={onVerifyMicroDepositsClick}
              setIsDeleteBankAccountModalOpen={setIsDeleteBankAccountModalOpen}
            />
          </Section>
        </>
      )}
      {isBankAccountModalOpen && <Wizard>{wizardModals}</Wizard>}
      {isVerifyMDModalOpen && (
        <VerifyMicroDepositsModal
          onClose={onVerifyMDModalClose}
          onSuccess={onVerifyMDModalSuccess}
          onBlocked={onVerifyMDModalBlocked}
          haveMicroDepositsOccurred={haveMicroDepositsOccurred}
          bankAccountInfo={bankAccounts[0]}
        />
      )}
      {isDeleteBankAccountModalOpen && (
        <DeleteBankAccountModal
          id="bank-actions-delete-modal"
          setIsDeleteBankAccountModalOpen={setIsDeleteBankAccountModalOpen}
          bankAccountInfo={bankAccounts[0]}
          refetchBankAccounts={refetchBankAccounts}
          isDirectPolicyEnabled={isDirectReimbursable}
          refetchOrgDwollaCustomerInfo={refetchOrgDwollaCustomerInfo}
          isPolicyView={isPolicyView}
          orgID={orgID}
        />
      )}
    </TooltipProvider>
  );
};

ReimbursementsAddBankPage.propTypes = {
  authUser: PropTypes.object,
  location: PropTypes.object,
};

export default withAuthUser(ReimbursementsAddBankPage);
