import { createRef, PureComponent } from "react";
import loadimage from "blueimp-load-image";
import PropTypes from "prop-types";
import styled from "styled-components";

import { ImageZoomer } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { getUriWithCorsProxy } from "../../services/rest/api";

const Receipt = styled.div`
  width: 100%;
  height: ${({ isSmartReceipt }) =>
    isSmartReceipt ? "calc(100vh - 64px);" : "calc(100vh - 224px);"};
  max-height: "90vh";
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
`;

const ReceiptImgSkeleton = styled.div`
  position: absolute;
  height: 100%;
  width: 100%;
  background-color: ${Colors.fog_gray};
`;

// # rotations to EXif orientation
export const ROTATIONS = {
  NONE: 0,
  LEFT_1: 8,
  LEFT_2: 3,
  LEFT_3: 6,
};

class ReceiptImg extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      imageWasReplaced: false,
    };
  }

  imageCanvas = createRef();

  loader = createRef();

  componentDidMount() {
    const { onClick, src, backgroundSize, aspectRatio, orientation } = this.props;
    this.handleLoadImage({ onClick, src, backgroundSize, aspectRatio }, orientation);
  }

  componentDidUpdate(prevProps) {
    const { src: prevSrc, orientation: prevOrientation } = prevProps;
    const { onClick, src, backgroundSize, aspectRatio, orientation } = this.props;

    if (prevSrc !== src || orientation !== prevOrientation) {
      this.handleLoadImage({ onClick, src, backgroundSize, aspectRatio }, orientation);
    }
  }

  handleLoadImage = ({ onClick, src, backgroundSize, aspectRatio }, orientation) => {
    const imageSrc = src.startsWith("data:") ? src : getUriWithCorsProxy(src);
    this.loader.current.style.display = "block";
    loadimage(
      imageSrc,
      (img) => {
        if (img && img.style && this.imageCanvas.current) {
          if (this.loader.current) {
            this.loader.current.style.display = "none";
          }
          img.style.maxWidth = "100%";
          img.style.maxHeight = "100%";
          img.onClick = onClick;
          this.imageCanvas.current.replaceChildren(img);
          this.setState({ imageWasReplaced: true });
        }
      },
      {
        canvas: true,
        aspectRatio,
        meta: true,
        orientation,
        ...(backgroundSize === "contain" ? { contain: true } : {}),
        ...(backgroundSize === "cover" ? { cover: true } : {}),
      },
    );
  };

  render() {
    const { src, withZoom, isModalView, isSmartReceipt, ...rest } = this.props;
    return (
      <>
        <ReceiptImgSkeleton data-testid="receipt-img-skeleton" ref={this.loader} />
        <ImageZoomer
          isSmartReceipt={isSmartReceipt}
          disabled={!withZoom}
          isModalView={isModalView}
          imageWasReplaced={this.state.imageWasReplaced}
        >
          <Receipt isSmartReceipt={isSmartReceipt} {...rest} ref={this.imageCanvas} />
        </ImageZoomer>
      </>
    );
  }
}

ReceiptImg.propTypes = {
  onClick: PropTypes.func,
  src: PropTypes.string,
  backgroundSize: PropTypes.oneOf(["contain", "cover"]),
  aspectRatio: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  orientation: PropTypes.number,
  withZoom: PropTypes.bool,
  isModalView: PropTypes.bool,
  isSmartReceipt: PropTypes.bool,
};

ReceiptImg.defaultProps = {
  backgroundSize: "contain",
  aspectRatio: null,
  orientation: 0,
  withZoom: false,
  isModalView: false,
  isSmartReceipt: false,
};

export default ReceiptImg;
