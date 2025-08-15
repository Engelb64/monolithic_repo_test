import { useContext, useEffect, useState } from "react";
import gql from "graphql-tag";
import camelCase from "lodash/camelCase";
import PropTypes from "prop-types";
import { useApolloClient, useMutation, useQuery } from "react-apollo";
import styled from "styled-components";

import { Cascader, Form, Modal } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import { ERP_CONFIGURATION_FRAGMENT } from "../../services/graphql/fragments";
import { GET_ERP_DIMENSIONS } from "../../services/graphql/queries";
import { isMappableSourceType } from "../../utils/erp";
import ComponentError from "../ComponentError";
import DataSelector from "../DataSelector";
import MappingFieldDropdown from "../MapFieldModal/MappingFieldDropdown";

const CascaderStyled = styled(Cascader)`
  &.ant-cascader-picker {
    .ant-cascader-picker-label + .ant-cascader-input,
    .ant-cascader-picker-label:hover + .ant-cascader-input {
      border-color: ${Colors.midnight} !important;
      border-radius: 4px !important;
    }
  }
`;

const DataSelectorStyled = styled(DataSelector)`
  .ant-select-selection {
    border-color: ${Colors.midnight} !important;
    border-radius: 4px !important;
  }
`;

const FormStyled = styled(Form)`
  .ant-form-item {
    margin-bottom: 0 !important;
  }
`;

const ModalDescription = styled.span`
  padding-bottom: 0.5rem;
`;

export const GET_ERP_CONFIGURATION = gql`
  query erpConfiguration {
    erpConfiguration {
      ...ERPConfigurationFragment
    }
  }
  ${ERP_CONFIGURATION_FRAGMENT}
`;

// TODO: This is the kind of NetSuite specific data that should live in the connector:
//       https://jira.centerid.net/browse/CV3-15423.
export const STANDARD_LISTS = [
  // TODO: uncomment for CV3-15483
  // {
  //   name: 'Cases',
  //   sourceMeta: { parameter: 'supportCases' },
  //   internalID: 'supportCases',
  //   syncInternalID: '-23',
  // },
  {
    name: "Contacts",
    key: "contact",
    meta: {
      internalID: "-6",
      parameter: "contact",
      nameProperty: "entitytitle",
    },
    internalID: "contacts",
    syncInternalID: "-6",
    type: "standardList",
  },
  // TODO: uncomment for CV3-15483
  // {
  //   name: 'Events',
  //   sourceMeta: { parameter: 'calendarEvent' },
  //   internalID: 'calendarEvents',
  //   syncInternalID: '-20',
  // },
  {
    name: "Items",
    key: "item",
    meta: { internalID: "-10", parameter: "item", nameProperty: "fullname" },
    internalID: "items",
    syncInternalID: "-10",
    type: "standardList",
  },
  // { name: 'Leads', internalID: 'lead', syncInternalID: undefined }, // TODO: uncomment for CV3-15483
  // { name: 'Prospects', internalID: 'prospect', syncInternalID: undefined }, // TODO: uncomment for CV3-15483
  {
    name: "Tasks",
    key: "task",
    meta: { internalID: "-21", parameter: "task", nameProperty: "title" },
    internalID: "tasks",
    syncInternalID: "-21",
    type: "standardList",
  },
  // TODO: The following are pulled in by default. We don't want to do it this way in the future,
  //       customers should be able to define which standard fields they do and don't want. Some
  //       of our mappipng logic, however, assumes that any field that does not need to be mapped
  //       will already have been pulled in. We will need to devise a way to indicate which standard
  //       lists require mapping and which don't when we move this logic to the cloud in CV3-15423.
  // {
  //   name: 'Projects',
  //   key: 'job',
  //   meta: {
  //     internalID: '-7',
  //     parameter: 'job',
  //     nameProperty: 'companyname',
  //   },
  //   internalID: 'projects',
  //   syncInternalID: '-7',
  //   type: 'standardList',
  // },
  // {
  //   name: 'Customers',
  //   key: 'customer',
  //   meta: {
  //     internalID: '-2',
  //     parameter: 'customer',
  //     nameProperty: 'companyname',
  //   },
  //   internalID: 'customers',
  //   syncInternalID: '-2',
  //   type: 'standardList',
  // },
  // {
  //   name: 'Locations',
  //   key: 'location',
  //   meta: { internalID: '-103', parameter: 'location', nameProperty: 'name' },
  //   internalID: 'locations',
  //   syncInternalID: '-103',
  //   type: 'standardList',
  // },
  // {
  //   name: 'Vendors',
  //   key: 'vendor',
  //   meta: {
  //     internalID: '-3',
  //     parameter: 'vendor',
  //     nameProperty: 'entitytitle',
  //   },
  //   internalID: 'vendors',
  //   syncInternalID: '-3',
  //   type: 'standardList',
  // },
];

// TODO: same as above
export const STANDARD_LISTS_CONFIG = {
  label: "Standard Lists",
  type: "standardLists",
};

export const CREATE_ERP_SOURCE_TYPE = gql`
  mutation createERPSourceType($sourceType: String!, $input: ERPSourceTypeInput!) {
    createERPSourceType(sourceType: $sourceType, input: $input) {
      dateTime
      sourceType
      synced
    }
  }
`;

const AddCustomListModal = ({ connector, onCancel, onComplete, form, erpSourceTypes }) => {
  const client = useApolloClient();
  const authUser = useContext(AuthUserContext);
  const config = useQuery(GET_ERP_CONFIGURATION, {
    fetchPolicy: "network-only",
  });

  const [createSourceType] = useMutation(CREATE_ERP_SOURCE_TYPE);
  const [dimensions, setDimensions] = useState({});
  const [cascaderOptions, setCascaderOptions] = useState([]);
  const [selectedDimension, setSelectedDimension] = useState();
  const [mappingFields, setMappingFields] = useState([]);
  const [filteredMappingFields, setFilteredMappingFields] = useState([]);

  // TODO: this request is specific to NetSuite and should be refactored
  const mappingFieldsData = useQuery(GET_ERP_DIMENSIONS, {
    variables: {
      type: "transactionColumnCustomField",
    },
    fetchPolicy: "cache-first",
  });

  useEffect(() => {
    if (!mappingFieldsData.loading) {
      setMappingFields(mappingFieldsData.data?.erpDimensions ?? []);
    }
  }, [mappingFieldsData.data, mappingFieldsData.loading]);

  useEffect(() => {
    if (!config.loading && config.data) {
      const { dimensionTypes } = config.data.erpConfiguration.importSettings;

      const options = dimensionTypes.map((dt) => ({
        value: dt.type,
        label: dt.name,
        isLeaf: false,
      }));

      setCascaderOptions(options);
    }
  }, [config.data, config.loading, authUser.toggles]);

  useEffect(
    // TODO: We are loading NetSuite specific data into the cache that should come from the connector.
    //       When the work to move this data to the cloud has been completed, we won't need to load this into
    //       the cache anymore. JIRA: https://centerid.atlassian.net/browse/CV3-15423.
    () => {
      client.writeQuery({
        query: GET_ERP_DIMENSIONS,
        variables: { type: "standardList" },
        data: {
          erpDimensions: STANDARD_LISTS.map(
            ({ internalID, key, meta, name, syncInternalID, type }) => ({
              name,
              internalID,
              key,
              _meta: JSON.stringify(meta),
              meta,
              scriptID: null,
              syncInternalID,
              type,
              __typename: "ERPDimension",
            }),
          ),
        },
      });
    },
    [client],
  );

  const cascaderLoadData = async (selectedOptions) => {
    const targetOption = selectedOptions[0];
    if (targetOption) {
      targetOption.loading = true;
      const type = targetOption.value;
      const { data } = await client.query({
        query: GET_ERP_DIMENSIONS,
        variables: {
          type,
        },
        fetchPolicy: "cache-first",
      });
      setDimensions({ ...dimensions, [type]: data?.erpDimensions || [] });
      targetOption.children = data?.erpDimensions
        ?.filter((item) => !erpSourceTypes?.some((sourceType) => sourceType.label === item.name))
        .map((item) => ({
          value: item.key || item.internalID,
          label: item.name,
        }));
      targetOption.loading = false;
      setCascaderOptions([...cascaderOptions]);
    }
  };

  const getSelectedDimension = ([type, ID]) => {
    if (!ID) return undefined;
    return dimensions[type]?.find((item) => item.key === ID);
  };

  const cascaderOnChange = (selectedOptions) => {
    const dimension = getSelectedDimension(selectedOptions);
    setSelectedDimension(dimension);
    setFilteredMappingFields([]);

    if (isMappableSourceType(dimension)) {
      setFilteredMappingFields(
        dimension.meta?.internalID
          ? mappingFields.filter((item) => item.syncInternalID === dimension.meta?.internalID)
          : [],
      );
    }
  };

  const handleOK = async () => {
    const { cascaderField, mappingField } = form.getFieldsValue();
    const dimension = getSelectedDimension(cascaderField);
    if (!dimension) return;
    const input = {
      name: dimension.name,
      type: dimension.type,
      syncEnabled: true,
      sourceField: {
        key: dimension.key,
        meta: JSON.stringify(dimension.meta ?? {}),
      },
    };

    if (mappingField) {
      input.mappingField = {
        key: mappingField.key,
        meta: JSON.stringify({
          scriptID: mappingField.key,
        }),
      };
      input.mappingName = mappingField.label;
    }

    await createSourceType({
      variables: {
        sourceType: camelCase(dimension.name),
        input,
      },
    });

    onComplete();
  };

  const renderCascader = () => (
    <Form.Field
      as={CascaderStyled}
      options={{
        id: "cascaderField",
      }}
      item={{
        label: `${connector ? `${connector.name} ` : ""}Custom Fields`,
        form,
      }}
      element={{
        id: "custom-list-dropdown",
        "data-testid": "custom-list-dropdown",
        placeholder: "Choose a field",
        allowClear: false,
        size: "large",
        options: cascaderOptions,
        loadData: cascaderLoadData,
        onChange: cascaderOnChange,
        loading: config.loading || mappingFieldsData.loading,
      }}
    />
  );

  if (config.error) return <ComponentError size="large" />;

  return (
    <Modal
      visible
      title="Add custom list"
      okText="Add custom list"
      okButtonProps={{
        "data-testid": "add-custom-list-btn",
        type: "primary",
        loading: config.loading,
        disabled: !selectedDimension,
      }}
      onOk={handleOK}
      cancelButtonProps={{ type: "cancel" }}
      onCancel={onCancel}
    >
      <ModalDescription>
        Select the custom rule to add. Center auto-syncs with Netsuite to keep custom lists up to
        date.
      </ModalDescription>
      <FormStyled>
        {renderCascader()}
        {selectedDimension && isMappableSourceType(selectedDimension) && (
          <MappingFieldDropdown
            as={DataSelectorStyled}
            dimensions={filteredMappingFields}
            form={form}
          />
        )}
      </FormStyled>
    </Modal>
  );
};

AddCustomListModal.propTypes = {
  onCancel: PropTypes.func,
  onComplete: PropTypes.func,
  form: PropTypes.object,
  erpSourceTypes: PropTypes.array,
  connector: PropTypes.object,
};

export default Form.create({})(AddCustomListModal);
