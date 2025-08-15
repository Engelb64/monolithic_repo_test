import { useCallback, useState } from "react";

import { Button, Input, Label, Modal, RadioGroup, RadioGroupItem, Text } from "@core/ui";

type ExportReportModalProps = {
  closeModal: () => void;
  isLoading: boolean;
  onSave: (reportName: string, fileFormat: string) => Promise<void>;
  open: boolean;
};

export const ExportReportModal = ({
  closeModal,
  onSave,
  open,
  isLoading,
}: ExportReportModalProps) => {
  const [fileFormat, setFileFormat] = useState("csv");
  const [reportName, setReportName] = useState("");
  const [isInvalidName, setIsInvalidName] = useState(false);

  const handleSave = useCallback(async () => {
    if (!reportName) {
      setIsInvalidName(true);
      return;
    }
    await onSave(reportName, fileFormat);
  }, [fileFormat, onSave, reportName]);

  const handleChangeReportName = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.value?.length) {
        setIsInvalidName(false);
      }
      setReportName(e.target.value);
    },
    [setReportName, setIsInvalidName],
  );

  return (
    <Modal
      open={open}
      closeModal={closeModal}
      title="Export report"
      actionButtons={[
        <Button key="cancel" variant="secondary" text="Cancel" onClick={closeModal} size="large" />,
        <Button
          key="save"
          variant="primary"
          size="large"
          text="Export"
          iconPosition="left"
          iconName="Download"
          loading={isLoading}
          onClick={handleSave}
        />,
      ]}
    >
      <div className="mb-2">
        <Label>Report name</Label>
        <Input
          value={reportName}
          onChange={handleChangeReportName}
          placeholder="Report name"
          className={isInvalidName ? "border-danger-500 border-solid" : undefined}
        />
        {isInvalidName && (
          <Text className="ml-2" color="danger-500">
            Enter a name for your export
          </Text>
        )}
      </div>
      <div className="mb-[2rem] ">
        <Label>File format</Label>
        <RadioGroup value={fileFormat} onValueChange={setFileFormat}>
          <div className="flex items-center">
            <RadioGroupItem value="csv" />
            <Text className="ml-2">.csv</Text>
          </div>
          <div className="flex items-center">
            <RadioGroupItem value="xls" />
            <Text className="ml-2">.xlsx</Text>
          </div>
        </RadioGroup>
      </div>
    </Modal>
  );
};
