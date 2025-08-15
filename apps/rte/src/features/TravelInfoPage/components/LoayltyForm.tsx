import { useEffect, useState, type FC, type ReactElement } from "react";
import type * as React from "react";
import { cloneDeep, remove } from "lodash";
import styled from "styled-components";

import { Button, Form, Icon, Input } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import DataSelector from "../../../components/DataSelector";
import type { IAllPrograms, IProgram, programTypes } from "./Loyalty";
import { Block } from "./styledComponents";

const StyledIcon = styled(Icon)`
  margin-left: 0.6rem !important;
  cursor: pointer;
  color: ${Colors.medium_gray};
  min-width: 1rem;

  :hover {
    color: ${Colors.midnight};
  }
`;

const StyledInputIconWrapper = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
`;

const StyledButton = styled(Button)`
  width: fit-content;
  margin-top: 1rem;
`;

const FieldWrapper = styled.div`
  display: flex;
  flex-direction: row;
  align-items: flex-start;

  > div {
    width: 40%;
  }

  > div:last-child {
    margin-left: 1rem !important;
  }
`;

type IAlertForm = {
  allPrograms: IAllPrograms;
  data: IProgram[];
  form: any;
  update: (alert: IProgram[]) => void;
};

const InputWithIconButton = (props: any): ReactElement => (
  <StyledInputIconWrapper>
    {/* @ts-ignore */}
    <Input {...props} />
    <StyledIcon type="close" onClick={props.onIconClick} />
  </StyledInputIconWrapper>
);

const LoyaltyForm: FC<IAlertForm> = ({ form, allPrograms, data, update }): ReactElement => {
  const getNewField = (type: programTypes): IProgram => ({
    id: "",
    issuedBy: "",
    type,
    appliedTo: [],
  });

  const [blockData, updateBlockData] = useState({
    AIR: [getNewField("AIR")],
    HOTEL: [getNewField("HOTEL")],
    CAR: [getNewField("CAR")],
  }) as any;

  const processBlocksData = (blocks) => {
    const types = ["AIR", "HOTEL", "CAR"] as programTypes[];
    const dataToSet = types.reduce((acc, type) => {
      const fields = getBlockByType(blocks, type);
      if (fields.length) {
        acc[type] = fields;
      } else {
        update([...blocks, getNewField(type)]);
      }
      return acc;
    }, {});
    updateBlockData({ ...blockData, ...dataToSet });
  };

  useEffect(() => {
    if (data) {
      processBlocksData(data);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const getBlockByType = (programs: IProgram[], type: programTypes): IProgram[] =>
    programs.filter((program) => program.type === type);

  const onAddNewField = (type: programTypes): void => {
    const newEmptyField = getNewField(type);
    update([...data, newEmptyField]);
  };

  const onRemoveField = (type: programTypes, index: number): void => {
    const copyData = cloneDeep(blockData[type]);
    const updated = remove(copyData, (program, idx) => idx !== index);
    if (!updated.length) {
      updated.push(getNewField(type));
    }
    const dataToSet = {
      ...blockData,
      [type]: updated,
    };
    update([...dataToSet.AIR, ...dataToSet.CAR, ...dataToSet.HOTEL]);
    form.resetFields();
    setTimeout(() => form.validateFields());
  };

  const handleUpdatePrograms = (
    type: programTypes,
    index: number,
    field: string,
    value: string,
  ): void => {
    const currentProgram: IProgram[] = blockData[type];
    const updated = currentProgram.map((program, idx) => {
      if (idx === index) {
        return { ...program, [field]: value };
      }
      return program;
    });
    const dataToSet = {
      ...blockData,
      [type]: updated,
    };
    update([...dataToSet.AIR, ...dataToSet.CAR, ...dataToSet.HOTEL]);
  };

  const onInputChange =
    (type: programTypes, index: number) => (event: React.ChangeEvent<HTMLInputElement>) => {
      handleUpdatePrograms(type, index, "id", event.target.value);
    };

  const onSelectChange = (type: programTypes, index: number) => (value: string) => {
    handleUpdatePrograms(type, index, "issuedBy", value);
  };

  const customValidateField = (
    neighborId: string,
    value: string,
    callback: (message?: string) => void,
    errorMessage: string,
    neighborErrorMessage: string,
  ): void => {
    const neighborValue = form.getFieldValue(neighborId);
    if (!value && !neighborValue) {
      callback();
      form.setFields({
        [neighborId]: {
          value: "",
          errors: null,
        },
      });
      return;
    }
    if (value && !neighborValue) {
      form.setFields({
        [neighborId]: {
          value: "",
          errors: [new Error(neighborErrorMessage)],
        },
      });
      callback();
      return;
    }
    if (!value && neighborValue) {
      callback(errorMessage);
      return;
    }
    callback();
  };

  const getSelect = (props: any): ReactElement => (
    <Form.Field
      as={DataSelector}
      options={{
        id: props.id,
        initialValue: props.initialValue,
        rules: [
          {
            validator: (...args) =>
              customValidateField(
                props.neighbor,
                args[1],
                args[2],
                props.errorMessage,
                props.neighborErrorMessage,
              ),
          },
        ],
      }}
      item={{
        label: "Loyalty program",
        form,
      }}
      element={{
        placeholder: "Select loyalty program",
        "data-testid": props.id,
        children: props.options,
        onChange: onSelectChange(props.type, props.index),
        getPopupContainer: (trigger) => trigger.parentNode,
      }}
    />
  );

  const getInput = (props: any): ReactElement => (
    <Form.Field
      as={InputWithIconButton}
      options={{
        id: props.id,
        initialValue: props.initialValue,
        rules: [
          {
            validator: (...args) =>
              customValidateField(
                props.neighbor,
                args[1],
                args[2],
                props.errorMessage,
                props.neighborErrorMessage,
              ),
          },
        ],
      }}
      item={{
        label: "Program number",
        form,
      }}
      element={{
        placeholder: "Add number",
        "data-testid": props.id,
        onIconClick: () => onRemoveField(props.type, props.index),
        onChange: onInputChange(props.type, props.index),
        index: props.index,
      }}
    />
  );

  const renderSubBlock = (type: programTypes): ReactElement => {
    const dataByType: IProgram[] = blockData[type];
    const fields = dataByType.map((program, index) => {
      const programsByType = allPrograms[type];
      const select = getSelect({
        id: `${type + index}select`,
        initialValue: program.issuedBy,
        options: programsByType,
        type,
        index,
        neighbor: `${type + index}input`,
        errorMessage: "Please select a program",
        neighborErrorMessage: "Please add program number",
      });
      const input = getInput({
        id: `${type + index}input`,
        initialValue: program.id,
        type,
        index,
        neighbor: `${type + index}select`,
        errorMessage: "Please add program number",
        neighborErrorMessage: "Please select a program",
      });
      return (
        <FieldWrapper key={type + index}>
          {select}
          {input}
        </FieldWrapper>
      );
    });
    return (
      <Block>
        {fields}
        <StyledButton
          icon="plus"
          onClick={() => onAddNewField(type)}
          type="quaternary"
          data-testid={`add-new-loyalty-program-${type}`}
        >
          Add additional loyalty program
        </StyledButton>
      </Block>
    );
  };

  return (
    <>
      <Block>
        {/* @ts-ignore */}
        <Block.Value>Air</Block.Value>
        {renderSubBlock("AIR")}
      </Block>
      <Block>
        {/* @ts-ignore */}
        <Block.Value>Lodging</Block.Value>
        {renderSubBlock("HOTEL")}
      </Block>
      <Block>
        {/* @ts-ignore */}
        <Block.Value>Car Rental</Block.Value>
        {renderSubBlock("CAR")}
      </Block>
    </>
  );
};

export default LoyaltyForm;
