import { get } from "lodash";
import { useQuery } from "react-apollo";
import { useHistory } from "react-router-dom";
import styled from "styled-components";

import { Spin, Table } from "@core/ui-legacy";

import ComponentError from "../../components/ComponentError";
import { GET_EXPENSE_FORMS } from "../../services/graphql/queries";
import { constructRoute, EXPENSE_FORMS_EDIT } from "../../utils/routes";
import ExpenseFormsListItem from "./ExpenseFormListItem";

const TableStyled = styled(Table)`
  && {
    .ant-table-row-level-0 {
      cursor: pointer;
    }
  }
`;

const ExpenseFormsList = () => {
  const { data, loading, error } = useQuery(GET_EXPENSE_FORMS);

  // filter expense polisies without ID, such as 'System-Wide Default Expense Policy'
  const forms = get(data, "expenseForms", []);

  const history = useHistory();

  const handleFormClick = (id) => {
    const viewFormPath = constructRoute(EXPENSE_FORMS_EDIT, { id });
    history.push(viewFormPath);
  };

  const renderTable = () => {
    const columns = () => {
      const cols = [
        {
          title: "Form name",
          dataIndex: "name",
          key: "name",
          className: "wrap-text",
          render: (_, form) => <ExpenseFormsListItem form={form} />,
        },
      ];
      return cols;
    };

    return (
      <TableStyled
        id="expense-forms-table"
        dataSource={forms}
        columns={columns()}
        rowKey="ID"
        emptyStateParams={{
          description: "No expense forms yet",
          styling: { marginTop: "2rem" },
        }}
        onRow={({ ID }) => ({
          tabIndex: 0,
          onClick: () => handleFormClick(ID),
          onKeyDown: (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleFormClick(ID);
            }
          },
        })}
      />
    );
  };

  if (error) return <ComponentError size="large" />;

  return (
    <Spin spinning={loading} bordered>
      {renderTable()}
    </Spin>
  );
};

export default ExpenseFormsList;
