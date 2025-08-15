import { useContext } from "react";
import { get } from "lodash";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import { useHistory } from "react-router-dom";
import styled from "styled-components";

import { Spin, Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import ERPConnectorsContext from "../../common/contexts/ERPConnectorsContext";
import ComponentError from "../../components/ComponentError";
import { GET_EXPENSE_FIELDS } from "../../services/graphql/queries";
import { FIELD_UI_TYPES } from "../../utils/constants";
import { constructRoute, EXPENSE_FIELDS_EDIT } from "../../utils/routes";

const TableStyled = styled(Table)`
  && {
    .ant-table-row-level-0 {
      cursor: pointer;
    }
  }
`;

const Imported = styled.span`
  color: ${Colors.navy_alpha_40};
  padding-left: 1rem;
  font-weight: 400;
  font-size: 0.87rem;
`;

const NameCellStyled = sansProps(styled, {
  isUserDefined: true,
  isDeleted: true,
})("span")`
  color: ${({ isUserDefined, isDeleted }) =>
    isUserDefined && !isDeleted ? "inherit" : Colors.navy_alpha_40} !important;
  font-weight: ${({ isUserDefined, isDeleted }) =>
    isUserDefined && !isDeleted ? "600" : "inherit"} !important;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
`;

const getStatusCellColor = (isActive) => (isActive ? Colors.success_green : Colors.danger_red);

const StatusCellStyled = styled.span`
  color: ${({ fieldStatus }) => getStatusCellColor(fieldStatus === "active")} !important;
  text-transform: capitalize;
`;

const ExpenseFieldList = ({ showOnlyUserDefinedFields }) => {
  const { data, loading, error } = useQuery(GET_EXPENSE_FIELDS, {
    fetchPolicy: "cache-and-network",
  });

  const history = useHistory();

  const { erpConnectors } = useContext(ERPConnectorsContext);

  let fields = get(data, "expenseFields", []).filter(
    ({ canBeUsedOn, isUserDefined }) => canBeUsedOn.includes("expenseDetails") || isUserDefined,
  );

  if (showOnlyUserDefinedFields) {
    fields = fields.filter((field) => field.isUserDefined);
  }

  const handleFieldClick = (id) => {
    const fieldEditPagePath = constructRoute(EXPENSE_FIELDS_EDIT, { id });
    history.push(fieldEditPagePath);
  };

  const getInputType = ({ uiType, useMultiSetMap, isUserDefined }) => {
    const { inputText, dropdown, dropdownSearch } = FIELD_UI_TYPES;

    if (!isUserDefined) {
      return null;
    }
    if (useMultiSetMap) {
      return "Mapping";
    }
    if (uiType === inputText) {
      return "Freeform Text";
    }
    if (!useMultiSetMap && (uiType === dropdown || dropdownSearch)) {
      return "Dropdown List";
    }
    return null;
  };

  const renderConnectorName = (field) => {
    let conn = null;

    if (field.connectorID) {
      conn = erpConnectors.find((c) => c.ID === field.connectorID);
    }

    if (!conn) {
      conn = erpConnectors.find((c) => c.type === field.connectorTypeCode);
    }

    return conn ? <Imported>Imported from {conn.name}</Imported> : null;
  };

  const renderTable = (params) => {
    const { fields: dataItems, onFieldClick } = params;

    const columns = () => [
      {
        title: "Field name",
        dataIndex: "name",
        key: "name",
        className: "wrap-text",
        defaultSortOrder: "ascend",
        ellipsis: true,
        colSpan: 5,
        align: "left",
        sorter: (a, b) => {
          const nameA = a.name.toLowerCase();
          const nameB = b.name.toLowerCase();
          return nameA.localeCompare(nameB);
        },
        render: (name, field) => ({
          children: (
            <NameCellStyled
              isUserDefined={field.isUserDefined}
              isDeleted={field.isDeleted}
              data-testid="expense-field-link"
            >
              {name}
              {field.connectorTypeCode && field.isUserDefined && renderConnectorName(field)}
            </NameCellStyled>
          ),
          props: {
            colSpan: 5,
          },
        }),
      },
      {
        title: "Description",
        dataIndex: "description",
        key: "description",
        className: "wrap-text",
        defaultSortOrder: "ascend",
        ellipsis: true,
        colSpan: 4,
        align: "left",
        sorter: (a, b) => {
          if (a.description !== null && b.description !== null) {
            const descriptionA = a.description.toLowerCase();
            const descriptionB = b.description.toLowerCase();
            return descriptionA.localeCompare(descriptionB);
          }

          return (b.description === null) - (a.description === null);
        },
        render: (description, field) => ({
          children: (
            <NameCellStyled
              isUserDefined={field.isUserDefined}
              isDeleted={field.isDeleted}
              data-testid="expense-field-description"
            >
              {field.isUserDefined ? description : null}
            </NameCellStyled>
          ),
          props: {
            colSpan: 4,
          },
        }),
      },
      {
        title: "Input type",
        dataIndex: "input-type",
        key: "input-type",
        className: "wrap-text",
        defaultSortOrder: "ascend",
        colSpan: 3,
        align: "left",
        sorter: (a, b) => {
          const inputTypeA = getInputType(a);
          const inputTypeB = getInputType(b);
          if (inputTypeA !== null && inputTypeB !== null) {
            return inputTypeA.localeCompare(inputTypeB);
          }

          return (inputTypeB === null) - (inputTypeA === null);
        },
        render: (uiType, field) => ({
          children: (
            <NameCellStyled isUserDefined={field.isUserDefined} isDeleted={field.isDeleted}>
              {getInputType(field)}
            </NameCellStyled>
          ),
          props: {
            colSpan: 3,
          },
        }),
      },
      {
        title: "Status",
        dataIndex: "status",
        key: "status",
        className: "wrap-text",
        align: "right",
        colSpan: 1,
        render: (status, field) => ({
          children: <StatusCellStyled fieldStatus={field.status}>{status}</StatusCellStyled>,
          props: {
            colSpan: 1,
          },
        }),
      },
    ];

    return (
      <TableStyled
        id="expense-fields-table"
        dataSource={dataItems}
        columns={columns()}
        rowKey="ID"
        emptyStateParams={{
          description: "No expense fields yet",
          styling: { marginTop: "2rem" },
        }}
        onRow={({ isUserDefined, ID }) => ({
          onClick: () => isUserDefined && onFieldClick(ID),
        })}
      />
    );
  };

  if (error) return <ComponentError size="large" />;

  return (
    <Spin spinning={loading} bordered>
      {renderTable({
        fields,
        onFieldClick: handleFieldClick,
      })}
    </Spin>
  );
};

ExpenseFieldList.propTypes = {
  showOnlyUserDefinedFields: PropTypes.bool.isRequired,
};

export default ExpenseFieldList;
