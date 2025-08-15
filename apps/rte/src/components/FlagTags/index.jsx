import { forwardRef, Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isNil, last } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Tag, Tooltip } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { generateRandomString } from "@core/ui-legacy/utils";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";
import { getFlagDisplayTitle } from "../../utils/flagUtils";

const TagStyled = sansProps(styled, {
  textcolor: true,
})(Tag)`
  font-size: 0.625rem !important;
  font-weight: 600 !important;
  line-height: 14px !important;
  padding: 0.125rem 0.5rem !important;
  border: none;
  border-radius: 0.75rem !important;
  color: ${({ textcolor }) => textcolor || Colors.midnight}!important;
  letter-spacing: 0 !important;
  margin-right: 0.25rem !important;
  margin-bottom: 0 !important;
  text-transform: uppercase;
`;

const TagMore = styled(TagStyled)`
  padding: 0 0.1875rem !important;
  border-radius: 12px !important;
`;

const FlagWrapper = styled.span`
  ${(props) =>
    props.shouldWrap &&
    `display: flex;
    flex-wrap: wrap;
    align-items: center;
    `}
`;

const FlagsList = styled.ul`
  margin: 0;
`;

const Description = styled.p`
  :not(:last-child) {
    padding-bottom: 0 !important;
  }
`;

const FlagItem = styled.li`
  :last-child {
    ${Description} {
      margin-bottom: 0 !important;
    }
  }

  p {
    margin-top: 0.125rem !important;
    margin-bottom: 0.75rem;
  }
`;

const useBubbleRefs = (bubbles) => {
  const bubbleRefs = useRef([]);

  useEffect(() => {
    bubbleRefs.current = bubbleRefs.current.slice(0, bubbles.length);
  }, [bubbles.length]);

  const setBubbleRef = useCallback((ref, index) => {
    bubbleRefs.current = [...bubbleRefs.current];
    bubbleRefs.current[index] = ref;
  }, []);

  return {
    bubbleRefs,
    setBubbleRef,
  };
};

const useWidthData = (bubbleRefs, maxFlagBubblesWidth, bubbles) => {
  const [widthData, setWidthData] = useState([]);
  useEffect(() => {
    if (bubbleRefs.current.length) {
      setWidthData(
        bubbleRefs.current.reduce((acc, bubbleRef) => {
          const lastWidthData = last(acc);

          // Hack to get widths of potentially hidden bubbles
          const originalDisplay = bubbleRef.style.display;
          bubbleRef.style.display = "initial";
          const bubbleWidth = bubbleRef.offsetWidth;
          bubbleRef.style.display = originalDisplay;

          if (isNil(lastWidthData)) {
            return [
              {
                takenWidth: bubbleWidth,
                visible: bubbleWidth <= maxFlagBubblesWidth,
              },
            ];
          }

          const takenWidth = lastWidthData.takenWidth + bubbleWidth;

          return [
            ...acc,
            {
              takenWidth,
              visible:
                lastWidthData.visible &&
                takenWidth > lastWidthData.takenWidth &&
                takenWidth <= maxFlagBubblesWidth,
            },
          ];
        }, []),
      );
    }
  }, [bubbleRefs, maxFlagBubblesWidth, bubbles]);
  return widthData;
};

const useOverflowData = (widthData) =>
  useMemo(
    () =>
      widthData.reduce(
        (acc, bubbleWidthData, index) => {
          if (!bubbleWidthData.visible) {
            return { ...acc, overflowCount: acc.overflowCount + 1 };
          }

          return {
            ...acc,
            lastVisible: acc.overflowCount > 0 ? acc.lastVisible : index,
          };
        },
        {
          overflowCount: 0,
          lastVisible: 0,
        },
      ),
    [widthData],
  );

const Bubble = forwardRef(({ bubble, visible }, ref) => {
  const bgcolor = bubble.bgColor || Colors.center_yellow;
  const textcolor = bubble.titleColor || Colors.midnight;
  const displayTitle = getFlagDisplayTitle(bubble);

  return (
    <span
      ref={ref}
      key={generateRandomString("bubble-tag")}
      style={{ display: visible ? "initial" : "none" }}
    >
      <TagStyled color={bgcolor} textcolor={textcolor}>
        {displayTitle}
      </TagStyled>
    </span>
  );
});

const Flags = ({ bubbles, maxFlagBubblesWidth }) => {
  const { bubbleRefs, setBubbleRef } = useBubbleRefs(bubbles);
  const widthData = useWidthData(bubbleRefs, maxFlagBubblesWidth, bubbles);
  const { overflowCount, lastVisible } = useOverflowData(widthData);

  return (
    <>
      {bubbles.map((bubble, i) => (
        <Bubble
          {...{
            key: i,
            bubble,
            visible: widthData[i]?.visible,
            ref: (bubbleRef) => {
              setBubbleRef(bubbleRef, i);
            },
          }}
        />
      ))}
      {overflowCount > 0 && (
        <TagMore
          color={bubbles[lastVisible]?.bgColor || Colors.center_yellow}
          textcolor={bubbles[lastVisible]?.titleColor || Colors.midnight}
        >
          +{overflowCount}
        </TagMore>
      )}
    </>
  );
};

Flags.propTypes = {
  bubbles: PropTypes.array,
  maxFlagBubblesWidth: PropTypes.number,
};

const ToolTipContent = ({ flags }) => (
  <FlagsList>
    {flags.map((bubble) => (
      <FlagItem key={generateRandomString("bubble-item-tag")}>
        <TagStyled
          color={bubble.bgColor || Colors.center_yellow}
          textcolor={bubble.titleColor || Colors.midnight}
        >
          {getFlagDisplayTitle(bubble)}
        </TagStyled>
        {bubble.items.map((item) => (
          <Fragment key={item.ID || generateRandomString("bubble-item-tag")}>
            <Description>{item.text}</Description>
          </Fragment>
        ))}
      </FlagItem>
    ))}
  </FlagsList>
);

ToolTipContent.propTypes = {
  flags: PropTypes.array,
};

const FlagTags = ({ flags, placement, multipleFlag, shouldWrap }) => {
  if (!flags?.length) return null;

  // Max width in review and in table
  const maxFlagBubblesWidth = multipleFlag ? 750 : 250;

  return (
    <Tooltip
      overlayClassName="styled-popup"
      title={<ToolTipContent flags={flags} />}
      destroyTooltipOnHide
      placement={placement}
    >
      <FlagWrapper shouldWrap={shouldWrap}>
        <Flags bubbles={flags} maxFlagBubblesWidth={maxFlagBubblesWidth} />
      </FlagWrapper>
    </Tooltip>
  );
};

Bubble.propTypes = {
  bubble: PropTypes.object,
  visible: PropTypes.bool,
};

FlagTags.propTypes = {
  flags: PropTypes.array,
  placement: PropTypes.string,
  multipleFlag: PropTypes.bool,
  shouldWrap: PropTypes.bool,
};

FlagTags.defaultProps = {
  placement: "top",
};

export default FlagTags;
