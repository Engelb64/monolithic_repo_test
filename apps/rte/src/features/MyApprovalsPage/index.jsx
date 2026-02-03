import { useContext, useState } from "react";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import styled from "styled-components";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import { userHasFeatures } from "../../common/userHasFeatures";
import EmailReminderModal from "../../components/Expenses/EmailReminderModal";
import ExpenseTabs from "../../components/ExpenseTabs";
import PageTitle from "../../components/PageTitle";
import { GET_ORG_DWOLLA_CUSTOMER_INFO } from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { browserDetection } from "../../utils";
import featureFlags from "../../utils/featureFlags";
import { constructRoute, MY_APPROVALS, MY_APPROVALS_EXPENSE_DETAILS } from "../../utils/routes";

const Wrapper = styled.main`
  ${(props) =>
    !props.$isSafari &&
    `
    height: 100vh;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  `}
`;

const isSafari = browserDetection() === "Safari";

const MyApprovals = ({ history }) => {
  const { toggles } = useContext(AuthUserContext);
  const [emailReminder, setEmailReminder] = useState(null);

  const isReimbursementsEnabled = userHasFeatures(toggles, [featureFlags.REIMBURSEMENTS]);

  const handleExpenseClick = (id) => {
    const expenseDetailsRoute = constructRoute(MY_APPROVALS_EXPENSE_DETAILS, {
      id,
    });
    history.push(expenseDetailsRoute, {
      route: MY_APPROVALS,
      text: "My Approvals",
    });
  };

  const handleCloseSendEmailReminder = () => {
    setEmailReminder(null);
  };

  const renderModals = () =>
    !!emailReminder && (
      <EmailReminderModal onClose={handleCloseSendEmailReminder} reminderType={emailReminder} />
    );

  const { organization } = useContext(AuthUserContext);
  const orgID = organization?.ID;

  // TODO - consider placing orgDwollaCustomerData into something like authUser
  const { data: orgDwollaCustomerData } = useQuery(GET_ORG_DWOLLA_CUSTOMER_INFO, {
    skip: !orgID || !isReimbursementsEnabled,
    variables: {
      orgID,
    },
    onError: (err) => {
      API.logError(API.LogLevel.error, {
        message: "orgDwollaCustomerInfo GraphQL error",
        details: {
          error: err,
        },
      });
    },
    fetchPolicy: "no-cache",
  });

  const pageTitle = history.location.pathname.endsWith("expenses") ? "Expenses" : "My Approvals";

  return (
    <Wrapper $isSafari={isSafari} role="main" aria-label="My Approvals Page">
      <PageTitle
        role="heading"
        aria-level="1"
        aria-label="My Approvals - Main Heading"
        tabIndex={-1}
        id="page-title"
      >
        {pageTitle}
      </PageTitle>

      <ExpenseTabs
        showKpiTile
        onExpenseClick={handleExpenseClick}
        cachingKey="MyApprovalsPage"
        renderView="myApprovals"
        showNewTabsName
        orgDwollaCustomerData={orgDwollaCustomerData}
      />

      <div role="region" aria-label="Approval Modals" aria-live="polite" aria-atomic="true">
        {renderModals()}
      </div>
    </Wrapper>
  );
};

MyApprovals.propTypes = {
  history: PropTypes.object,
};

export default MyApprovals;
