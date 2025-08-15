import { PureComponent } from "react";
import gql from "graphql-tag";
import PropTypes from "prop-types";
import { Mutation, Query } from "react-apollo";
import MediaQuery from "react-responsive";
import styled from "styled-components";

import { Actions, Badge, Col, OverlineLabel, Row, Spin, Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import ComponentError from "../../components/ComponentError";
import EditableCell from "../../components/EditableCell";
import Link from "../../components/Link";
import * as Routes from "../../utils/routes";

const { TABLET_LANDSCAPE } = MQBreakPoints;

const GET_BANK_ACCOUNTS = gql`
  query bankAccounts($orgId: ID) {
    bankAccounts(orgId: $orgId) {
      ID
      nickname
      accountNumber
      autoDepositEnabled
      verification
    }
  }
`;

const UPDATE_BANK_ACCOUNT = gql`
  mutation updateBankAccount($id: ID!, $nickname: String!, $orgId: ID) {
    updateBankAccount(id: $id, nickname: $nickname, orgId: $orgId) {
      ID
      nickname
    }
  }
`;

const AcntStatus = {
  AUTO_VERIFIED: "autoVerified",
  MICRO_VERIFIED: "microTransfersVerified",
  NOT_VERIFIED: "notVerified",
  PENDING: "microTransfersVerificationInProgress",
  BLOCKED: "blocked",
};

const Status = styled(Badge)`
  .ant-badge-status-text {
    color: ${Colors.monumental} !important;
  }
`;

const OverlineLabelStyled = styled(OverlineLabel)`
  margin-bottom: 12px;
`;

const ActionsStyled = styled(Actions)`
  justify-content: flex-end;
  flex-wrap: nowrap;
`;

const ActionBtn = styled.button`
  background-color: transparent;
  border: 0;
  cursor: pointer;
  padding: 0;

  :focus {
    outline: none;
  }

  :hover {
    opacity: 0.8;
  }
`;

const BlueBtn = styled(ActionBtn)`
  color: ${Colors.link_blue};
`;

const RedBtn = styled(ActionBtn)`
  color: ${Colors.danger_red};
`;

const GreyText = styled.span`
  color: ${Colors.monumental};
`;

const EditableCellStyled = styled(EditableCell)`
  min-width: 80px;
  margin: -3px 0;
`;

class LinkedAccountsList extends PureComponent {
  renderAccountStatus = (status) => {
    switch (status) {
      case AcntStatus.AUTO_VERIFIED:
      case AcntStatus.MICRO_VERIFIED:
        return <Status status="success" text="Verified" />;
      case AcntStatus.PENDING:
        return <Status status="warning" text="Pending" />;
      case AcntStatus.BLOCKED:
        return <Status status="error" text="Blocked" />;
      case AcntStatus.NOT_VERIFIED:
        return <Status status="default" text="Not Verified" />;
      default:
        return null;
    }
  };

  handleAccountAction = (account, action) => {
    const { onAccountAction } = this.props;
    if (onAccountAction) onAccountAction(account, action);
  };

  renderActions = (account) => {
    let items;
    const verify = (
      <BlueBtn
        id="verify-linked-accounts-bnt"
        key="verify-linked-accounts-bnt"
        onClick={() => this.handleAccountAction(account, "verify")}
      >
        Verify
      </BlueBtn>
    );
    const help = (
      <Link
        id="help-link-linked-accounts"
        key="help-link-linked-accounts"
        href={Routes.CONTACT_SUPPORT}
        target="_blank"
      >
        Help
      </Link>
    );
    const remove = (
      <RedBtn
        id="remove-linked-accounts-bnt"
        key="remove-linked-accounts-bnt"
        onClick={() => this.handleAccountAction(account, "remove")}
      >
        Remove
      </RedBtn>
    );
    switch (account.verification) {
      case AcntStatus.AUTO_VERIFIED:
      case AcntStatus.MICRO_VERIFIED:
        items = [remove];
        break;
      case AcntStatus.PENDING:
        items = [verify, remove];
        break;
      case AcntStatus.BLOCKED:
        items = [help, remove];
        break;
      case AcntStatus.NOT_VERIFIED:
        items = [verify];
        break;
      default:
        items = [];
        break;
    }
    return <ActionsStyled items={items} />;
  };

  renderExpandedRow = (account) => {
    const cloneAccount = { ...account };
    const { accountNumber, autoDepositEnabled } = account;
    const styleLabel = { fontSize: "0.75rem", fontWeight: 700 };
    const styleText = {
      fontSize: "0.875rem",
      fontWeight: "normal",
      color: Colors.midnight,
    };
    return (
      <Row>
        <Col xs={24}>
          <OverlineLabelStyled
            label="Account Number"
            text={accountNumber}
            styleLabel={styleLabel}
            styleText={styleText}
          />
          {autoDepositEnabled && (
            <OverlineLabelStyled
              label="Auto-deposit"
              text="Enabled"
              styleLabel={styleLabel}
              styleText={styleText}
            />
          )}
          {this.renderActions(cloneAccount)}
        </Col>
      </Row>
    );
  };

  onNameChanged = (id, oldnickname, nickname, updateBankAccount) => {
    // if (oldnickname === nickname) return;
    updateBankAccount({ variables: { id, nickname } });
  };

  columns = [
    {
      title: "Nickname",
      dataIndex: "nickname",
      key: "nickname",
      className: "wrap-text",
      render: (val, record) => (
        <Mutation mutation={UPDATE_BANK_ACCOUNT}>
          {(updateBankAccount) => (
            <EditableCellStyled
              value={val}
              onChange={(newValue) =>
                this.onNameChanged(record.ID, val, newValue, updateBankAccount)
              }
            />
          )}
        </Mutation>
      ),
    },
    {
      title: "Account Number",
      dataIndex: "accountNumber",
      key: "accountNumber",
      hideOnSmall: true,
      render: (val) => <GreyText>{val}</GreyText>,
    },
    {
      title: "Status",
      dataIndex: "verification",
      key: "verification",
      render: (val) => this.renderAccountStatus(val),
    },
    {
      title: "Auto-deposit",
      dataIndex: "autoDepositEnabled",
      key: "autoDepositEnabled",
      hideOnSmall: true,
      render: (val) => val && <GreyText>Enabled</GreyText>,
    },
    {
      key: "action",
      hideOnSmall: true,
      render: (val, account) => this.renderActions(account),
    },
  ];

  getResponsiveColumns = (isMobile) =>
    this.columns.filter(({ hideOnSmall = false }) => !(isMobile && hideOnSmall));

  render() {
    return (
      <Query query={GET_BANK_ACCOUNTS} fetchPolicy="cache-and-network">
        {({ loading, error, data = {} }) => {
          if (error) return <ComponentError size="large" />;
          const isLoading = !data?.bankAccounts && loading;
          return (
            <Spin spinning={isLoading} bordered>
              <MediaQuery {...TABLET_LANDSCAPE}>
                {(mqMatches) => (
                  <Table
                    dataSource={data?.bankAccounts || []}
                    columns={this.getResponsiveColumns(mqMatches)}
                    rowKey="ID"
                    expandedRowRender={
                      mqMatches ? (account) => this.renderExpandedRow(account) : null
                    }
                    emptyStateParams={{
                      description: "No bank accounts linked yet",
                    }}
                  />
                )}
              </MediaQuery>
            </Spin>
          );
        }}
      </Query>
    );
  }
}

LinkedAccountsList.propTypes = {
  onAccountAction: PropTypes.func,
};

export default LinkedAccountsList;
