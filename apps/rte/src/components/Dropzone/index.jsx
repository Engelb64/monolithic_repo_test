import { useState } from "react";
import PropTypes from "prop-types";
import { useDropzone } from "react-dropzone";

import WholePageMask from "./WholePageMask";

export const Dropzone = ({
  onDrop,
  onDropRejected,
  children,
  accept,
  maxSize,
  disabled,
  multiple = false,
  DropZoneMask = WholePageMask,
  ...props
}) => {
  const [isDragging, setIsDragging] = useState(false);

  const {
    getRootProps,
    getInputProps,
    open: openFileDialog,
  } = useDropzone({
    noClick: true,
    noKeyboard: true,
    multiple,
    disabled,
    onDragEnter: () => setIsDragging(true),
    onDragLeave: () => setIsDragging(false),
    onDrop: async (files) => {
      setIsDragging(false);
      await onDrop?.(files);
    },
    onDropRejected: async (files) => {
      setIsDragging(false);
      await onDropRejected?.(files);
    },
    accept,
  });

  return (
    <div {...getRootProps(props)}>
      {children({ openFileDialog })}
      <DropZoneMask isDragging={isDragging} />
      <input {...getInputProps()} />
    </div>
  );
};

Dropzone.propTypes = {
  accept: PropTypes.object,
  maxSize: PropTypes.number,
  children: PropTypes.func,
  disabled: PropTypes.bool,
  multiple: PropTypes.bool,
  onDrop: PropTypes.func,
  onDropRejected: PropTypes.func,
  DropZoneMask: PropTypes.elementType,
};

export default Dropzone;
