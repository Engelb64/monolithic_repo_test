import { Fragment, useEffect, useState } from "react";
import { isEqual } from "lodash";

import { Form, Notifier } from "@core/ui-legacy";

import { useGetAllPrograms, useUpdateLoyaltyProgram } from "../../../common/useTravelInfo";
import { LOYALTY_PROGRAMS } from "../constants";
import CancelModal from "./CancelModal";
import LoyaltyForm from "./LoayltyForm";
import { Block, ButtonCancel, ButtonEdit, ButtonUpdate, Text, Title } from "./styledComponents";

export type programTypes = "AIR" | "HOTEL" | "CAR";

export type IAllPrograms = {
  AIR: { ID: string; name: string }[];
  CAR: { ID: string; name: string }[];
  HOTEL: { ID: string; name: string }[];
};

export type IProgram = {
  appliedTo: string[];
  id: string;
  issuedBy: string;
  type: string;
};

type ILoyaltyProps = {
  addChangesCallback: (cb: () => boolean, name: string) => void;
  data: IProgram[];
  form: any;
  isEditMode: boolean;
  setEditMode: (isEdit: boolean) => void;
  userID: string;
};

const Loyalty: React.FC<ILoyaltyProps> = ({
  form,
  data,
  isEditMode,
  setEditMode,
  userID,
  addChangesCallback,
}): React.ReactElement => {
  const allPrograms: IAllPrograms = useGetAllPrograms();
  const [isShowCancelDialog, setShowCancelDialog] = useState(false);
  const [currentData, updateData] = useState(data);
  const { updateLoyaltyProgram, loading } = useUpdateLoyaltyProgram(userID);

  useEffect(() => {
    if (data.length) {
      updateData(data);
    }
  }, [data, updateData]);

  const getFilteredLoyaltyPrograms = (programs: IProgram[]): IProgram[] =>
    programs
      .filter((program) => program.issuedBy && program.id)
      .map((program) => ({ ...program, id: program.id.trim() }));

  const wasChanges = () => !isEqual(getFilteredLoyaltyPrograms(currentData), data);

  useEffect(() => {
    addChangesCallback(wasChanges, LOYALTY_PROGRAMS);
  }, [currentData]);

  const onSubmit = () => {
    form.validateFields(async (err: any) => {
      if (err) {
        return;
      }
      try {
        const filteredData = getFilteredLoyaltyPrograms(currentData);
        if (isEqual(filteredData, data)) {
          updateData(data);
        } else {
          await updateLoyaltyProgram({
            // @ts-ignore
            variables: {
              input: { spotnana: filteredData },
            },
          });
        }
        setEditMode(false);
        Notifier.notification({
          type: "success",
          message: "Changes saved",
          description: "Loyalty programs have been saved.",
        });
      } catch {
        Notifier.notification({
          type: "error",
          message: "Changes save",
          description: "Loyalty programs have not been saved.",
        });
      }
    });
  };

  const onOk = () => setShowCancelDialog(false);

  const onDiscardChanges = () => {
    setEditMode(false);
    setShowCancelDialog(false);
    updateData(data);
  };

  const onCancelClick = () => {
    if (wasChanges()) {
      setShowCancelDialog(true);
    } else {
      updateData(data);
      setEditMode(false);
    }
  };

  const getAction = () =>
    isEditMode ? (
      <ButtonCancel data-testid="cancel-loyalty-pref-btn" type="quaternary" onClick={onCancelClick}>
        Cancel
      </ButtonCancel>
    ) : (
      <ButtonEdit
        data-testid="edit-loyalty-pref-btn"
        type="quaternary"
        onClick={() => setEditMode(true)}
      >
        Edit
      </ButtonEdit>
    );

  // @ts-ignore
  const renderValue = (value = "") => <Block.Value>{value}</Block.Value>;

  const renderBlock = (title: string, type: programTypes): React.ReactElement => {
    const valuesByType = data.filter((program) => program.type === type);
    const renderedValues = valuesByType.map((program) => {
      const programsByType = allPrograms[type];
      const currentProgram = programsByType.find((pr) => pr.ID === program.issuedBy);
      if (!currentProgram && program.id) {
        return null;
      }
      return (
        <Fragment key={program.id}>
          {renderValue(currentProgram?.name)}
          {renderValue(program.id)}
        </Fragment>
      );
    });

    return (
      <Block>
        {/* @ts-ignore */}
        <Block.Title>{title}</Block.Title>
        {renderedValues.length ? renderedValues : "None added"}
      </Block>
    );
  };

  return (
    <>
      <Title>
        <Text>Loyalty programs</Text>
        {getAction()}
      </Title>
      <Form id="loyalty-programs-preferences">
        {isEditMode ? (
          <LoyaltyForm
            form={form}
            data={currentData}
            update={updateData}
            allPrograms={allPrograms}
          />
        ) : (
          <>
            {renderBlock("Air", "AIR")}
            {renderBlock("Lodging", "HOTEL")}
            {renderBlock("Car rental", "CAR")}
          </>
        )}
      </Form>
      {isEditMode ? (
        <ButtonUpdate
          data-testid="update-loyalty-pref-btn"
          type="primary"
          size="large"
          onClick={onSubmit}
          loading={loading}
        >
          Update
        </ButtonUpdate>
      ) : null}
      {isShowCancelDialog && <CancelModal isVisible onCancel={onDiscardChanges} onOk={onOk} />}
    </>
  );
};

// @ts-ignore
export default Form.create({})(Loyalty);
