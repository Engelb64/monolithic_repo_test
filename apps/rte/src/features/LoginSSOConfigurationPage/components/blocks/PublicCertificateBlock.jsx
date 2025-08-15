import { useEffect, useState } from "react";
import PropTypes from "prop-types";

import { Button, Form, Input } from "@core/ui-legacy";

import DataBlock from "../DataBlock";
import { Block } from "../styledComponents";

const PublicCertificateBlock = ({
  isEditMode,
  form,
  blockProps,
  publicCertificate,
  setIsShowingImportCertDialog,
}) => {
  const [certificate, setCertificate] = useState("");
  useEffect(() => {
    setCertificate(form.getFieldValue("publicCertificate"));
  }, [form]);
  return isEditMode ? (
    <>
      <Block>
        <Form.Field
          as={Input.TextArea}
          options={{
            id: "publicCertificate",
            rules: [
              {
                required: true,
                message: `Enter ${blockProps.label}`,
              },
            ],
            initialValue: publicCertificate,
          }}
          item={{
            label: blockProps.label,
            required: true,
            form,
          }}
          element={{
            placeholder: `Enter ${blockProps.label}`,
            size: "large",
            rows: 1,
          }}
        />
      </Block>
      <Block style={{ display: "block" }}>
        <Button
          id="import-public-cert-btn"
          type="quaternary"
          size="large"
          icon="file-text"
          onClick={() => setIsShowingImportCertDialog(true)}
        >
          Import Certificate
        </Button>

        {certificate && (
          <Button
            id="delete-cert-btn"
            type="deny"
            size="large"
            icon="delete"
            onClick={() =>
              form.setFieldsValue({
                publicCertificate: "",
              })
            }
            style={{ marginLeft: "0.5rem" }}
          >
            Delete Certificate
          </Button>
        )}
      </Block>
    </>
  ) : (
    <DataBlock title={blockProps.label} value={publicCertificate} />
  );
};

PublicCertificateBlock.propTypes = {
  isEditMode: PropTypes.bool,
  form: PropTypes.object,
  blockProps: PropTypes.object,
  publicCertificate: PropTypes.string,
  setIsShowingImportCertDialog: PropTypes.func,
};

export default PublicCertificateBlock;
