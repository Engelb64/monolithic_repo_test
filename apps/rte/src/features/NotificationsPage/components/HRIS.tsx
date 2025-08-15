import type { WrappedFormUtils } from "antd/lib/form/Form";
import styled from "styled-components";

import { Checkbox, Form, Heading } from "@core/ui-legacy";

import DataSelector from "../../../components/DataSelector";
import { GET_USER, GET_USERS_FOR_DROPDOWN } from "../../../services/graphql/queries";
import { CONTAINER_ID } from "../constants";
import { Body, Note, Text } from "../styledComponents";
import { RowStyled } from "./styledComponents";

const StyledCheckbox = styled(Checkbox)`
  margin-bottom: 0.5rem;
`;
type HRISProps = {
  form: WrappedFormUtils;
  onChangeForm: (args: unknown) => void;
  disabled?: boolean;
};
export const HRIS = ({ form, onChangeForm, disabled }: HRISProps) => (
  <Body>
    <Heading as="h4">HR Connect</Heading>
    <Text>
      Notify recipients with messages concerning HR Connect.
      <Note>
        Events include new users to onboard, users to deactivate, sync status and authentication
        alerts.
      </Note>
    </Text>
    <StyledCheckbox checked disabled>
      HR Connect
    </StyledCheckbox>
    <RowStyled>
      <Form.Field
        as={DataSelector}
        options={{
          id: "HRIS-emails",
          rules: [
            {
              required: true,
              message: "Notification Email is required",
            },
          ],
        }}
        item={{ label: "Recipients", form }}
        element={{
          size: "large",
          mode: "multiple",
          parentId: CONTAINER_ID,
          onChange: onChangeForm,
          serverSearchKey: "prefix",
          autoFocus: true,
          fetchPolicy: "cache-first",
          optionValue: "fullName",
          query: GET_USERS_FOR_DROPDOWN,
          queryDataField: "simpleUsers",
          missingValueRetrieval: {
            query: GET_USER,
            variableKey: "id",
            resultKey: "user",
          },
          disabled,
        }}
      />
    </RowStyled>
  </Body>
);
