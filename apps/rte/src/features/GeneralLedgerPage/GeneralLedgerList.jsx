import { useCallback, useEffect, useMemo, useState } from "react";
import gql from "graphql-tag";
import PropTypes from "prop-types";
import Highlighter from "react-highlight-words";
import { useMediaQuery } from "react-responsive";
import styled from "styled-components";

import { Dropdown, Menu, Spin, Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import EllipsisImage from "../../assets/imgs/ellipsis.svg?react";
import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import useConnectedERPConnector from "../../common/useConnectedERPConnector";
import ComponentError from "../../components/ComponentError";
import DrillDownLink from "../../components/Dashboards/DrillDownLink";

const { TABLET_LANDSCAPE } = MQBreakPoints;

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

const MutedSpan = styled.span`
  color: ${Colors.monumental};
`;

const GeneralLedgerList = (props) => {
  const { data, searchWord, loading, error, onEdit, disabled } = props;
  const isDesktopOrLaptop = useMediaQuery({
    query: TABLET_LANDSCAPE.query,
  });

  const handleEdit = useCallback(
    (ID) => {
      if (!disabled) {
        onEdit(ID);
      }
    },
    [disabled, onEdit],
  );

  const [generalLedger, setGeneralLedger] = useState(null);

  const { connectedErpConnector, erpConnectors } = useConnectedERPConnector();

  const lookupErpName = useCallback(
    (account) => {
      let conn = null;
      if (account.connectorID) {
        conn = erpConnectors.find((connector) => connector.ID === account.connectorID);
      } else if (account.connectorTypeCode) {
        conn = erpConnectors.find((connector) => connector.type === account.connectorTypeCode);
      }
      return conn ? conn.name : "";
    },
    [erpConnectors],
  );

  const integrationEnabled = useMemo(() => !!connectedErpConnector, [connectedErpConnector]);

  useEffect(() => {
    if (!searchWord) {
      setGeneralLedger(data);
      return;
    }
    const word = searchWord.toLowerCase();
    const searchResult = data.filter(
      (e) =>
        e.name.toLowerCase().includes(word) ||
        e.code.toLowerCase().includes(word) ||
        (integrationEnabled && lookupErpName(e).toLowerCase().includes(word)),
    );
    setGeneralLedger(searchResult);
  }, [data, integrationEnabled, lookupErpName, searchWord]);

  const [codeSortOrder, setCodeSortOrder] = useState("ascend");
  const [nameSortOrder, setNameSortOrder] = useState(undefined);
  const [connectorSortOrder, setConnectorSortOrder] = useState(undefined);

  if (error) return <ComponentError size="large" />;

  const handleTableChange = (pagination, filters, sorter) => {
    if (sorter.field === "code") {
      setCodeSortOrder(sorter.order || "ascend");
      setNameSortOrder(undefined);
      setConnectorSortOrder(undefined);
    }
    if (sorter.field === "name") {
      setNameSortOrder(sorter.order || "ascend");
      setCodeSortOrder(undefined);
      setConnectorSortOrder(undefined);
    }
    if (sorter.field === "externalID") {
      setConnectorSortOrder(sorter.order || "ascend");
      setNameSortOrder(undefined);
      setCodeSortOrder(undefined);
    }
  };

  const renderHighlighter = (val) => (
    <Highlighter
      highlightStyle={{
        backgroundColor: Colors.highlight_yellow,
        padding: 0,
      }}
      searchWords={[searchWord]}
      autoEscape
      textToHighlight={val}
    />
  );

  const getColumns = () => {
    const renderActions = (rec) => {
      const { ID } = rec;
      const getActionItems = () => {
        const menuItems = [];

        menuItems.push({
          actionLabel: "Edit GL account",
          onClick: () => handleEdit(ID),
        });

        return menuItems.map((menuItem) => {
          const id = `${menuItem.actionLabel}-${ID}`;
          return (
            <Menu.Item key={id} id={id} disabled={menuItem.disabled} onClick={menuItem.onClick}>
              {menuItem.actionLabel}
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
          getPopupContainer={() => document.querySelector("#general-ledger-table")}
          disabled={disabled}
        >
          <ActionBtn
            type="button"
            data-testid={`invoke-actions-btn-${ID}`}
            $disabled={disabled}
            aria-label="More options"
            aria-haspopup="menu"
          >
            <EllipsisImage role="img" />
          </ActionBtn>
        </Dropdown>
      );
    };

    const cols = [
      {
        title: "GL code",
        dataIndex: "code",
        key: "code",
        defaultSortOrder: "ascend",
        sortOrder: codeSortOrder,
        sorter: (first, second) => {
          const codeA = first.code.toLowerCase();
          const codeB = second.code.toLowerCase();
          return codeA.localeCompare(codeB);
        },
        onHeaderCell: () => ({
          tabIndex: 0,
          role: "button",
          "aria-label": (() => {
            if (codeSortOrder === "ascend") {
              return "Sorted by GL code ascending. Press Enter or Space to sort descending.";
            }
            if (codeSortOrder === "descend") {
              return "Sorted by GL code descending. Press Enter or Space to sort ascending.";
            }
            return "Sort by GL code";
          })(),
          "aria-sort": (() => {
            if (codeSortOrder === "ascend") return "ascending";
            if (codeSortOrder === "descend") return "descending";
            return "none";
          })(),
          onKeyDown: (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              event.currentTarget.click();
            }
          },
        }),
        render: (val, rec) => (
          <DrillDownLink
            data-testid="gl-code-link"
            onClick={() => {
              handleEdit(rec.ID);
            }}
            style={{
              maxWidth: "100px",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {renderHighlighter(val)}
          </DrillDownLink>
        ),
      },
      {
        title: "GL name",
        dataIndex: "name",
        key: "name",
        className: "wrap-text",
        sortOrder: nameSortOrder,
        sorter: (first, second) => {
          const nameA = first.name.toLowerCase();
          const nameB = second.name.toLowerCase();
          return nameA.localeCompare(nameB);
        },
        onHeaderCell: () => ({
          tabIndex: 0,
          role: "button",
          "aria-label": (() => {
            if (nameSortOrder === "ascend") {
              return "Sorted by GL name ascending. Press Enter or Space to sort descending.";
            }
            if (nameSortOrder === "descend") {
              return "Sorted by GL name descending. Press Enter or Space to sort ascending.";
            }
            return "Sort by GL name";
          })(),
          "aria-sort": (() => {
            if (nameSortOrder === "ascend") return "ascending";
            if (nameSortOrder === "descend") return "descending";
            return "none";
          })(),
          onKeyDown: (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              event.currentTarget.click();
            }
          },
        }),
        render: (val, rec) => (
          <span
            data-testid="gl-name"
            onClick={() => {
              handleEdit(rec.ID);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleEdit(rec.ID);
              }
            }}
            role="button"
            tabIndex={0}
          >
            {renderHighlighter(val)}
          </span>
        ),
      },
      {
        title: "Connected ERP",
        dataIndex: "externalID",
        key: "externalID",
        sortOrder: connectorSortOrder,
        sorter: (first, second) => {
          const nameA = lookupErpName(first).toLowerCase();
          const nameB = lookupErpName(second).toLowerCase();
          return nameA.localeCompare(nameB);
        },
        hide: !integrationEnabled,
        render: (val, acc) => {
          const erpName = lookupErpName(acc);
          return erpName ? (
            // eslint-disable-next-line jsx-a11y/click-events-have-key-events,jsx-a11y/no-static-element-interactions
            <span data-testid="gl-connected-erp" onClick={() => handleEdit(acc.ID)}>
              {renderHighlighter(erpName)}
            </span>
          ) : (
            <MutedSpan
              data-testid="gl-connected-erp"
              onClick={() => {
                handleEdit(acc.ID);
              }}
            >
              {renderHighlighter("Not linked")}
            </MutedSpan>
          );
        },
      },
      {
        key: "actions",
        width: "4%",
        hideOnSmall: true,
        render: (val, rec) => renderActions(rec),
      },
    ];
    return cols.filter(
      ({ hideOnSmall = false, hide = false }) => !(isDesktopOrLaptop && hideOnSmall) && !hide,
    );
  };

  const renderTable = () => {
    return (
      <Table
        id="general-ledger-table"
        data-testid="general-ledger-table"
        dataSource={generalLedger}
        columns={getColumns()}
        rowKey="ID"
        loading={loading}
        emptyStateParams={{ description: "No GL codes yet" }}
        onChange={handleTableChange}
      />
    );
  };

  const isLoading = !data && loading;

  return (
    <Spin spinning={isLoading} bordered>
      {renderTable()}
    </Spin>
  );
};

GeneralLedgerList.fragments = {
  generalLedger: gql`
    fragment GeneralLedgerListFragment on GeneralLedgerAccount {
      ID
      code
      connectorID
      connectorTypeCode
      externalID
      name
    }
  `,
};

GeneralLedgerList.propTypes = {
  loading: PropTypes.bool,
  error: PropTypes.object,
  data: PropTypes.array,
  searchWord: PropTypes.string,
  onEdit: PropTypes.func,
  disabled: PropTypes.bool,
};

export default GeneralLedgerList;
