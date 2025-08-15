import { useCallback } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Heading, Icon, Spin, Upload } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import DropSVGIcon from "../../../assets/imgs/drop-csv.svg?react";

const Wrapper = styled.div`
  margin-top: 1.5rem;
`;

const Dragger = styled(Upload.Dragger)`
  min-height: 12.75rem;

  && {
    border-radius: 0.5rem;
    background-color: ${Colors.splits_gray};
    border: none;
  }
`;

const StyledIcon = styled(Icon)`
  font-size: 0.75rem;
  position: absolute;
  top: 0.125rem;
  height: 1.25rem;
  width: 1.25rem;
  border-radius: 999px;
  overflow: hidden;
  display: flex;
  align-items: center;
  right: 0.125rem;
  background: ${Colors.fog_gray};
  justify-content: center;
`;

const DraggerContent = styled.div`
  min-height: 12.75rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  row-gap: 0.5rem;
`;

const OrText = styled.p`
  color: ${Colors.monumental};
`;

const FauxBtn = styled.p`
  background-color: ${Colors.primary};
  color: ${Colors.white};
  border-radius: 0.25rem;
  padding: 0.25rem 0.75rem;
`;

const ImgPreviewWrapper = styled.div`
  border-radius: 0.25rem;
  background: ${Colors.placeholder_gray};
  padding: 1.75rem 1rem;
  position: relative;
`;

const ImgPreview = styled.img`
  height: 100%;
  width: 100%;
  max-height: 64px;
  max-width: 132px;
  object-fit: contain;
`;

const SpanClickLink = styled.span`
  text-decoration: underline;
  color: ${Colors.link};
`;

const Label = styled.label`
  font-weight: 375;

  && {
    font-size: 0.75rem;
  }

  line-height: 20px;
  color: ${Colors.primary};
  margin-bottom: 0.5rem;
`;

const SpinStyled = styled(Spin)`
  background-color: transparent !important;
`;
/**
 * @typedef OnChangeParameter
 * @type {object}
 * @property {File} file - file uploaded
 * Draggable File Uploader
 * @param {object} props - on file change
 * @param {function(OnChangeParameter):void} props.onChange - on file change
 * @param {string} props.accept - mime types to accept for upload
 * @param {number} props.maxSize - max size to allow for upload
 * @param {string} [props.label] - label for uploader
 * @param {File} [props.file] - name of uploaded file
 * @param {string} [props.imageUrl] - image URL
 * @param {boolean} [props.isLoading] - is image loading
 * @returns {React.ReactNode}
 */
export const DraggerField = ({ onChange, file, imageUrl, accept, maxSize, isLoading, label }) => {
  const handleRemove = (e) => {
    e.stopPropagation();
    onChange({});
  };

  const handleChange = useCallback(
    (e) => {
      onChange({ file: e.file });
    },
    [onChange],
  );
  const handleBeforeUpload = useCallback((e) => e.size < maxSize, [maxSize]);

  return (
    <Wrapper>
      {label && <Label>{label}</Label>}
      <Dragger
        name="file"
        accept={accept}
        onChange={handleChange}
        beforeUpload={handleBeforeUpload}
        customRequest={() => Promise.resolve()}
        showUploadList={false}
      >
        <DraggerContent>
          {imageUrl && (
            <>
              <ImgPreviewWrapper>
                <ImgPreview src={imageUrl} alt="uploaded" />
                <StyledIcon type="close" onClick={handleRemove} />
              </ImgPreviewWrapper>
              <Heading as="h5">{file?.name}</Heading>
              <p>
                Drop to replace or
                <SpanClickLink>&nbsp;choose a new file</SpanClickLink>
              </p>
            </>
          )}
          {isLoading ? (
            <SpinStyled size="large" />
          ) : (
            !imageUrl && (
              <>
                <DropSVGIcon />
                <Heading as="h5">Drop logo file to upload</Heading>
                <OrText>or</OrText>
                <FauxBtn>Choose file</FauxBtn>
              </>
            )
          )}
        </DraggerContent>
      </Dragger>
    </Wrapper>
  );
};
DraggerField.propTypes = {
  onChange: PropTypes.func.isRequired,
  accept: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired,
  maxSize: PropTypes.number.isRequired,
  file: PropTypes.object,
  imageUrl: PropTypes.string,
  isLoading: PropTypes.bool,
};
