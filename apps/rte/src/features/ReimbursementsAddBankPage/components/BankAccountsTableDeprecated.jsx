import { capitalize } from "lodash";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import MediaQuery from "react-responsive";
import styled from "styled-components";
import media from "styled-media-query";

import { Button, Ellipsis, Notifier, Table, Tooltip } from "@core/ui-legacy";

import CheckYes from "../../../assets/imgs/check-yes.svg?react";
import Blocked from "../../../assets/imgs/exclamation-circle.svg?react";
import Pending from "../../../assets/imgs/pending.svg?react";
import { MQBreakPoints } from "../../../common/core-refactor/MQBreakPoints";
import { UPDATE_DWOLLA_FUNDING_SOURCE } from "../../../services/graphql/mutations";
import EditableField from "./EditableField";

const { MOBILE } = MQBreakPoints;

const TableStyled = styled(Table)`
  .ant-empty-image {
    display: none;
  }

  .ant-empty-description {
    > span {
      margin-top: 0;
    }
  }

  td {
    ${media.lessThan("medium")`{
      font-size: 0.75rem;
    }
  `};
  }
`;

const TableInfoWrapperStyled = styled.span`
  display: flex;
  flex-direction: column;
  margin-top: 1.7rem;
`;

const TableInfoMessageStyled = styled.span`
  font-size: 1rem;
  line-height: 1.5rem;
  margin-top: 0.5rem;
`;

const BoldTitle = styled.div`
  font-weight: 600;
`;

const statusIconStyles = `
fill: none;
width: 1.125rem;
height: 1.125rem;
margin-right: 0.5rem;
`;

const StyledCheckYes = styled(CheckYes)`
  ${statusIconStyles};

  ${media.lessThan("medium")`{
    margin-right: 0;
   }
 `};
`;

const StyledPending = styled(Pending)`
  ${statusIconStyles};

  ${media.lessThan("medium")`{
    margin-right: 0;
   }
 `};
`;

const StyledBlocked = styled(Blocked)`
  ${statusIconStyles};

  ${media.lessThan("medium")`{
    margin-right: 0;
   }
 `};
`;

const MicroDepositsButton = styled(Button)`
  margin-left: 0.5rem;
`;

const BankAccountsTableDeprecated = ({
  dataSource,
  loading,
  onVerifyMicroDepositsClick,
  refetchBankAccounts,
  setIsDeleteBankAccountModalOpen,
  disabled,
}) => {
  const columns = (isMobile) => {
    const cols = [
      {
        title: "Bank",
        dataIndex: "bankName",
        className: isMobile ? "wrap-text" : "",
        render: (val, _rec) =>
          isMobile ? (
            <>
              <BoldTitle>{capitalize(val)}</BoldTitle>
              <EditableField
                text={_rec.name}
                options={{
                  id: _rec.id,
                  initialValue: _rec.name,
                }}
                renameFundingSource={renameFundingSource}
                disabled={disabled}
              />
            </>
          ) : (
            <Ellipsis lines={1}>
              <BoldTitle>{capitalize(val)}</BoldTitle>
            </Ellipsis>
          ),
      },
      {
        title: "Account Name",
        dataIndex: "name",
        hideOnSmall: true,
        className: isMobile ? "wrap-text" : "",
        render: (val, _rec) => (
          <EditableField
            text={val}
            options={{
              id: _rec.id,
              initialValue: _rec.name,
            }}
            renameFundingSource={renameFundingSource}
            disabled={disabled}
          />
        ),
      },
      {
        title: isMobile ? "Type" : "Account Type",
        dataIndex: "bankAccountType",
        hideOnSmall: false,
        className: isMobile ? "wrap-text" : "",
        render: (val, _rec) => capitalize(val),
      },
      {
        title: "Status",
        dataIndex: "status",
        render: (val, _rec) => {
          const verified = val === "verified";
          const unverified =
            val === "unverified" &&
            _rec._links.failedVerificationMicroDeposits === null &&
            _rec._links.microDeposits;
          const isVerifiable = unverified && _rec._links.verifyMicroDeposits;
          const blocked =
            val === "unverified" && _rec._links.failedVerificationMicroDeposits !== null;

          if (verified) {
            return (
              <>
                <StyledCheckYes role="img" />
                {capitalize(val)}
              </>
            );
          }

          if (unverified) {
            const buttonNode = (
              <>
                <StyledPending role="img" />
                {isMobile ? null : "Pending"}
                <MicroDepositsButton
                  type="quaternary"
                  onClick={() => onVerifyMicroDepositsClick()}
                  disabled={!isVerifiable || disabled}
                  id="verify-micro-deposits-btn"
                >
                  Verify
                </MicroDepositsButton>
              </>
            );
            return isVerifiable ? (
              buttonNode
            ) : (
              <Tooltip
                overlayStyle={{ minWidth: "21.875rem" }}
                title={`The micro-deposits have not completed yet. The micro-deposits take 1-3 days to show in your account.
                      Please check your bank statement and try again later.`}
                placement="top"
              >
                {buttonNode}
              </Tooltip>
            );
          }

          if (blocked) {
            return (
              <>
                <Tooltip
                  overlayStyle={{ minWidth: "21.875rem" }}
                  title="You’ve reached the max attempts allowed. This account has been blocked. In order to retry, delete the bank account, and re-add for verification after 48 hours."
                  placement="top"
                >
                  <StyledBlocked role="img" id="blocked-funding-source-icon" />
                </Tooltip>
                {isMobile ? null : "Blocked"}
              </>
            );
          }

          return capitalize(val);
        },
      },
      {
        key: "actions",
        width: "4%",
        className: isMobile ? "wrap-text" : "",
        hideOnSmall: false,
        render: () => (
          <Button
            id="bank-actions-btn-delete"
            type="deny"
            icon="delete"
            onClick={() => setIsDeleteBankAccountModalOpen(true)}
            disabled={disabled}
          >
            {isMobile ? null : "Delete account "}
          </Button>
        ),
      },
    ];

    return cols.filter(({ hideOnSmall = false }) => !(isMobile && hideOnSmall));
  };

  const renderEmptyState = () => (
    <TableInfoWrapperStyled>
      <TableInfoMessageStyled>You have no verified bank accounts.</TableInfoMessageStyled>
    </TableInfoWrapperStyled>
  );

  const [updateFundingSource] = useMutation(UPDATE_DWOLLA_FUNDING_SOURCE, {
    onCompleted: () => {
      refetchBankAccounts();
    },
    onError: () => {
      Notifier.notification({
        type: "error",
        message: "Rename funding source",
        description: "Failed to rename funding source. Please try again.",
        duration: 0,
      });
    },
  });

  const renameFundingSource = async (fundingSourceID, name) => {
    await updateFundingSource({
      variables: {
        fundingSourceID,
        name,
      },
    });
  };

  return (
    <MediaQuery {...MOBILE}>
      {(isMobile) => (
        <TableStyled
          id="bank-accounts-table"
          dataSource={dataSource}
          columns={columns(isMobile)}
          showHeader
          emptyStateParams={{
            description: renderEmptyState(),
          }}
          loading={loading}
          rowKey={(record) => record.id}
        />
      )}
    </MediaQuery>
  );
};

BankAccountsTableDeprecated.propTypes = {
  dataSource: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string,
      bankName: PropTypes.string,
      accountName: PropTypes.string,
      type: PropTypes.string,
      status: PropTypes.oneOf(["verified", "unverified"]),
      _links: PropTypes.shape({
        initiateMicroDeposits: PropTypes.object,
        verifyMicroDeposits: PropTypes.object,
        failedVerificationMicroDeposits: PropTypes.object,
      }),
    }),
  ),
  loading: PropTypes.bool,
  onVerifyMicroDepositsClick: PropTypes.func,
  refetchBankAccounts: PropTypes.func,
  setIsDeleteBankAccountModalOpen: PropTypes.func,
  disabled: PropTypes.bool,
};

export default BankAccountsTableDeprecated;
