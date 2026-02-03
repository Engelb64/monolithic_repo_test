import { Fragment, useCallback, useState } from "react";
import gql from "graphql-tag";
import { isNil } from "lodash";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import { useApolloClient, useQuery } from "react-apollo";
import MediaQuery from "react-responsive";
import styled, { css } from "styled-components";

import { ConstrainablePermissionGroups, Permissions, RoleCode } from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";
import {
  Avatar,
  Badge,
  Button,
  FormattedNumber,
  Icon,
  Notifier,
  OverlineLabel,
  Tag,
  Tooltip,
} from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import ScheduleImage from "../../assets/imgs/schedule.svg?react";
import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import { PaginationCss } from "../../common/styles";
import UserListCardInfoColumn from "../../components/CardInfoColumn/UserListCardInfoColumn";
import ComponentError from "../../components/ComponentError";
import { useCheckRestrictions } from "../../components/RestrictedPermissionsModal/hooks";
import Table from "../../components/Table";
import UndeliverableTooltip from "../../components/UndeliverableTooltip";
import SetDefaultApproverModal, {
  DefaultApproverModalActions,
} from "../../components/UserModals/SetDefaultApproverModal";
import { GET_FLAGS } from "../../services/graphql/queries";
import { activateCard } from "../../services/rest/api";
import { canIssueCards, getPrimaryCard } from "../../utils";
import { EmailStatuses } from "../../utils/constants";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import Actions from "./Actions";

const { TABLET_LANDSCAPE } = MQBreakPoints;

const getCellStyle = (isDim, virtualMultiCardEnabled) => {
  if (isDim) {
    return virtualMultiCardEnabled ? Colors.monumental : Colors.navy_alpha_40;
  }

  return "inherit";
};

const ScheduleStyled = styled.span`
  color: ${Colors.dark_gray} !important;
  font-size: 0.75rem;
  margin-left: 0.25rem;
`;

const CellStyled = styled.span`
  button {
    height: auto;
  }

  ${({ float }) =>
    float &&
    css`
      float: ${float};
    `}

  color: ${({ isDim, userStatus, virtualMultiCardEnabled }) =>
    getCellStyle(isDim || userStatus === "deactivated", virtualMultiCardEnabled)} !important;
`;

const LinkStyled = styled.a`
  color: ${Colors.link_blue} !important;
  text-decoration: underline;

  :hover {
    text-decoration: underline;
  }

  :focus {
    text-decoration: underline;
    outline: 2px solid ${Colors.link_blue};
    outline-offset: 2px;
  }
`;

const IconStyled = styled(Icon)`
  vertical-align: 0.0625rem !important;
  color: ${Colors.danger_red} !important;
`;

const CardProcess = styled.div`
  font-style: italic;
  color: ${Colors.monumental};
`;

const CardStatusLabelStyled = styled.div`
  text-transform: uppercase;
  color: ${Colors.monumental};
  font-size: 0.625rem;
`;

const CardLimit = styled.div`
  font-size: 0.75rem;
  font-weight: 400;
  color: ${Colors.midnight};
`;

const NameTypeWrapper = styled.div`
  display: flex;
  flex-direction: column;
`;

const FullName = sansProps(styled, {
  isDeactivated: true,
  virtualMultiCardEnabled: true,
})("span")`
${css`
  font-weight: 600;
  color: ${({ isDeactivated }) => (isDeactivated ? Colors.monumental : Colors.midnight)};

  ${({ virtualMultiCardEnabled }) =>
    virtualMultiCardEnabled &&
    css`
      font-size: 1rem;
    `}
`}
`;

const UserType = sansProps(styled, { isDeactivated: true })("span")`
  font-weight: 350;
  font-size: 12px;
  line-height: 20px;
  color: ${Colors.dark_gray};
`;

const DeactivatedTag = styled(Tag)`
  && {
    color: ${Colors.monumental};
    font-size: 0.6rem;
    font-weight: bold;
    margin-left: 0.5rem;
    padding: 0;
    text-transform: uppercase;
    border: none;
    background-color: transparent;
  }
`;

const ParagraphStyled = styled.p`
  color: ${Colors.monumental};
  font-size: 0.75rem;
`;

const StyledButton = styled(Button)`
  padding: 0;
`;

const WrapperDiv = styled.div`
  height: 3rem;
`;

const TableStyled = styled(Table)`
  ${({ virtualMultiCardEnabled }) =>
    virtualMultiCardEnabled &&
    css`
      .ant-table-tbody > tr > td {
        border-bottom: 1px solid ${Colors.fog_gray} !important;
        transition: none;
      }

      .clickable-cell:not(th) {
        cursor: pointer;

        span {
          cursor: pointer;
        }
      }

      ${PaginationCss}
    `}

  .ant-pagination:last-child {
    margin-bottom: 0;
  }
`;

const CardInfo = ({ card, record }) => {
  const [isLoading, setIsLoading] = useState(false);
  const client = useApolloClient();
  const cardReferenceId = card?.cardReferenceID.slice(-16);
  const fullName = record?.fullName;
  const handleActivateCard = useCallback(async () => {
    if (!cardReferenceId) return;
    try {
      setIsLoading(true);
      const res = await activateCard({ cardToken: cardReferenceId });
      client.writeFragment({
        id: `Card:${res.ID}`,
        fragment: gql`
          fragment card on Card {
            cardReferenceID
            statusCode
            statusLabel
          }
        `,
        data: {
          statusCode: "Open",
          statusLabel: "Active",
          cardReferenceID: res.cardToken,
        },
      });
      client.writeFragment({
        id: `CardInfo:${card.cardInfo.ID}`,
        fragment: gql`
          fragment cardInfo on CardInfo {
            isRequested
            isLocked
            isClosed
            activeState
          }
        `,
        data: {
          isRequested: false,
          isLocked: false,
          activeState: true,
        },
      });
      Notifier.notification({
        type: "success",
        message: "Card Activation",
        description: `Successfully activated card for ${fullName}`,
      });
    } catch {
      Notifier.notification({
        type: "error",
        message: "Card Activation",
        description: `Failed to activate card for ${fullName}`,
      });
    } finally {
      setIsLoading(false);
    }
  }, [cardReferenceId, fullName, client, card.cardInfo.ID]);

  return (
    <WrapperDiv>
      <StyledButton loading={isLoading} type="blue-link" onClick={handleActivateCard}>
        {isLoading ? "" : "Activate Card"}
      </StyledButton>
      <ParagraphStyled>{card?.displayLabel}</ParagraphStyled>
    </WrapperDiv>
  );
};
CardInfo.propTypes = {
  card: PropTypes.object,
  record: PropTypes.object,
};
const UserList = ({
  users: userData,
  cardPrograms,
  sortChange,
  loading,
  error,
  currencyCode,
  toggles,
  authUser,
  onIssueCard,
  onIssueReplacementCard,
  onSetCardStatus,
  onUpdateCardLimit,
  onViewUser,
  onEditCards,
  onEditUser,
  onSendWelcomeEmail,
  onDeactivate,
  onApproverAssign,
  paginationParams,
  rowSelection,
  sorter,
  statusFilter,
  onFilterChange,
  isInSandboxTools,
  virtualMultiCardEnabled,
  cardInfoColumnData,
  cardInfoColumnLoading,
}) => {
  const { loading: loadingFlags } = useQuery(GET_FLAGS, {
    fetchPolicy: "network-only",
  });
  const [defaultApproverModalState, setDefaultApproverModalState] = useState();

  const approverPlannerEnabled = useFlag("release-effective-approver");

  const handleSetDefaultApproverSuccess = (notificationParams) => {
    setDefaultApproverModalState();
    Notifier.notification({
      type: "success",
      ...notificationParams,
    });
  };

  const checkRestrictions = useCheckRestrictions();

  const hasEditAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.users.edit],
  });

  const filters = [
    {
      index: 1,
      text: "Card limit high to low",
      value: "cardLimit|descend",
    },
    {
      index: 2,
      text: "Card limit low to high",
      value: "cardLimit|ascend",
    },
    {
      index: 3,
      text: "Card status relevance high to low",
      value: "cardStatus|descend",
    },
    {
      index: 4,
      text: "Card status relevance low to high",
      value: "cardStatus|ascend",
    },
  ];

  const renderTable = () => {
    const wrapCell = (rec, content, isDim = false, float = undefined) => (
      <CellStyled
        {...{
          userStatus: rec.status,
          isDim,
          virtualMultiCardEnabled,
          float,
        }}
      >
        {content}
      </CellStyled>
    );

    const getColumns = (isMobile) => {
      const renderCardStatus = (rec, options) => {
        const { ID, cardItems, cardOrdering, loginRestricted } = rec;
        const primaryCard = getPrimaryCard(cardItems);
        const canIssue = canIssueCards(cardPrograms, primaryCard);

        if (primaryCard) {
          const {
            statusLabel,
            displayLabel,
            cardInfo: { isLocked, hasReissued, isRequested },
          } = primaryCard;
          const cardStatus = isRequested && !hasReissued ? statusLabel : displayLabel;
          if (options?.shouldProvision) {
            return <CardInfo record={rec} card={primaryCard} />;
          }
          return (
            <>
              {isLocked ? (
                <IconStyled type="lock" theme="filled" />
              ) : (
                <Badge status={isRequested ? "default" : "success"} />
              )}
              {isLocked ? ` ${cardStatus}` : cardStatus}
              {hasReissued && <CardStatusLabelStyled>Replacement Issued</CardStatusLabelStyled>}
            </>
          );
        }
        if (cardOrdering?.status === "pending") {
          return <CardProcess>Card order processing</CardProcess>;
        }

        if (loginRestricted) {
          return <CardProcess>No Center access</CardProcess>;
        }

        if (
          cardOrdering?.status === "cardApprovalRequested" &&
          !isNil(cardOrdering?.cardApprovalRequestID)
        ) {
          return <CardProcess>Card requested</CardProcess>;
        }

        return (
          canIssue && (
            <LinkStyled
              id={`issue-card-${ID}`}
              onClick={(e) => {
                e.stopPropagation();

                onIssueCard(rec);
              }}
              data-testid={`issue-card-${ID}`}
            >
              Issue card
            </LinkStyled>
          )
        );
      };

      const hasGuestTravelerToggle = toggles.includes("web.ui.travel.guestTraveler");

      const cols = [
        {
          title: "Employee",
          dataIndex: "fullName",
          key: "fullName",
          className: `${virtualMultiCardEnabled ? "clickable-cell " : ""}wrap-text`,
          width: virtualMultiCardEnabled ? undefined : "30%",
          onCellClick: virtualMultiCardEnabled ? (user) => onViewUser(user.ID) : undefined,
          onHeaderCell: () => ({
            tabIndex: 0,
            role: "button",
            "aria-label":
              sorter?.columnKey === "fullName" && sorter.order
                ? `Sorted by employee ${sorter.order === "ascend" ? "ascending" : "descending"}. Press Enter or Space to change sort order.`
                : "Sort by employee",
            "aria-sort": (() => {
              if (sorter?.columnKey === "fullName") {
                return sorter.order === "ascend" ? "ascending" : "descending";
              }
              return "none";
            })(),
            onKeyDown: (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                event.currentTarget.click();
              }
            },
          }),
          render: (val, rec) => {
            const archivedStyleAvatar = rec.archived
              ? {
                  color: Colors.monumental,
                  borderColor: Colors.monumental,
                }
              : {};
            const content = (
              <Avatar
                name={val}
                value={val}
                userColor={rec.avatarBackgroundColor}
                label={
                  <NameTypeWrapper>
                    <FullName
                      {...{
                        isDeactivated: rec.archived,
                        virtualMultiCardEnabled,
                      }}
                    >
                      {val}
                      {rec.archived && <DeactivatedTag>Deactivated</DeactivatedTag>}
                      {rec.emailStatus === EmailStatuses.undeliverable && (
                        <UndeliverableTooltip undeliverableReason={rec.undeliverableReason} />
                      )}
                    </FullName>
                    {hasGuestTravelerToggle && (
                      <UserType>
                        {rec.roles.includes(RoleCode.guestTraveler) ? "Guest Traveler" : "Employee"}
                      </UserType>
                    )}
                  </NameTypeWrapper>
                }
                userID={rec.ID}
                ellipsis={{ lines: 1 }}
                styleAvatar={{
                  display: isMobile ? "none" : "inline-block",
                  ...archivedStyleAvatar,
                }}
                onClick={
                  isInSandboxTools || virtualMultiCardEnabled ? undefined : () => onViewUser(rec.ID)
                }
                data-testid="user-link"
              />
            );
            return wrapCell(rec, content);
          },
          sorter: () => {},
          sortOrder: sorter?.columnKey === "fullName" && sorter.order,
        },
        {
          title: "Default cost center",
          dataIndex: "defaultCostCenter.name",
          key: "defaultCostCenter",
          width: virtualMultiCardEnabled ? undefined : "44%",
          className: `${virtualMultiCardEnabled ? "clickable-cell " : ""}wrap-text`,
          hideOnSmall: true,
          onCellClick: virtualMultiCardEnabled ? (user) => onViewUser(user.ID) : undefined,
          onHeaderCell: () => ({
            tabIndex: 0,
            role: "button",
            "aria-label":
              sorter?.columnKey === "defaultCostCenter" && sorter.order
                ? `Sorted by default cost center ${
                    sorter.order === "ascend" ? "ascending" : "descending"
                  }. Press Enter or Space to change sort order.`
                : "Sort by default cost center",
            "aria-sort": (() => {
              if (sorter?.columnKey === "defaultCostCenter") {
                return sorter.order === "ascend" ? "ascending" : "descending";
              }
              return "none";
            })(),
            onKeyDown: (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                event.currentTarget.click();
              }
            },
          }),
          render: (val, rec) => {
            if (rec.archived) {
              return null;
            }
            const content = val || "Unassigned";
            return wrapCell(rec, content, !val);
          },
          sorter: () => {},
          sortOrder: sorter?.columnKey === "defaultCostCenter" && sorter.order,
        },
        {
          title: "Default approver",
          dataIndex: "defaultApprover.name",
          key: "defaultApprover",
          width: virtualMultiCardEnabled ? undefined : "24%",
          hideOnSmall: true,
          className: virtualMultiCardEnabled ? "clickable-cell" : undefined,
          onCellClick: virtualMultiCardEnabled ? (user) => onViewUser(user.ID) : undefined,
          onHeaderCell: () => ({
            tabIndex: 0,
            role: "button",
            "aria-label":
              sorter?.columnKey === "defaultApprover" && sorter.order
                ? `Sorted by default approver ${
                    sorter.order === "ascend" ? "ascending" : "descending"
                  }. Press Enter or Space to change sort order.`
                : "Sort by default approver",
            "aria-sort": (() => {
              if (sorter?.columnKey === "defaultApprover") {
                return sorter.order === "ascend" ? "ascending" : "descending";
              }
              return "none";
            })(),
            onKeyDown: (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                event.currentTarget.click();
              }
            },
          }),
          render: (val, rec) => {
            if (rec.archived) {
              return null;
            }

            const noApproverText = virtualMultiCardEnabled ? "Unassigned" : "No approver selected";

            const content = val || noApproverText;

            return (
              <>
                {wrapCell(rec, content, !val)}
                {approverPlannerEnabled &&
                  rec.defaultApproverSchedule?.map((schedule) => {
                    const name = schedule?.defaultApprover?.name || "Unassigned";
                    return (
                      name && (
                        <Fragment key={`schedule ${schedule?.ID}`}>
                          <br />
                          <Tooltip
                            title={`${name} will be set as the approver effective ${moment(
                              schedule?.effectiveDate,
                            ).format("MMM D, yyyy")}.`}
                          >
                            <ScheduleImage />
                          </Tooltip>
                          <ScheduleStyled>{name}</ScheduleStyled>
                        </Fragment>
                      )
                    );
                  })}
              </>
            );
          },
          sorter: () => {},
          sortOrder: sorter?.columnKey === "defaultApprover" && sorter.order,
        },
        {
          title: "Card info",
          key: "cardStatus",
          width: virtualMultiCardEnabled ? undefined : "18%",
          filterMultiple: false,
          filteredValue: statusFilter,
          filterDropdown: virtualMultiCardEnabled
            ? undefined
            : (event) => (
                <ul>
                  {filters.map((item) => (
                    <li key={item.index}>
                      <button
                        type="button"
                        className={
                          statusFilter.includes(item.value) ? "filter-items-active" : "filter-items"
                        }
                        onClick={() => {
                          event.confirm();
                          onFilterChange(item.value);
                        }}
                      >
                        {item.text}
                      </button>
                    </li>
                  ))}
                </ul>
              ),
          className: virtualMultiCardEnabled ? "clickable-cell" : undefined,
          onCellClick: virtualMultiCardEnabled ? (user) => onViewUser(user.ID) : undefined,
          render: (_, rec) => {
            if (virtualMultiCardEnabled) {
              return (
                <UserListCardInfoColumn
                  user={rec}
                  loading={cardInfoColumnLoading}
                  cardCount={cardInfoColumnData.cardsByUserID[rec.ID] ?? 0}
                  pendingCardRequestCount={cardInfoColumnData.cardRequestsByUserID[rec.ID] ?? 0}
                  actionLabel="Issue card"
                  onAction={onIssueCard}
                />
              );
            }

            // TODO: Need to change in v2
            if (rec.archived) {
              return wrapCell(rec, "Closed", rec.archived);
            }
            const primaryCard = getPrimaryCard(rec.cardItems);
            const cardLimit = primaryCard ? (
              <CardLimit>
                <FormattedNumber
                  value={primaryCard.limit}
                  currencyCode={currencyCode}
                  decimalPrecision={0}
                />
                {` card limit`}
              </CardLimit>
            ) : null;
            const shouldProvision =
              isInSandboxTools && primaryCard?.statusCode === "IssuedInactive";
            const content =
              primaryCard && !shouldProvision ? (
                <OverlineLabel
                  label={wrapCell(rec, cardLimit, true)}
                  text={renderCardStatus(rec)}
                  styleText={{
                    fontSize: "0.75rem",
                    fontWeight: "400",
                    color: Colors.monumental,
                  }}
                />
              ) : (
                renderCardStatus(rec, { shouldProvision })
              );
            return wrapCell(rec, content);
          },
        },
        ...(isInSandboxTools
          ? []
          : [
              {
                key: "actions",
                width: "4%",
                hideOnSmall: false,
                render: (_, rec) => {
                  const content = (
                    <Actions
                      user={rec}
                      authUser={authUser}
                      cardInfoColumnData={cardInfoColumnData}
                      cardPrograms={cardPrograms}
                      onEditUser={onEditUser}
                      onDeactivate={onDeactivate}
                      onEditCards={onEditCards}
                      onIssueReplacementCard={onIssueReplacementCard}
                      onViewUser={onViewUser}
                      onSendWelcomeEmail={onSendWelcomeEmail}
                      onSetCardStatus={onSetCardStatus}
                      onUpdateCardLimit={onUpdateCardLimit}
                      setDefaultApproverModalState={setDefaultApproverModalState}
                      toggles={toggles}
                      virtualMultiCardEnabled={virtualMultiCardEnabled}
                    />
                  );
                  return wrapCell(
                    rec,
                    content,
                    false,
                    virtualMultiCardEnabled ? "right" : undefined,
                  );
                },
              },
            ]),
      ];
      return cols.filter(({ hideOnSmall = false }) => !(isMobile && hideOnSmall));
    };

    return (
      <MediaQuery {...TABLET_LANDSCAPE}>
        {(mqMatches) => (
          <TableStyled
            id="users-table"
            dataSource={userData}
            columns={getColumns(mqMatches)}
            rowKey="ID"
            onChange={sortChange}
            loading={loading || loadingFlags}
            emptyStateParams={{ description: "No users yet" }}
            paginationParams={paginationParams}
            rowSelection={
              isInSandboxTools
                ? undefined
                : {
                    ...rowSelection,
                    getCheckboxProps: (record) => ({
                      disabled: record.archived || !hasEditAccess, // Column configuration not to be checked
                      style: { display: record.archived && "none" },
                    }),
                  }
            }
            multiselectParams={
              isInSandboxTools
                ? undefined
                : {
                    renderActions: (params) => (
                      <>
                        <Button
                          key="set-default-approver-btn"
                          id="set-default-approver-btn"
                          icon={null}
                          type="primary"
                          disabled={false}
                          data-testid="set-default-approver-btn"
                          size="large"
                          onClick={() =>
                            checkRestrictions({
                              permissionGroup: ConstrainablePermissionGroups.users,
                              entities: params.selectedItems,
                              permission: Permissions.users.edit,
                              onProceed: (usersForUpdate) => {
                                setDefaultApproverModalState({
                                  ...params,
                                  selectedItems: usersForUpdate,
                                  action: DefaultApproverModalActions.setBatch,
                                });
                              },
                            })
                          }
                        >
                          Edit default approver
                        </Button>
                        {approverPlannerEnabled && (
                          <Button
                            key="schedule-default-approver-btn"
                            id="schedule-default-approver-btn"
                            icon={null}
                            type="primary"
                            disabled={false}
                            data-testid="schedule-default-approver-btn"
                            size="large"
                            onClick={() =>
                              checkRestrictions({
                                permissionGroup: ConstrainablePermissionGroups.users,
                                entities: params.selectedItems,
                                permission: Permissions.users.edit,
                                onProceed: (usersForUpdate) => {
                                  setDefaultApproverModalState({
                                    ...params,
                                    selectedItems: usersForUpdate,
                                    action: DefaultApproverModalActions.scheduleBatch,
                                  });
                                },
                              })
                            }
                          >
                            Schedule approver
                          </Button>
                        )}
                      </>
                    ),
                    selectedLabelSingular: "employee selected",
                    selectedLabelPlural: "employees selected",
                  }
            }
            virtualMultiCardEnabled={virtualMultiCardEnabled}
          />
        )}
      </MediaQuery>
    );
  };

  if (error) return <ComponentError size="large" />;
  return (
    <>
      {renderTable()}
      {defaultApproverModalState?.action && (
        <SetDefaultApproverModal
          selectedUsers={defaultApproverModalState.selectedItems}
          action={defaultApproverModalState.action}
          onOk={handleSetDefaultApproverSuccess}
          onCancel={setDefaultApproverModalState}
          onComplete={(result) => {
            onApproverAssign(result);
            defaultApproverModalState.onComplete?.(result);
          }}
        />
      )}
    </>
  );
};

UserList.propTypes = {
  users: PropTypes.array,
  cardPrograms: PropTypes.array,
  currencyCode: PropTypes.string,
  toggles: PropTypes.array,
  loading: PropTypes.bool,
  error: PropTypes.object,
  authUser: PropTypes.object,
  onIssueCard: PropTypes.func,
  onIssueReplacementCard: PropTypes.func,
  onSetCardStatus: PropTypes.func,
  onUpdateCardLimit: PropTypes.func,
  onViewUser: PropTypes.func,
  onEditUser: PropTypes.func,
  onEditCards: PropTypes.func,
  onSendWelcomeEmail: PropTypes.func,
  onDeactivate: PropTypes.func,
  onApproverAssign: PropTypes.func,
  paginationParams: PropTypes.object,
  rowSelection: PropTypes.object,
  sortChange: PropTypes.func,
  sorter: PropTypes.object,
  statusFilter: PropTypes.array,
  onFilterChange: PropTypes.func,
  isInSandboxTools: PropTypes.bool,
  virtualMultiCardEnabled: PropTypes.bool,
  cardInfoColumnData: PropTypes.object,
  cardInfoColumnLoading: PropTypes.bool,
};

export default UserList;
