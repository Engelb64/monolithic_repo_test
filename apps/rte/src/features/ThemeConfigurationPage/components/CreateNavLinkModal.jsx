import { useCallback, useMemo, useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Heading, Input, Modal, Select } from "@core/ui-legacy";

import { isValidURL } from "../../../common/isValidUrl";

const StyledModal = styled(Modal)`
  .ant-modal-content {
    padding-top: 1rem;
  }
`;

const Content = styled.div`
  display: flex;
  flex-direction: column;
  row-gap: 0.5rem;
  margin-top: 1.5rem;
`;

const SelectLabel = styled.label`
  display: flex;
  flex-direction: column;
`;

const options = [
  { key: "BLANK", label: "Open in a new tab" },
  { key: "SELF", label: "Open in current tab" },
];

const DEFAULT_VALUES = {
  target: "BLANK",
  title: "",
  address: "",
};
/**
 * @typedef AddLinkParams
 * @type {object}
 * @property {('BLANK' | 'SELF')} target
 * @property {string} title
 * @property {string} address
 * Theme Configuration Page
 * @param {object} props - form props and router props
 * @param {boolean} [props.isOpen] - is the modal open
 * @param {function(): void} props.onClose - close the modal
 * @param {function(AddLinkParams): void} props.addLink - add link
 * @param {string[]} props.navLinks - list of current navlink paths.
 * @returns {React.ReactNode}
 */
export const CreateNavLinkModal = ({ isOpen, onClose, navLinks, addLink }) => {
  const [target, setTarget] = useState(DEFAULT_VALUES.target);
  const [title, setTitle] = useState(DEFAULT_VALUES.title);
  const [address, setAddress] = useState(DEFAULT_VALUES.address);

  const setLinkTitle = useCallback((e) => {
    setTitle(e.target.value);
  }, []);
  const setLinkAddress = useCallback((e) => {
    setAddress(e.target.value);
  }, []);
  const hasError = useMemo(() => navLinks.includes(address), [navLinks, address]);

  const handleClose = useCallback(() => {
    setTarget(DEFAULT_VALUES.target);
    setTitle(DEFAULT_VALUES.title);
    setAddress(DEFAULT_VALUES.address);
    onClose();
  }, [onClose]);

  const canAdd = !!title && !!isValidURL(address) && !hasError;

  const handleOk = useCallback(() => {
    if (!canAdd) return;
    addLink({ address, target, title });
    handleClose();
  }, [addLink, address, canAdd, handleClose, target, title]);

  return (
    <StyledModal
      visible={isOpen}
      okText="Add nav link"
      onCancel={handleClose}
      onOk={handleOk}
      okButtonProps={{ disabled: !canAdd }}
    >
      <Heading as="h4">New navigation link</Heading>
      <Content>
        <label htmlFor="linkTitle">
          Link title *
          <Input
            id="linkTitle"
            value={title}
            onChange={setLinkTitle}
            placeHolder="Enter link title"
          />
        </label>
        <label htmlFor="linkAddress" className={hasError ? "has-error" : ""}>
          Link address *
          <Input
            id="linkAddress"
            value={address}
            onChange={setLinkAddress}
            placeHolder="Enter link address"
          />
          {hasError && <div className="ant-form-explain">Address must be unique</div>}
        </label>
        <SelectLabel htmlFor="linkTarget">
          Link behavior
          <Select key={isOpen} defaultValue={target} id="linkTarget" onChange={setTarget}>
            {options.map(({ key, label }) => (
              <Select.Option key={key} label={label}>
                {label}
              </Select.Option>
            ))}
          </Select>
        </SelectLabel>
      </Content>
    </StyledModal>
  );
};

CreateNavLinkModal.propTypes = {
  isOpen: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  addLink: PropTypes.func.isRequired,
  navLinks: PropTypes.arrayOf(PropTypes.string),
};
