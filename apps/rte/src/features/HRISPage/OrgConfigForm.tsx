import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { WrappedFormUtils } from "antd/lib/form/Form";
import isEmpty from "lodash/isEmpty";
import isEqual from "lodash/isEqual";
import lowerCase from "lodash/lowerCase";
import noop from "lodash/noop";
import startCase from "lodash/startCase";
import { useHistory } from "react-router-dom";
import styled from "styled-components";

import { Button, Form, Heading, Icon, Notifier, Radio, Tooltip } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import { useChannel } from "../../common/useChannel";
import DataSelector from "../../components/DataSelector";
import {
  GET_COST_CENTERS_LIST,
  GET_USER,
  GET_USER_FULLNAMES_WITH_SEARCH,
} from "../../services/graphql/queries";
import {
  APPROVER_OPTIONS,
  COST_CENTER_OPTIONS,
  EMAIL_OPTIONS,
  FIRST_NAME_OPTIONS,
  LAST_NAME_OPTIONS,
  LOCATION_OPTIONS,
  orgConfigQueryKey,
  updateOrgConfig,
  type OrgConfig,
} from "../../services/rest/hris";
import { UNLINKED_FIELDS } from "../../services/rest/hris/orgConfig";
import type { IAuthUser } from "../UserInfoPage/types";
import { UnsavedChangesModal } from "./UnsavedChangesModal";

const SectionHeader = styled.div`
  display: grid;
  grid-template-columns: 1fr auto auto;
  gap: 0.5rem;
`;

const FormWrapper = styled(Form)`
  display: flex;
  flex-direction: column;
  row-gap: 1rem;
`;

const ButtonWrapper = styled.div`
  margin-top: 1.5rem;
`;

type OrgConfigProps = {
  authUser: IAuthUser;
  form: WrappedFormUtils;
  orgConfig: OrgConfig;
  refetch: () => void;
};

const FormFields = styled.div`
  width: 18.75rem;
`;

const RadioWrapper = styled.div`
  margin-top: 0.5rem;
`;

const toolTipText =
  "By default, when existing Center users match with <HRIS> users, their accounts will be not be linked and their data will be retained. You can change this setting below. Also, you can customize how each member’s data is linked or unlinked from their details page in the Team tab.";

const mapForm = (opt: string) => ({
  ID: opt,
  name: startCase(lowerCase(opt)),
});

const firstNameOptions = FIRST_NAME_OPTIONS.map(mapForm);
const lastNameOptions = LAST_NAME_OPTIONS.map(mapForm);
const emailOptions = EMAIL_OPTIONS.map(mapForm);
const billingAddressOptions = LOCATION_OPTIONS.map(mapForm);
const costCenterOptions = COST_CENTER_OPTIONS.map(mapForm);
const approverOptions = APPROVER_OPTIONS.map(mapForm);

const SHOULD_IGNORE = "shouldIgnore";
const SHOULD_NOT_IGNORE = "shouldNotIgnore";

type FieldValues = {
  approver: (typeof APPROVER_OPTIONS)[number];
  billingAddress: (typeof LOCATION_OPTIONS)[number];
  costCenter: (typeof COST_CENTER_OPTIONS)[number];
  email: (typeof EMAIL_OPTIONS)[number];
  fallbackApprover: string;
  fallbackCostCenter: string;
  firstName: (typeof FIRST_NAME_OPTIONS)[number];
  lastName: (typeof LAST_NAME_OPTIONS)[number];
  shouldIgnoreAllFields: typeof SHOULD_IGNORE | typeof SHOULD_NOT_IGNORE;
};

const OrgConfigFormComponent = ({ refetch, orgConfig, form, authUser }: OrgConfigProps) => {
  const channel = useChannel("hrisOrgActions", {
    variables: { orgID: orgConfig.orgId },
    isEnabled: true,
  });

  useEffect(() => {
    if (!channel) return noop;
    channel.bind("initialSyncComplete", refetch);
    channel.bind("orgCfgCreated", refetch);
    return () => {
      channel.unbind_all();
    };
  }, [channel, refetch]);

  const { fieldMappings, existingUserDefaultUnlinkedFields } = orgConfig;
  const [initial, setInitial] = useState<FieldValues>({
    firstName: fieldMappings.firstName,
    lastName: fieldMappings.lastName,
    email: fieldMappings.emailAddress,
    billingAddress: fieldMappings.billingAddress,
    costCenter: fieldMappings.defaultCostCenter,
    approver: fieldMappings.defaultApprover,
    fallbackCostCenter: fieldMappings.defaults.defaultCostCenter,
    fallbackApprover: authUser.ID,
    shouldIgnoreAllFields:
      existingUserDefaultUnlinkedFields?.length === UNLINKED_FIELDS.length
        ? SHOULD_IGNORE
        : SHOULD_NOT_IGNORE,
  });

  const queryClient = useQueryClient();
  const { mutate, isLoading } = useMutation({
    mutationFn: updateOrgConfig,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: orgConfigQueryKey(orgConfig) });
      setInitial(form.getFieldsValue() as FieldValues);
      Notifier.notification({
        type: "success",
        message: "Organization Configuration Updated",
      });
    },
    onError: () => {
      Notifier.notification({
        type: "error",
        message: "Organization Configuration Updated failed",
      });
    },
  });

  const [showChangesModal, setShowChangesModal] = useState(false);
  const history = useHistory();

  const handleCancel = useCallback(() => {
    form.setFieldsValue(initial);
  }, [form, initial]);

  const handleSave = useCallback(() => {
    setShowChangesModal(false);
    form.validateFieldsAndScroll((err: Error, values: FieldValues) => {
      if (err) return;
      const update: Partial<OrgConfig> = {
        fieldMappings: {
          defaultCostCenter: values.costCenter,
          defaultApprover: values.approver,
          billingAddress: values.billingAddress,
          emailAddress: values.email,
          lastName: values.lastName,
          firstName: values.firstName,
          defaults: {
            defaultApprover: values.fallbackApprover,
            defaultCostCenter: values.fallbackCostCenter,
          },
        },
        existingUserDefaultUnlinkedFields:
          values.shouldIgnoreAllFields === SHOULD_IGNORE ? [...UNLINKED_FIELDS] : [],
      };
      mutate(update);
    });
  }, [form, mutate]);

  const handleSubmit = useCallback(
    (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      handleSave();
    },
    [handleSave],
  );

  const hasChanged = !isEmpty(form.getFieldsValue()) && !isEqual(initial, form.getFieldsValue());
  return (
    <>
      <UnsavedChangesModal
        onSave={handleSave}
        hasChanged={!!hasChanged}
        show={showChangesModal}
        setShow={setShowChangesModal}
        history={history}
      />
      <SectionHeader>
        <Heading as="h3">Configuration</Heading>
        <Button type="quaternary" onClick={handleCancel} disabled={isLoading}>
          Cancel
        </Button>
      </SectionHeader>
      <FormWrapper onSubmit={handleSubmit}>
        <div>
          <Heading as="h5">Field Mappings</Heading>
          <p>Sync fields between your HR system and Center that are specific to your account.</p>
          <FormFields>
            <Form.Field
              as={DataSelector}
              options={{ id: "firstName", rules: [{ required: true }] }}
              item={{ label: "First Name", form }}
              element={{ children: firstNameOptions }}
            />
            <Form.Field
              as={DataSelector}
              options={{ id: "lastName", rules: [{ required: true }] }}
              item={{ label: "Last Name", form }}
              element={{ children: lastNameOptions }}
            />
            <Form.Field
              as={DataSelector}
              options={{ id: "email", rules: [{ required: true }] }}
              item={{ label: "Email", form }}
              element={{ children: emailOptions }}
            />
            <Form.Field
              as={DataSelector}
              options={{ id: "billingAddress", rules: [{ required: true }] }}
              item={{ label: "Address", form }}
              element={{ children: billingAddressOptions }}
            />
            <Form.Field
              as={DataSelector}
              options={{ id: "costCenter", rules: [{ required: true }] }}
              item={{ label: "Default cost center", form }}
              element={{ children: costCenterOptions }}
            />
            <Form.Field
              as={DataSelector}
              options={{ id: "approver" }}
              item={{ label: "Default approver", form }}
              element={{ children: approverOptions }}
            />
          </FormFields>
        </div>
        <div>
          <Heading as="h5">Fallbacks</Heading>
          <p>
            These selections will be assigned to newly onboarded users when a match between your HR
            system and Center is not found.
          </p>
          <FormFields>
            <Form.Field
              as={DataSelector}
              options={{
                id: "fallbackCostCenter",
                rules: [{ required: true }],
              }}
              item={{ label: "Fallback cost center", form }}
              element={{
                queryDataField: "costCenters",
                query: GET_COST_CENTERS_LIST,
              }}
            />
            <Form.Field
              as={DataSelector}
              options={{ id: "fallbackApprover", rules: [{ required: true }] }}
              item={{ label: "Fallback approver", form }}
              element={{
                serverSearchKey: "prefix",
                autoFocus: true,
                fetchPolicy: "cache-and-network",
                optionValue: "fullName",
                queryDataField: "users",
                query: GET_USER_FULLNAMES_WITH_SEARCH,
                missingValueRetrieval: {
                  query: GET_USER,
                  variableKey: "id",
                  resultKey: "user",
                },
              }}
            />
          </FormFields>
        </div>
        <div>
          <Heading as="h5">
            Existing User Setting&nbsp;&nbsp;
            <Tooltip title={toolTipText} placement="top">
              <button
                type="button"
                aria-label="Existing user setting information"
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                }}
              >
                <Icon
                  type="question-circle"
                  theme="filled"
                  style={{ fontSize: "1.125rem", color: Colors.placeholder_gray }}
                  aria-hidden="true"
                />
              </button>
            </Tooltip>
          </Heading>
          <FormFields>
            <Form.Field
              as={Radio.Group}
              options={{ id: "shouldIgnoreAllFields" }}
              element={{
                children: (
                  <RadioWrapper>
                    <Radio value={SHOULD_IGNORE}>Retain the data of existing Center users.</Radio>
                    <br />
                    <Radio value={SHOULD_NOT_IGNORE}>
                      Link to your HR system and overwrite the data of existing Center users.
                    </Radio>
                  </RadioWrapper>
                ),
              }}
              item={{ form }}
            />
          </FormFields>
        </div>
        <ButtonWrapper>
          <Button type="primary" htmlType="submit" loading={isLoading}>
            Update
          </Button>
        </ButtonWrapper>
      </FormWrapper>
    </>
  );
};

export const OrgConfigForm = withAuthUser(
  Form.create<OrgConfigProps>({
    mapPropsToFields: ({
      authUser,
      orgConfig: { fieldMappings, existingUserDefaultUnlinkedFields },
    }) => ({
      firstName: Form.createFormField({
        value: fieldMappings.firstName,
      }),
      lastName: Form.createFormField({ value: fieldMappings.lastName }),
      email: Form.createFormField({ value: fieldMappings.emailAddress }),
      billingAddress: Form.createFormField({
        value: fieldMappings.billingAddress,
      }),
      costCenter: Form.createFormField({
        value: fieldMappings.defaultCostCenter,
      }),
      approver: Form.createFormField({ value: fieldMappings.defaultApprover }),
      fallbackCostCenter: Form.createFormField({
        value: fieldMappings.defaults.defaultCostCenter,
      }),
      fallbackApprover: Form.createFormField({
        value: fieldMappings.defaults.defaultApprover || authUser.ID,
      }),
      shouldIgnoreAllFields: Form.createFormField({
        value:
          existingUserDefaultUnlinkedFields?.length === UNLINKED_FIELDS.length
            ? SHOULD_IGNORE
            : SHOULD_NOT_IGNORE,
      }),
    }),
  })(OrgConfigFormComponent),
);
