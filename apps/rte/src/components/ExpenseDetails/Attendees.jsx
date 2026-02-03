import { useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";
import { v4 as uuidv4 } from "uuid";

import { Inline } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ReadOnlyField from "../ReadOnlyField";
import SimpleButton from "../SimpleButton";
import AddAttendeesModal from "./AddAttendeesModal";

const AddNewBtn = styled(SimpleButton)`
  color: ${Colors.link_blue};
`;

const EditBtn = styled(SimpleButton)`
  color: ${Colors.link_blue};
  position: absolute;
  right: 0;
  top: 0.125rem;
  font-size: 0.75rem;
`;

const AttendeesList = styled.div`
  position: relative;
  max-width: 31.25rem !important;
`;

const NoValueLabel = styled.label`
  color: ${Colors.monumental};
`;

const Attendees = ({
  canEdit,
  expense,
  isFieldUpdating,
  isRequired,
  onChange,
  value: attendees,
}) => {
  const { ID, user } = expense;
  const [showAddAttendeesModal, setShowAddAttendeesModal] = useState(false);

  const toggleAddAttendeesModal = () => {
    setShowAddAttendeesModal(!showAddAttendeesModal);
  };
  let renderThis;
  if (attendees && attendees.length > 0) {
    const attendeesWithId = attendees.map((attendee) => ({
      ...attendee,
      id: uuidv4(),
    }));
    const list = attendeesWithId.map((attendee) => (
      <Inline
        key={`${attendee.fullName}${attendee.id}`}
        left={attendee.fullName}
        right={attendee.relationship}
        rightStyle={{
          color: Colors.monumental,
          fontSize: "0.75rem",
          lineHeight: "1.25rem",
        }}
      />
    ));
    renderThis = (
      <AttendeesList>
        <ReadOnlyField
          required={isRequired}
          label="Attendees"
          text={list || <NoValueLabel>No attendees added</NoValueLabel>}
        />
        {canEdit && (
          <EditBtn id={`${ID}-edit-attendees-btn`} onClick={toggleAddAttendeesModal}>
            Edit
          </EditBtn>
        )}
      </AttendeesList>
    );
  } else {
    renderThis = (
      <ReadOnlyField
        required={isRequired}
        label="Attendees"
        text={
          canEdit ? (
            <AddNewBtn id={`${ID}-add-attendees-btn`} onClick={toggleAddAttendeesModal}>
              Add new
            </AddNewBtn>
          ) : (
            <NoValueLabel>No attendees added</NoValueLabel>
          )
        }
      />
    );
  }
  return (
    <>
      {renderThis}
      {showAddAttendeesModal && (
        <AddAttendeesModal
          {...{
            attendees,
            isFieldUpdating,
            onClose: toggleAddAttendeesModal,
            updateAttendees: onChange,
            userFullName: user.fullName,
          }}
        />
      )}
    </>
  );
};

Attendees.propTypes = {
  canEdit: PropTypes.bool,
  expense: PropTypes.object,
  isFieldUpdating: PropTypes.bool,
  isRequired: PropTypes.bool,
  onChange: PropTypes.func,
  value: PropTypes.array,
};

export default Attendees;
