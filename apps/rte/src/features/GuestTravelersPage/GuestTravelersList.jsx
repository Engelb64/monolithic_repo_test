import { isNil, kebabCase } from "lodash";
import PropTypes from "prop-types";
import MediaQuery from "react-responsive";
import styled from "styled-components";

import { RoleCode } from "@core/access-checker";
import {
  Avatar,
  Badge,
  Dropdown,
  FormattedNumber,
  Icon,
  Menu,
  OverlineLabel,
  Tag,
} from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import EllipsisImage from "../../assets/imgs/ellipsis_bg_gray.svg?react";
import EllipsisImageOld from "../../assets/imgs/ellipsis.svg?react";
import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import { userHasFeatures } from "../../common/userHasFeatures";
import CardInfoColumn from "../../components/CardInfoColumn";
import ComponentError from "../../components/ComponentError";
import UndeliverableTooltip from "../../components/UndeliverableTooltip";
import { canIssueCards, getPrimaryCard } from "../../utils";
import { EmailStatuses } from "../../utils/constants";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import featureFlags from "../../utils/featureFlags";
import { DefaultApproverLabel, TableStyled } from "./styles";

const { TABLET_LANDSCAPE } = MQBreakPoints;

const getCellStyle = (isDim) => (isDim ? Colors.navy_alpha_40 : "inherit");

const CellStyled = styled.span`
  color: ${({ isDim, userStatus }) =>
    getCellStyle(isDim || userStatus === "deactivated")} !important;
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

const ActionBtn = styled.div`
  cursor: pointer;
  width: 2.5rem;
  text-align: center;
`;

const FullName = sansProps(styled, { isDeactivated: true })("span")`
  font-weight: 600;
  color: ${Colors.midnight};
  ${({ isDeactivated }) =>
    isDeactivated &&
    `
    color: ${Colors.monumental}
  `}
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

const DeactivateMenuItem = sansProps(styled, { isDisabled: true })("span")`
  color: ${({ isDisabled }) => (isDisabled ? Colors.monumental : Colors.danger_red)};
`;

const GuestTravelersList = ({
  users: userData,
  cardPrograms,
  loading,
  error,
  currencyCode,
  paginationParams,
  sorter,
  onFilterChange,
  sortChange,
  statusFilter,
  onSendWelcomeEmail,
  onEditGuestTraveler,
  onDeactivate,
  authUser,
  onViewGuestTraveler,
  onCardApprovalRequest,
  hasVirtualMultiCardsFlag,
  onIssueCard,
  cardInfoColumnData,
  cardInfoColumnLoading,
}) => {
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

  const isFM = useIsUserEntitledTo({
    roles: [RoleCode.FM],
  });

  const cellClickHandler = hasVirtualMultiCardsFlag
    ? (user) => onViewGuestTraveler(user.ID)
    : undefined;

  const renderTable = () => {
    const wrapCell = (rec, content, isDim = false) => (
      <CellStyled userStatus={rec.status} isDim={isDim}>
        {content}
      </CellStyled>
    );

    const columns = (isMobile) => {
      const renderCardStatus = (rec) => {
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

        if (cardOrdering?.status === "cardApprovalRequested") {
          if (isFM && !isNil(cardOrdering.cardApprovalRequestID)) {
            return <CardProcess>Card requested</CardProcess>;
          }

          return <CardProcess>Card requested</CardProcess>;
        }

        if (loginRestricted) {
          return <CardProcess>No Center access</CardProcess>;
        }
        return (
          canIssue &&
          (isFM ? (
            <LinkStyled
              id={`issue-card-${ID}`}
              onClick={() => onIssueCard(rec)}
              data-testid={`issue-card-${ID}`}
            >
              Issue card
            </LinkStyled>
          ) : (
            <LinkStyled
              id={`card-approval-request-${ID}`}
              onClick={() => onCardApprovalRequest(rec)}
              data-testid={`card-approval-request-${ID}`}
            >
              Request card
            </LinkStyled>
          ))
        );
      };

      const renderActions = (rec) => {
        const { ID, fullName, archived } = rec;

        if (archived) {
          return null;
        }

        const getActionItems = () => {
          const menuItems = [];
          menuItems.push({
            actionLabel: "Edit guest traveler",
            onClick: () => onEditGuestTraveler(ID),
          });
          if (!rec.loginRestricted) {
            menuItems.push({
              actionLabel: "Send Welcome Email",
              onClick: () => onSendWelcomeEmail({ ID, fullName }),
            });
          }

          if (hasVirtualMultiCardsFlag && !rec.loginRestricted) {
            if (isFM) {
              menuItems.push({
                actionLabel: "Issue card",
                onClick: () => onIssueCard(rec),
              });
            } else {
              menuItems.push({
                actionLabel: "Request card",
                onClick: () => onCardApprovalRequest(rec),
              });
            }
          }

          menuItems.push({
            actionLabel: "Deactivate User",
            onClick: () => onDeactivate(rec),
            disabled: authUser.ID === rec.ID,
            render: () => (
              <DeactivateMenuItem isDisabled={authUser.ID === rec.ID}>
                Deactivate user
              </DeactivateMenuItem>
            ),
          });

          return menuItems.map((m) => {
            const id = `${kebabCase(m.actionLabel)}-${ID}`;
            return (
              <Menu.Item key={id} id={id} disabled={m.disabled} onClick={m.onClick}>
                {m.render ? m.render() : m.actionLabel}
              </Menu.Item>
            );
          });
        };
        const actionsMenu = <Menu>{getActionItems()}</Menu>;
        return (
          <Dropdown
            id={`actions-${ID}`}
            overlay={actionsMenu}
            trigger={["click"]}
            placement="bottomRight"
            getPopupContainer={() => document.querySelector("#travelers-table")}
          >
            <ActionBtn data-testid={`invoke-actions-btn-${ID}`} aria-label="More options">
              {userHasFeatures(authUser.toggles, [featureFlags.VIRTUAL_MULTI_CARD]) ? (
                <EllipsisImage role="img" />
              ) : (
                <EllipsisImageOld role="img" />
              )}
            </ActionBtn>
          </Dropdown>
        );
      };

      const cols = [
        {
          title: "Users",
          dataIndex: "fullName",
          key: "fullName",
          className: `${hasVirtualMultiCardsFlag ? "clickable-cell " : ""}wrap-text`,
          width: hasVirtualMultiCardsFlag ? undefined : "30%",
          onCellClick: cellClickHandler,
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
                  <>
                    <FullName isDeactivated={rec.archived}>
                      {val}
                      {rec.archived && <DeactivatedTag>Deactivated</DeactivatedTag>}
                    </FullName>
                    {rec.emailStatus === EmailStatuses.undeliverable && !rec.loginRestricted && (
                      <UndeliverableTooltip undeliverableReason={rec.undeliverableReason} />
                    )}
                  </>
                }
                userID={rec.ID}
                ellipsis={{ lines: 1 }}
                styleAvatar={{
                  display: isMobile ? "none" : "inline-block",
                  ...archivedStyleAvatar,
                }}
                onClick={() => onViewGuestTraveler(rec.ID)}
                data-testid="guest-travelers-link"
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
          className: `${hasVirtualMultiCardsFlag ? "clickable-cell " : ""}wrap-text`,
          width: hasVirtualMultiCardsFlag ? undefined : "24%",
          hideOnSmall: true,
          onCellClick: cellClickHandler,
          render: (val, rec) => {
            if (rec.archived) {
              return null;
            }
            const content = <span data-testid="default-cost-center">{val || "Unassigned"}</span>;
            return wrapCell(rec, content, !val);
          },
          sorter: () => {},
          sortOrder: sorter?.columnKey === "defaultCostCenter" && sorter.order,
        },
        {
          title: "Default approver",
          dataIndex: "defaultApprover.name",
          key: "defaultApprover",
          className: `${hasVirtualMultiCardsFlag ? "clickable-cell " : ""}wrap-text`,
          width: hasVirtualMultiCardsFlag ? undefined : "24%",
          hideOnSmall: true,
          onCellClick: cellClickHandler,
          render: (val, rec) => {
            if (rec.archived) {
              return null;
            }
            const content = userHasFeatures(authUser.toggles, [featureFlags.VIRTUAL_MULTI_CARD]) ? (
              <DefaultApproverLabel
                {...{
                  "data-testid": "default-approver",
                  hasApprover: !!val,
                }}
              >
                {val || "Unassigned"}
              </DefaultApproverLabel>
            ) : (
              <span {...{ "data-testid": "default-approver" }}>
                {val || "No approver selected"}
              </span>
            );
            return wrapCell(rec, content, !val);
          },
          sorter: () => {},
          sortOrder: sorter?.columnKey === "defaultApprover" && sorter.order,
        },
        {
          title: "Card info",
          key: "cardStatus",
          width: hasVirtualMultiCardsFlag ? undefined : "18%",
          filterMultiple: false,
          filteredValue: statusFilter,
          filterDropdown: hasVirtualMultiCardsFlag
            ? undefined
            : (event) => (
                <ul>
                  {filters.map((item) => (
                    <li
                      key={item.index}
                      className={
                        statusFilter.includes(item.value) ? "filter-items-active" : "filter-items"
                      }
                      onClick={() => {
                        event.confirm();
                        onFilterChange(item.value);
                      }}
                    >
                      {item.text}
                    </li>
                  ))}
                </ul>
              ),
          render: (_, rec) => {
            if (userHasFeatures(authUser.toggles, [featureFlags.VIRTUAL_MULTI_CARD])) {
              return (
                <CardInfoColumn
                  {...{
                    user: rec,
                    loading: cardInfoColumnLoading,
                    cardCount: cardInfoColumnData.cardsByUserID[rec.ID] ?? 0,
                    pendingCardRequestCount: cardInfoColumnData.cardRequestsByUserID[rec.ID] ?? 0,
                    actionLabel: isFM ? "Issue card" : "Request card",
                    onAction: isFM ? onIssueCard : onCardApprovalRequest,
                  }}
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
            const content = primaryCard ? (
              <OverlineLabel
                label={wrapCell(rec, cardLimit, true)}
                text={renderCardStatus(rec)}
                data-testid="card-info"
                styleText={{
                  fontSize: "0.75rem",
                  fontWeight: "400",
                  color: Colors.monumental,
                }}
              />
            ) : (
              renderCardStatus(rec)
            );
            return wrapCell(rec, content);
          },
        },
        {
          key: "actions",
          width: "4%",
          hideOnSmall: false,
          render: (_, rec) => {
            const content = renderActions(rec);
            return wrapCell(rec, content);
          },
        },
      ];
      return cols.filter(({ hideOnSmall = false }) => !(isMobile && hideOnSmall));
    };

    return (
      <MediaQuery {...TABLET_LANDSCAPE}>
        {(mqMatches) => (
          <TableStyled
            id="travelers-table"
            dataSource={userData}
            columns={columns(mqMatches)}
            rowKey="ID"
            onChange={sortChange}
            loading={loading}
            emptyStateParams={{ description: "No guest travelers yet" }}
            paginationParams={paginationParams}
            hasVirtualMultiCardsFlag={userHasFeatures(authUser.toggles, [
              featureFlags.VIRTUAL_MULTI_CARD,
            ])}
          />
        )}
      </MediaQuery>
    );
  };

  if (error) return <ComponentError size="large" />;
  return <>{renderTable()}</>;
};

GuestTravelersList.propTypes = {
  users: PropTypes.array,
  cardPrograms: PropTypes.array,
  currencyCode: PropTypes.string,
  loading: PropTypes.bool,
  error: PropTypes.object,
  paginationParams: PropTypes.object,
  sorter: PropTypes.object,
  onFilterChange: PropTypes.func,
  sortChange: PropTypes.func,
  statusFilter: PropTypes.array,
  onSendWelcomeEmail: PropTypes.func,
  onEditGuestTraveler: PropTypes.func,
  onDeactivate: PropTypes.func,
  authUser: PropTypes.object,
  onViewGuestTraveler: PropTypes.func,
  onCardApprovalRequest: PropTypes.func,
  onIssueCard: PropTypes.func,
  hasVirtualMultiCardsFlag: PropTypes.bool,
  cardInfoColumnData: PropTypes.object,
  cardInfoColumnLoading: PropTypes.bool,
};

export default GuestTravelersList;
