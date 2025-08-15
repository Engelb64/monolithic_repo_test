import { useCallback, useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Permissions, RoleCode } from "@core/access-checker";
import { Button } from "@core/ui";
import { Checkbox } from "@core/ui-legacy";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import InsufficientPermissionLevelTooltip from "../../components/InsufficientPermissionLevelTooltip";
import PageTitle from "../../components/PageTitle";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import * as Routes from "../../utils/routes";
import ExpenseFieldList from "./ExpenseFieldsList";

const SubtitleWrapper = styled.div`
  max-width: 45rem;
`;

const CheckboxStyled = sansProps(styled)(Checkbox)`
  margin-bottom: 1rem !important;
  margin-left: 0.75rem !important;
`;

const ExpenseFieldsPage = ({ history }) => {
  const [showOnlyUserDefinedFields, setShowOnlyUserDefinedFields] = useState(false);
  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.fields.admin],
  });

  const getActions = useCallback(
    () => [
      <InsufficientPermissionLevelTooltip key="create-new-cost-center-btn" omit={hasAdminAccess}>
        <Button
          id="create-new-cost-center-btn"
          text="New expense field"
          iconName="Plus"
          iconPosition="left"
          size="large"
          disabled={!hasAdminAccess}
          onClick={() => history.push(Routes.EXPENSE_FIELDS_CREATE)}
          type="button"
        />
      </InsufficientPermissionLevelTooltip>,
    ],
    [hasAdminAccess, history],
  );

  const getSubtitle = () => (
    <SubtitleWrapper>
      Create and manage expense fields to use within your expense forms. You can create new fields
      to collect necessary additional expense details and specify within which expense forms they
      will show up. Examples include: Project, Event, and Client.
    </SubtitleWrapper>
  );

  return (
    <>
      <PageTitle subTitle={getSubtitle()} actions={getActions()}>
        Expense Fields
      </PageTitle>
      <CheckboxStyled
        data-testid="toggle-showing-custom-fields"
        defaultChecked={showOnlyUserDefinedFields}
        onChange={(e) => setShowOnlyUserDefinedFields(e.target.checked)}
      >
        Show only custom fields
      </CheckboxStyled>
      <ExpenseFieldList showOnlyUserDefinedFields={showOnlyUserDefinedFields} />
    </>
  );
};

ExpenseFieldsPage.propTypes = {
  history: PropTypes.object,
};

export default ExpenseFieldsPage;
