import { useEffect } from "react";

import PageTitle from "../../components/PageTitle";
import StatementsList from "./StatementsList";

const StatementsPage = () => {
  useEffect(() => {
    const originalTitle = document.title;
    document.title = "Account statement - Center Expense";
    return () => {
      document.title = originalTitle;
    };
  }, []);

  return (
    <>
      <PageTitle>Statements</PageTitle>
      <StatementsList />
    </>
  );
};

export default StatementsPage;
