import { useCallback, useContext, useState } from "react";
import gql from "graphql-tag";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Permissions, RoleCode } from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";
import { Button, Label, Switch, Text } from "@core/ui";
import { Notifier } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import PageTitle from "../../components/PageTitle";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import featureFlags from "../../utils/featureFlags";
import ExpenseFormsList from "./ExpenseFormsList";

const Wrapper = styled.div`
  max-width: 45rem;
`;

const BoldStyled = styled.span`
  color: ${Colors.midnight};
  font-weight: 600;
`;

const ReceiptSection = styled.div`
  padding: 1.75rem 0 0.875rem 0.5rem;
  margin-bottom: 1rem;
  border-bottom: 1px solid ${Colors.lunar_gray};
`;

const ReceiptSwitch = styled.div`
  display: flex;
  align-items: center;
  padding: 0 0.5rem;
`;

export const TOGGLE_SMART_RECEIPTS_FEATURE = gql`
  mutation toggleSmartReceiptsFeature($input: SmartReceiptEnabledInput!) {
    toggleSmartReceiptsFeature(input: $input) {
      key
    }
  }
`;

const ExpenseFormsPage = () => {
  const isSmartReceiptReleased = useFlag(featureFlags.SMART_RECEIPT_TOGGLE_RELEASED);
  const isSmartReceiptGenerationEnabled = useFlag(featureFlags.SMART_RECEIPT_GENERATION_ENABLED);

  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.forms.admin],
  });

  const [isSREnabled, setEnabled] = useState(isSmartReceiptGenerationEnabled);
  const [toggleSmartReceiptsFeature, { loading }] = useMutation(TOGGLE_SMART_RECEIPTS_FEATURE);

  const handleToggle = useCallback(() => {
    setEnabled((val) => !val);
  }, []);

  const handleSave = useCallback(async () => {
    try {
      await toggleSmartReceiptsFeature({
        variables: { input: { isIncluded: !isSREnabled } },
      });
    } catch {
      Notifier.notification({
        type: "error",
        message: `Something went wrong while ${
          isSREnabled ? "enabling" : "disabling"
        } auto-generated receipts. Please try again later`,
      });
    }
  }, [isSREnabled, toggleSmartReceiptsFeature]);

  const handleCancel = useCallback(() => {
    setEnabled(isSmartReceiptGenerationEnabled);
  }, [isSmartReceiptGenerationEnabled]);

  return (
    <>
      <Wrapper>
        <PageTitle
          headingAs="h1"
          subTitle={
            <>
              {`Create and edit expense forms to use for incoming expenses. 
            You can set rules that tell Center which expense form to show for an incoming expense. `}
              <BoldStyled>Only one rule can be applied per expense.</BoldStyled>
            </>
          }
        >
          Expense Forms
        </PageTitle>
      </Wrapper>
      <ExpenseFormsList />
      {isSmartReceiptReleased && (
        <>
          <ReceiptSection>
            <Text variant="small" color="text-400" weight="bold" className="m-0">
              RECEIPTS
            </Text>
          </ReceiptSection>
          <ReceiptSwitch>
            <Switch
              id="switch-smart-receipt"
              checked={isSREnabled}
              onCheckedChange={handleToggle}
              disabled={!hasAdminAccess}
            />
            <Label className="mb-0 p-2 text-base font-[350]" htmlFor="switch-smart-receipt">
              Allow receipts to be auto-generated
            </Label>
          </ReceiptSwitch>
          <div className="mt-4 flex gap-x-2">
            <Button
              variant="secondary"
              text="Cancel"
              onClick={handleCancel}
              disabled={!hasAdminAccess}
              type="button"
            />
            <Button
              variant="primary"
              isLoading={loading}
              text="Save"
              onClick={handleSave}
              disabled={!hasAdminAccess}
              type="button"
            />
          </div>
        </>
      )}
    </>
  );
};

export default ExpenseFormsPage;
