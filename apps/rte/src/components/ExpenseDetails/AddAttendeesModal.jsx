import { useEffect, useState } from "react";
import _compact from "lodash/compact";
import _get from "lodash/get";
import PropTypes from "prop-types";
import styled from "styled-components";
import { v4 as uuidv4 } from "uuid";

import {
  Alert,
  Collapse,
  Form,
  Icon,
  Inline,
  Input,
  Modal,
  OverlineLabel,
  Radio,
} from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import SimpleButton from "../SimpleButton";

const { Panel } = Collapse;
const RadioGroup = Radio.Group;

const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

const RadioGroupStyled = styled(RadioGroup)`
  width: 100%;
  padding-top: 8px !important;
`;

const RadioStyled = styled(Radio)`
  display: block !important;
  margin-bottom: 1rem !important;
`;

const CustomRadioStyled = styled(RadioStyled)`
  margin-bottom: 0 !important;

  .ant-form-item {
    display: inline-block !important;
    width: 100%;
    margin-bottom: 0 !important;

    .ant-form-item-label {
      line-height: 1 !important;
      vertical-align: top !important;

      label {
        font-size: 0.875rem !important;
      }
    }
  }
`;

const AddAnotherBtn = styled(SimpleButton)`
  color: ${Colors.link_blue};
  margin: 1.25rem 0;
`;

const NeedsName = styled.span`
  color: ${Colors.danger_red};
  font-size: 700;
`;

const NeedsRelationship = styled.span`
  color: ${Colors.danger_red};
`;

const CollapseStyled = styled(Collapse)`
  margin: 0 -1.5rem !important;
`;

const PanelStyled = styled(Panel)`
  padding: 0 0.625rem !important;
  border-bottom: 1px solid ${Colors.bg_gray};

  &.ant-collapse-item-active {
    background: ${Colors.bg_gray} !important;
  }

  .ant-collapse-content-box {
    height: 20rem;
  }
`;

const AddIcon = styled(Icon)`
  vertical-align: 0.0625rem !important;
  margin-right: 0.625rem;
`;

const DeleteIcon = styled(Icon)`
  color: ${Colors.danger_red};
`;

const InlineStyled = styled(Inline)`
  padding-right: 0.875rem;
`;

const Relationships = {
  Guest: "Business guest",
  Customer: "Customer",
  Employee: "Employee",
  Custom: "Custom",
};

const hasValue = (obj, value) => Object.values(obj).includes(value);

export const AddAttendeesModal = ({
  attendees: currentAttendees,
  form,
  isFieldUpdating,
  updateAttendees,
  onClose,
  userFullName,
}) => {
  const [hasError, setHasError] = useState(false);
  const [activePanel, setActivePanel] = useState(null);
  const [attendees, setAttendees] = useState(() => {
    const attendeesForm = currentAttendees?.length
      ? currentAttendees
      : [
          {
            fullName: userFullName,
            relationship: Relationships.Employee,
          },
        ];
    return attendeesForm.map((attendee, index) => ({
      id: index,
      uuid: uuidv4(),
      fullName: attendee.fullName,
      relationship: hasValue(Relationships, attendee.relationship)
        ? attendee.relationship
        : Relationships.Custom,
      custom: hasValue(Relationships, attendee.relationship) ? null : attendee.relationship,
    }));
  });

  useEffect(() => {
    attendees.forEach((attendee) => {
      form.setFieldsValue({
        [`attendees[${attendee.id}].fullName`]: attendee.fullName,
        [`attendees[${attendee.id}].relationship`]: attendee.relationship,
        [`attendees[${attendee.id}].custom`]: attendee.custom,
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddAttendee = async () => {
    if (hasError) setHasError(false);

    form.validateFields(async (err, values) => {
      if (!err) {
        const atts = _get(values, "attendees", []);
        const newAttendees = _compact(
          atts.map((attendee) => {
            if (!attendee.fullName || !attendee.relationship) return null;
            return {
              fullName: attendee.fullName,
              relationship: attendee.custom || attendee.relationship,
            };
          }),
        );
        await updateAttendees(newAttendees);
        onClose();
      }
    });
  };

  const handleDelete = (e, attendee) => {
    e.stopPropagation();
    setAttendees(attendees.filter((att) => att.id !== attendee.id));
  };

  const handleOnRelationshipChanged = (e, attendee) => {
    const { target } = e;
    if (target.value !== Relationships.Custom) {
      form.resetFields([`attendees[${attendee.id}].custom`]);
    }
  };

  const handleAdd = () => {
    const attendee = {
      uuid: uuidv4(),
      fullName: null,
      relationship: Relationships.Guest,
    };
    setAttendees((prevAttendees) => [...prevAttendees, { ...attendee, id: prevAttendees.length }]);
    setActivePanel(`${attendee.uuid}`);
  };

  const renderPanel = (attendee) => {
    const fullNameId = `attendees[${attendee.id}].fullName`;
    const relationshipId = `attendees[${attendee.id}].relationship`;
    const customId = `attendees[${attendee.id}].custom`;

    const fullNameField = form.getFieldValue(fullNameId);
    const relationshipField = form.getFieldValue(relationshipId);
    const customField = form.getFieldValue(customId);

    const fullName = fullNameField || attendee.fullName;
    const relationship = relationshipField || attendee.relationship;
    const custom = customField || attendee.custom;

    const hasCustomRelationship = relationship === Relationships.Custom;
    const customRelationship = custom || <NeedsRelationship>Needs relationship</NeedsRelationship>;
    const header = (
      <InlineStyled
        left={
          <OverlineLabel
            label={fullName || <NeedsName>Needs attendee name</NeedsName>}
            text={hasCustomRelationship ? customRelationship : relationship}
            styleLabel={{
              color: Colors.midnight,
              fontSize: "0.875rem",
              fontWeight: 700,
            }}
            styleText={{
              color: Colors.monumental,
              fontSize: "0.75rem",
              fontWeight: 400,
            }}
          />
        }
        right={
          <SimpleButton onClick={(e) => handleDelete(e, attendee)}>
            <DeleteIcon type="close" />
          </SimpleButton>
        }
      />
    );

    const relationships = (
      <>
        <RadioStyled value={Relationships.Guest}>{Relationships.Guest}</RadioStyled>
        <RadioStyled value={Relationships.Customer}>{Relationships.Customer}</RadioStyled>
        <RadioStyled value={Relationships.Employee}>{Relationships.Employee}</RadioStyled>
        {relationship !== Relationships.Custom && (
          <RadioStyled value={Relationships.Custom}>{Relationships.Custom}</RadioStyled>
        )}
        {relationship === Relationships.Custom && (
          <CustomRadioStyled value={Relationships.Custom}>
            <Form.Field
              as={Input}
              options={{
                id: customId,
                initialValue: custom,
                rules: [
                  {
                    required: true,
                    message: "Please enter a relationship",
                  },
                ],
              }}
              item={{
                label: "Custom",
                form,
              }}
              element={{
                size: "large",
              }}
            />
          </CustomRadioStyled>
        )}
      </>
    );

    return (
      <PanelStyled key={attendee.uuid} header={header} forceRender>
        <Form.Field
          as={Input}
          options={{
            id: fullNameId,
            initialValue: fullName,
            rules: [
              {
                required: true,
                message: "Please enter a name",
              },
            ],
          }}
          item={{
            label: "Name",
            form,
          }}
          element={{
            size: "large",
          }}
        />
        <Form.Field
          as={RadioGroupStyled}
          options={{
            id: relationshipId,
            initialValue: relationship,
            onChange: (e) => handleOnRelationshipChanged(e, attendee),
          }}
          item={{
            label: "Business relationship",
            form,
          }}
          element={{
            children: relationships,
          }}
        />
      </PanelStyled>
    );
  };

  return (
    <Modal
      visible
      title="Attendees"
      okText="Update expense"
      onOk={handleAddAttendee}
      okButtonProps={{ type: "primary", loading: isFieldUpdating }}
      onCancel={onClose}
      cancelButtonProps={{ type: "cancel" }}
    >
      <>
        {hasError && (
          <AlertStyled
            message="Oops! Something went wrong. Please try again."
            type="error"
            showIcon
          />
        )}
        <Form hideRequiredMark>
          <CollapseStyled
            accordion
            bordered={false}
            activeKey={activePanel}
            onChange={(active) => setActivePanel(active)}
          >
            {attendees.map((attendee) => renderPanel(attendee))}
          </CollapseStyled>
        </Form>
        <AddAnotherBtn id="add-another-attendee-btn" onClick={handleAdd}>
          <AddIcon type="plus" />
          Add another
        </AddAnotherBtn>
      </>
    </Modal>
  );
};

AddAttendeesModal.propTypes = {
  attendees: PropTypes.array,
  form: PropTypes.object.isRequired,
  isFieldUpdating: PropTypes.bool,
  updateAttendees: PropTypes.func,
  onClose: PropTypes.func,
  userFullName: PropTypes.string,
};

export default Form.create({})(AddAttendeesModal);
