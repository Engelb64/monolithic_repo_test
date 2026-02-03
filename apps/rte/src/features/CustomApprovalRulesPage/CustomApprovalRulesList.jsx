import gql from "graphql-tag";
import { debounce, isArray, kebabCase } from "lodash";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Permissions, RoleCode } from "@core/access-checker";
import { Date, Dropdown, Ellipsis, Heading, Icon, Menu, Notifier, Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import EllipsisIcon from "../../assets/imgs/ellipsis.svg?react";
import { GET_POLICY_RULE_ORDER } from "../../services/graphql/queries";
import { useIsUserEntitledTo } from "../../utils/entitlements";

export const UPDATE_POLICY_RULE_ORDER = gql`
  mutation updatePolicyRuleOrder($ruleIDs: [ID!], $type: String!) {
    updatePolicyRuleOrder(ruleIDs: $ruleIDs, type: $type) {
      ruleIDs
    }
  }
`;

const ActionBtn = styled.button`
  cursor: pointer;
  width: 2.5rem;
  text-align: center;
  opacity: ${({ $disabled }) => ($disabled ? 0.3 : 1)};
  border: none;
  background: transparent;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
`;

const DimContent = styled.span`
  color: ${Colors.monumental};
`;

const Warning = styled.span`
  font-size: 15px;
  color: ${Colors.monumental};
  vertical-align: middle;

  span {
    margin-left: 0.2rem;
    font-size: 12px;
  }
`;

const DescriptionWrapperStyled = styled.div`
  display: flex;
  flex-direction: column;
`;

const CustomApprovalRulesList = ({
  data,
  title,
  type,
  emptyDataMsg,
  footerContent,
  refetch,
  onRemoveRule,
  onReorderRule,
  onEditRule,
}) => {
  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.rules.admin],
  });

  const [updatePolicyRuleOrder] = useMutation(UPDATE_POLICY_RULE_ORDER, {
    ignoreResults: true,
    update: (cache) => {
      cache.writeQuery({
        query: GET_POLICY_RULE_ORDER,
        variables: { type },
        data: {
          policyRuleOrder: {
            ruleIDs: data.map(({ ID }) => ID),
            __typename: "RuleOrder",
          },
        },
      });
    },
  });

  const updateRules = debounce((ruleIDs) => {
    updatePolicyRuleOrder({
      variables: {
        ruleIDs,
        type,
      },
    }).catch(() => {
      Notifier.notification({
        type: "error",
        message: "Update rule order",
        description: "Failed to update the rule order. Please try again.",
      });

      refetch();
    });
  }, 500);

  const reorderRules = (srcIdx, dstIdx) => {
    const srcRule = data[srcIdx];
    const lower = srcIdx < dstIdx;
    const newOrderedRules = [];

    data.forEach((rule, index) => {
      if (index === srcIdx) return;
      if (index === dstIdx) {
        if (lower) {
          newOrderedRules.push(rule, srcRule);
        } else {
          newOrderedRules.push(srcRule, rule);
        }
      } else {
        newOrderedRules.push(rule);
      }
    });

    onReorderRule(newOrderedRules);

    return newOrderedRules.map(({ ID }) => ID);
  };

  const handleDragEnd = ({ source, destination }) => {
    if (source === null || destination === null) return;
    if (source.index === destination.index) return;

    const newRuleOrder = reorderRules(source.index, destination.index);
    updateRules(newRuleOrder);
  };

  const handleEditClick = (id) => {
    onEditRule(id, type);
  };

  const renderDimContent = (content) => <DimContent>{content}</DimContent>;

  const renderActions = (rec) => {
    const { ID } = rec;
    const getActionItems = () => {
      const menuItems = [
        {
          actionLabel: "Edit",
          onClick: () => handleEditClick(ID),
        },
        {
          actionLabel: "Delete",
          onClick: () => onRemoveRule(ID, type),
        },
      ];

      return menuItems.map((m) => {
        const id = `${kebabCase(m.actionLabel)}-${ID}`;
        return (
          <Menu.Item key={id} id={id} disabled={m.disabled} onClick={m.onClick}>
            {m.actionLabel}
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
        disabled={!hasAdminAccess}
        placement="bottomRight"
        getPopupContainer={() => document.querySelector("#custom-approval-rules-table")}
      >
        <ActionBtn
          data-testid={`invoke-actions-btn-${ID}`}
          $disabled={!hasAdminAccess}
          aria-label="More options"
        >
          <EllipsisIcon role="img" />
        </ActionBtn>
      </Dropdown>
    );
  };

  const renderFooter = () => {
    if (!(data && data.length && footerContent)) return null;

    return renderDimContent(footerContent);
  };

  const renderTable = () => {
    const cols = [
      {
        title: "Rule description",
        dataIndex: "description",
        className: "wrap-text",
        render: (val, row) => (
          <DescriptionWrapperStyled>
            <Ellipsis
              onClick={() => {
                if (hasAdminAccess) {
                  handleEditClick(row.ID);
                }
              }}
              lines={1}
              tooltip
            >
              {val}
            </Ellipsis>
            {isArray(row.notes)
              ? row.notes.map((note) => (
                  <Warning>
                    <Icon type="exclamation-circle" theme="filled" />
                    <span>{note}</span>
                  </Warning>
                ))
              : null}
          </DescriptionWrapperStyled>
        ),
      },
      {
        title: "",
        dataIndex: "statusLabel",
        width: "5rem",
        render: renderDimContent,
      },
      {
        title: "Effective date",
        dataIndex: "effectiveDateTime",
        width: "7rem",
        render: (val) =>
          renderDimContent(
            <Date date={val} mode="horizontal" styling={{ fontSize: "0.75rem" }} showYear />,
          ),
      },
      {
        title: "",
        dataIndex: "ID",
        key: "actions",
        width: "2rem",
        render: (_, rec) => renderActions(rec),
      },
    ];

    return (
      <Table
        id="custom-approval-rules-table"
        dataSource={data}
        columns={cols}
        rowKey="ID"
        emptyStateParams={{ description: emptyDataMsg }}
        footer={renderFooter}
        dragDisabled={!hasAdminAccess}
        onDragEnd={onReorderRule ? handleDragEnd : null}
      />
    );
  };

  return (
    <>
      <Heading as="h5">{title}</Heading>
      {renderTable()}
    </>
  );
};

CustomApprovalRulesList.propTypes = {
  data: PropTypes.arrayOf(
    PropTypes.shape({
      ID: PropTypes.string,
      description: PropTypes.string,
      effectiveDateTime: PropTypes.string,
      statusLabel: PropTypes.string,
      hasReferenceToDeletedField: PropTypes.bool,
    }),
  ),
  title: PropTypes.string,
  type: PropTypes.string,
  emptyDataMsg: PropTypes.string,
  refetch: PropTypes.func,
  footerContent: PropTypes.element,
  onReorderRule: PropTypes.func,
  onRemoveRule: PropTypes.func,
  onEditRule: PropTypes.func,
};

export default CustomApprovalRulesList;
