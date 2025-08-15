import PropTypes from "prop-types";
import styled from "styled-components";
import { generateMedia } from "styled-media-query";

import ReceiptImg from "../Receipt/ReceiptImg";

const media = generateMedia({
  medium: "62.75rem",
});

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  position: relative;
  height: 800px;
  max-height: 100vh;
  ${media.greaterThan("medium")`
    height: 100%;
  `};
`;

const MapScreenshot = ({ receipts }) => {
  const renderReceipt = () => {
    const mapScreenshot = receipts[0];
    if (!mapScreenshot) {
      return null;
    }
    const fileName = mapScreenshot.fileID.split("/").pop();
    const receiptElementID = `receipt-image-${fileName.replace(/\s/gu, "_")}`;

    return (
      <ReceiptImg
        {...{
          id: receiptElementID,
          "data-testid": receiptElementID,
          key: mapScreenshot.URI,
          src: mapScreenshot.URI,
          backgroundSize: "cover",
          withZoom: true,
        }}
      />
    );
  };

  return <Wrapper>{renderReceipt()}</Wrapper>;
};

MapScreenshot.propTypes = {
  receipts: PropTypes.array,
};

export default MapScreenshot;
