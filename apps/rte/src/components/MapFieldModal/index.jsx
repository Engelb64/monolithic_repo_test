import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { useMutation, useQuery } from "react-apollo";
import styled from "styled-components";

import { Form, Modal, Notifier } from "@core/ui-legacy";

import { GET_ERP_DIMENSIONS, UPDATE_ERP_SOURCE_TYPE } from "../../services/graphql/queries";
import ComponentError from "../ComponentError";
import MappingFieldDropdown from "./MappingFieldDropdown";

export const nameField = {
  description: "Map Project, Customer or Vendor to Name",
  label: "Name",
  type: "name",
  sourceType: "name",
};

export const populateNameField = (list) =>
  list.find((x) => x.label === nameField.label) || list?.push(nameField);

const ModalDescription = styled.span`
  padding-bottom: 0.5rem;
`;

const MapFieldModal = ({ field, onCancel, onComplete, form, sourceTypes }) => {
  const [dimensions, setDimensions] = useState([]);
  const isNameMapping = field.label === nameField.label;
  const syncInternalID = field.sourceField?.meta?.internalID ?? field.syncInternalID;

  const {
    data: dimensionsData,
    loading: isDimensionsLoading,
    error: dimensionsError,
  } = useQuery(GET_ERP_DIMENSIONS, {
    variables: { type: "transactionColumnCustomField" },
    skip: isNameMapping,
  });

  const [updateSourceType] = useMutation(UPDATE_ERP_SOURCE_TYPE);
  useEffect(() => {
    if (!isDimensionsLoading && !isNameMapping && dimensionsData) {
      const { erpDimensions } = dimensionsData;
      setDimensions(
        syncInternalID
          ? erpDimensions.filter((x) => x.syncInternalID === syncInternalID)
          : erpDimensions,
      );
    }
  }, [dimensionsData, isDimensionsLoading, isNameMapping, syncInternalID]);

  const handleOK = async () => {
    const fieldValue = form.getFieldsValue();
    const { mappingField } = fieldValue;
    const scriptID = mappingField?.key ?? null;
    let variables = {
      sourceType: field.sourceType,
      input: {
        scriptID,
        mappingField: scriptID
          ? {
              key: scriptID,
              meta: JSON.stringify({
                scriptID,
              }),
            }
          : null,
        mappingName: mappingField?.label ?? null,
      },
    };

    if (isNameMapping) {
      const current = sourceTypes.find((x) => x.label === scriptID);
      variables = {
        sourceType: current.sourceType,
        input: {
          isNameField: true,
        },
      };
    }

    try {
      await updateSourceType({ variables });
      Notifier.notification({
        type: "success",
        message: "Changes saved!",
        description: `Your changes to '${field.label}' have been saved.`,
      });
    } catch {
      Notifier.notification({
        type: "error",
        message: "Update mapping",
        description: "Failed to update mapping. Please try again.",
      });
    }
    onComplete();
  };

  if (dimensionsError) return <ComponentError size="large" />;
  return (
    <Modal
      visible
      title="Update mapping"
      okText="Save changes"
      okButtonProps={{ type: "primary" }}
      onOk={handleOK}
      cancelButtonProps={{ type: "cancel" }}
      onCancel={onCancel}
    >
      <ModalDescription>
        Select a transaction line field mapping for &apos;{field.label}&apos;.
      </ModalDescription>
      <Form>
        <MappingFieldDropdown
          {...{
            field,
            form,
            dimensions,
            sourceTypes,
            isNameMapping,
          }}
        />
      </Form>
    </Modal>
  );
};

MapFieldModal.propTypes = {
  field: PropTypes.object,
  onCancel: PropTypes.func,
  onComplete: PropTypes.func,
  form: PropTypes.object,
  sourceTypes: PropTypes.arrayOf(PropTypes.object),
};

export default Form.create({})(MapFieldModal);
