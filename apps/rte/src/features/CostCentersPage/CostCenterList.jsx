import { useCallback, useEffect, useState } from "react";
import { isEmpty } from "lodash";
import PropTypes from "prop-types";
import Highlighter from "react-highlight-words";
import { useMediaQuery } from "react-responsive";
import styled from "styled-components";

import { Permissions, RoleCode } from "@core/access-checker";
import { Dropdown, Menu, Spin, Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import EllipsisIcon from "../../assets/imgs/ellipsis.svg?react";
import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import ComponentError from "../../components/ComponentError";
import DrillDownLink from "../../components/Dashboards/DrillDownLink";
import { sortData } from "../../utils";
import { createTreeFromList, getCostCenterDialogMessages, search } from "../../utils/costCenter";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import DeactivateCostCenterModal from "../CostCenterCreatePage/DeactivateCostCenterModal";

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

const HighlighterStyled = sansProps(styled, { isDeactivated: true })(Highlighter)`
  ${({ isDeactivated }) =>
    isDeactivated &&
    `
    color: ${Colors.monumental};
  
    &:after {
      font-size: 0.6rem;
      font-weight: bold;
      margin-left: 0.5rem;
      text-transform: uppercase;
      content: 'Deactivated';
  `}
`;

const CostCenterList = (props) => {
  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.costcenters.admin],
  });

  const { data, searchWord, showDeactivated, loading, error, onEdit } = props;

  const handleEdit = useCallback(
    (ID) => {
      if (hasAdminAccess) {
        onEdit(ID);
      }
    },
    [hasAdminAccess, onEdit],
  );

  const isDesktopOrLaptop = useMediaQuery({
    query: TABLET_LANDSCAPE.query,
  });

  const [costCenters, setCostCenters] = useState(null);
  const [costCenterToDisable, setCostCenterToDisable] = useState(null);
  const [expandedRowKeys, setExpandedRowKeys] = useState([]);
  const [disableDialog, setDisableDialog] = useState(false);
  const [preventDisableDialog, setPreventDisableDialog] = useState(false);
  const [preventDisableDialogMessage, setPreventDisableDialogMessage] = useState("");
  const [sortOrder, setSortOrder] = useState("ascend");
  useEffect(() => {
    let filterResult = data;

    if (!showDeactivated) {
      filterResult = filterResult.filter((item) => !item.archived);
    }

    setExpandedRowKeys(filterResult.map((d) => d.ID));
    try {
      if (searchWord) {
        filterResult = search(filterResult, searchWord);
      }
      setCostCenters(createTreeFromList(sortData(filterResult, ["name"], ["asc"])));
    } catch {
      // most likely we inbetween state as server responds with reordering
      // either way, we don't know true state of tree if error here
      setCostCenters(null);
    }
  }, [data, searchWord, showDeactivated]);

  if (error) return <ComponentError size="large" />;

  const disableConstCenter = (cc) => {
    setCostCenterToDisable(cc);
    const { children, parentID } = cc;
    const costCentersToCheckForDuplicates = data.filter((cost) => cost.parentID === parentID);
    const wouldHaveDuplicate = costCentersToCheckForDuplicates.some((costCenter) =>
      children?.some((childCC) => childCC.name === costCenter.name),
    );
    if (wouldHaveDuplicate) {
      setPreventDisableDialogMessage(getCostCenterDialogMessages.wouldHaveDuplicate(cc.name));
      setPreventDisableDialog(true);
    } else if (isEmpty(cc.spenders)) {
      setDisableDialog(true);
    } else {
      setPreventDisableDialogMessage(getCostCenterDialogMessages.hasSpenders());
      setPreventDisableDialog(true);
    }
  };

  const handleExpandedRowsChange = (rows) => setExpandedRowKeys(rows);

  const renderTable = () => {
    const columns = () => {
      const renderActions = (rec) => {
        const { ID, name, archived } = rec;

        if (archived) {
          return null;
        }

        const getActionItems = () => {
          const menuItems = [];
          menuItems.push({
            actionLabel: "Edit cost center",
            onClick: () => handleEdit(ID),
          });
          if (rec.parentID) {
            menuItems.push({
              actionLabel: "Deactivate",
              onClick: () => disableConstCenter(rec),
              style: { color: Colors.danger_red },
            });
          }

          return menuItems.map((m) => {
            const id = `${m.actionLabel}-${ID}`;
            return (
              <Menu.Item key={id} id={id} style={m.style} disabled={m.disabled} onClick={m.onClick}>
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
            getPopupContainer={() => document.querySelector("#costcenter-table")}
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

      const cols = [
        {
          title: "Name",
          dataIndex: "name",
          key: "name",
          className: "wrap-text",
          defaultSortOrder: "ascend",
          sortOrder,
          sorter: (a, b) => {
            const nameA = a.name.toLowerCase();
            const nameB = b.name.toLowerCase();
            if (nameA < nameB) {
              return -1;
            }
            if (nameA > nameB) {
              return 1;
            }
            return 0;
          },
          render: (val, rec) => (
            <DrillDownLink
              data-testid="cost-center-link"
              onClick={() => {
                handleEdit(rec.ID);
              }}
            >
              <HighlighterStyled
                isDeactivated={rec.archived}
                highlightStyle={{
                  backgroundColor: Colors.highlight_yellow,
                  padding: 0,
                }}
                searchWords={[searchWord]}
                autoEscape
                textToHighlight={val}
              />
            </DrillDownLink>
          ),
        },
        {
          key: "actions",
          width: "4%",
          hideOnSmall: true,
          render: (val, rec) => renderActions(rec),
        },
      ];
      return cols.filter(({ hideOnSmall = false }) => !(isDesktopOrLaptop && hideOnSmall));
    };

    if (!costCenters || loading) {
      return (
        <Table
          id="costcenter-table"
          data-testid="costcenter-table"
          key="placeholder"
          emptyStateParams={{ description: "No cost centers yet" }}
        />
      );
    }

    const handleTableChange = (pagination, filters, sorter) => {
      setSortOrder(sorter.order || "ascend");
    };

    return (
      <Table
        id="costcenter-table"
        data-testid="costcenter-table"
        dataSource={costCenters}
        columns={columns()}
        rowKey="ID"
        defaultExpandAllRows
        expandedRowKeys={expandedRowKeys}
        onExpandedRowsChange={handleExpandedRowsChange}
        emptyStateParams={{ description: "No cost centers yet" }}
        onChange={handleTableChange}
      />
    );
  };

  return (
    <Spin spinning={!costCenters || loading} bordered>
      {renderTable()}
      {costCenterToDisable && (
        <DeactivateCostCenterModal
          costCenters={costCenters}
          costCenter={costCenterToDisable}
          id={costCenterToDisable.ID}
          disableDialog={disableDialog}
          preventDisableDialog={preventDisableDialog}
          setDisableDialog={setDisableDialog}
          setPreventDisableDialog={setPreventDisableDialog}
          preventDisableDialogMessage={preventDisableDialogMessage}
          setPreventDisableDialogMessage={setPreventDisableDialogMessage}
        />
      )}
    </Spin>
  );
};

CostCenterList.propTypes = {
  loading: PropTypes.bool,
  error: PropTypes.object,
  data: PropTypes.array,
  searchWord: PropTypes.string,
  showDeactivated: PropTypes.bool,
  onEdit: PropTypes.func,
};

export default CostCenterList;
