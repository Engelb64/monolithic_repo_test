import { useCallback, useMemo } from "react";
import { kebabCase } from "lodash";
import { useHistory } from "react-router-dom";
import styled from "styled-components";

import type { CardTemplate } from "@core/card-templates-sdk";
import { CardBehavior } from "@core/cards-sdk";
import { Button, Text } from "@core/ui";
import { Dropdown, Menu } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { PaginationCss } from "../../common/styles";
import ComponentError from "../../components/ComponentError";
import Table from "../../components/Table";
import * as Routes from "../../utils/routes";
import { constructRoute } from "../../utils/routes";
import CardTemplateName from "./CardTemplateName";
import type { MenuItem } from "./types";

// Leave only this piece as styled components to avoid rewriting to tailwind
export const TableStyled = styled(Table)`
  .balance-cell {
    & .ant-table-header-column {
      float: right;
    }
  }

  .ant-table-tbody > tr > td {
    border-bottom: 1px solid ${Colors.fog_gray} !important;
    transition: none;
  }

  .ant-table-tbody > tr {
    cursor: default;

    span {
      cursor: inherit !important;
    }
  }

  ${PaginationCss}
  .ant-pagination.ant-table-pagination {
    margin-bottom: 0.25rem;
  }

  .ant-table-thead > tr > th {
    padding-top: 0 !important;
    padding-bottom: 0 !important;
  }

  .ant-checkbox-disabled .ant-checkbox-inner {
    background-color: ${Colors.bg_gray};
  }
`;

const CardTemplatesList = ({ cardTemplates, error, loading, paginationParams, onActionClick }) => {
  const history = useHistory();

  const onCellClick = useCallback(
    (rec: CardTemplate) => {
      history.push(constructRoute(Routes.CARD_TEMPLATE_DETAILS, { id: rec.ID }));
    },
    [history],
  );

  const getControlsText = useCallback((rec: CardTemplate): string => {
    const controlsText: string[] = [];

    if (rec.cadence != null) {
      controlsText.push("Frequency");
    }

    if (rec.cardLimit != null) {
      controlsText.push("Card Limit");
    }

    if (rec?.rules?.enabled) {
      controlsText.push("Merchant Rules");
    }

    return controlsText.length === 0 ? "None" : controlsText.join(", ");
  }, []);

  const getCardTypeText = useCallback((rec: CardTemplate): string => {
    return rec.cardBehavior === CardBehavior.singleTransaction
      ? "Single Purchase"
      : "Physical & Virtual";
  }, []);

  const renderActions = useCallback(
    (rec: CardTemplate) => {
      const { ID, isDefault } = rec;
      const getActionItems = () => {
        const menuItems: MenuItem[] = [
          isDefault
            ? {
                actionLabel: "Remove as default",
                onClick: () => onActionClick([rec], "removeAsDefault"),
                "data-testid": "remove-as-default",
              }
            : {
                actionLabel: "Set as default",
                onClick: () => onActionClick([rec], "setAsDefault"),
                "data-testid": "set-as-default",
              },
          {
            actionLabel: "Edit template",
            onClick: () => onActionClick([rec], "editTemplate"),
            "data-testid": "edit-template",
          },
          {
            actionLabel: "Duplicate template",
            onClick: () => onActionClick([rec], "duplicateTemplate"),
            "data-testid": "duplicateTemplate",
          },
          {
            actionLabel: "Delete template",
            onClick: () => onActionClick([rec], "deleteTemplate"),
            "data-testid": "deleteTemplate",
          },
        ];

        return menuItems.map((menuItem) => {
          const id = `${kebabCase(menuItem.actionLabel)}-${ID}`;
          return (
            <Menu.Item
              key={id}
              id={id}
              onClick={menuItem.onClick}
              data-testid={menuItem["data-testid"]}
              className="h-10 px-4 py-2 hover:bg-sky-500 hover:font-semibold"
            >
              <div
                className={`${menuItem.actionLabel === "Delete template" ? "text-danger-600" : ""}`}
              >
                {menuItem.actionLabel}
              </div>
            </Menu.Item>
          );
        });
      };
      const actionsMenu = <Menu>{getActionItems()}</Menu>;
      return (
        <Dropdown
          overlay={actionsMenu}
          trigger={["click"]}
          placement="bottomRight"
          getPopupContainer={() => document.querySelector("#card-templates-list-table")!}
        >
          <div>
            <Button
              data-testid="invoke-actions-btn"
              iconName="Ellipsis"
              iconPosition="only"
              shape="pill"
              size="medium"
              variant="secondary"
              aria-label="More options"
            />
          </div>
        </Dropdown>
      );
    },
    [onActionClick],
  );

  const columns = useMemo(
    () => [
      {
        title: "Template name",
        dataIndex: "name",
        key: "name",
        className: "wrap-text",
        width: "30%",
        hideOnSmall: false,
        render: (_, rec: CardTemplate) => (
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
          <div onClick={() => onCellClick(rec)}>
            <CardTemplateName cardTemplate={rec} />
          </div>
        ),
      },
      {
        title: "Card type",
        dataIndex: "type",
        key: "type",
        width: "20%",
        hideOnSmall: true,
        render: (val: string, rec: CardTemplate) => (
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
          <div onClick={() => onCellClick(rec)}>
            <Text>{getCardTypeText(rec)}</Text>
          </div>
        ),
      },
      {
        title: "Controls",
        dataIndex: "controls",
        key: "controls",
        width: "46%",
        hideOnSmall: true,
        render: (val: number, rec: CardTemplate) => (
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
          <div onClick={() => onCellClick(rec)} className="flex flex-[1_0_0] items-center gap-1">
            <Text>{getControlsText(rec)}</Text>
          </div>
        ),
      },
      {
        key: "actions",
        width: "4%",
        hideOnSmall: false,
        render: (_: unknown, rec: CardTemplate) => renderActions(rec),
      },
    ],
    [onCellClick, renderActions, getCardTypeText, getControlsText],
  );

  if (error) {
    return <ComponentError size="large" data-testid="error-message" />;
  }

  return (
    <TableStyled
      id="card-templates-list-table"
      dataSource={cardTemplates}
      columns={columns}
      rowKey="ID"
      loading={loading}
      paginationParams={paginationParams}
    />
  );
};

export default CardTemplatesList;
