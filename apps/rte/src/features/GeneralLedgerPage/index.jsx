import { useState } from "react";
import gql from "graphql-tag";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";

import { Permissions, RoleCode } from "@core/access-checker";
import { Button } from "@core/ui";

import PageTitle from "../../components/PageTitle";
import SearchBox from "../../components/SearchBox";
import Section from "../../components/Section";
import { PAGINATION_FRAGMENT } from "../../services/graphql/fragments";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import * as Routes from "../../utils/routes";
import GeneralLedgerList from "./GeneralLedgerList";

const limit = -1;

export const GET_GENERAL_LEDGER = gql`
  query generalLedgerAccounts($limit: Int, $offset: String) {
    generalLedgerAccounts(limit: $limit, offset: $offset) {
      items {
        ...GeneralLedgerListFragment
      }
      pagination {
        ...PaginationFragment
      }
    }
  }
  ${GeneralLedgerList.fragments.generalLedger}
  ${PAGINATION_FRAGMENT}
`;

const GeneralLedgerPage = ({ history }) => {
  const [searchWord, setSearchWord] = useState(null);
  const { data, loading, error } = useQuery(GET_GENERAL_LEDGER, {
    variables: { limit },
    fetchPolicy: "network-only",
    notifyOnNetworkStatusChange: true,
  });

  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.generalledger.admin],
  });

  const handleEditGLAccount = (id) => {
    const editGLAccountRoute = Routes.constructRoute(Routes.GENERAL_LEDGER_EDIT, {
      id,
    });
    history.push(editGLAccountRoute);
  };

  const handlSearch = (value) => {
    setSearchWord(value);
  };

  const getActions = () => [
    <Button
      id="create-new-gl-code-btn"
      key="create-new-gl-code-btn"
      data-testid="create-new-gl-code-btn"
      variant="primary"
      iconName="Plus"
      iconPosition="left"
      size="large"
      onClick={() => history.push(Routes.GENERAL_LEDGER_CREATE)}
      disabled={!hasAdminAccess}
      text="Add"
    />,
  ];

  return (
    <>
      <PageTitle actions={getActions()}>General Ledger Accounts</PageTitle>
      <Section>
        <SearchBox onSearch={handlSearch} />
      </Section>
      <GeneralLedgerList
        data={data?.generalLedgerAccounts?.items}
        searchWord={searchWord}
        loading={loading}
        error={error}
        onEdit={handleEditGLAccount}
        disabled={!hasAdminAccess}
      />
    </>
  );
};

GeneralLedgerPage.propTypes = {
  history: PropTypes.object,
};

export default GeneralLedgerPage;
