import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import SimpleBar from "simplebar-react";

import { DASHBOARD_LAYOUT_ID } from "../../../features/NotificationsPage/constants";
import { replaceUrlsWithAnchors } from "../../CardModals/IssueNewCardComponents/utils";
import { MoreDetailsContainer, MoreDetailsText, PurposeText, PurposeTooltip } from "./styles";

type PurposeColumnProps = {
  purpose: string | null;
};

const PurposeColumn = ({ purpose }: PurposeColumnProps) => {
  const columnRef = useRef<HTMLDivElement | null>(null);
  const [isTruncated, setIsTruncated] = useState(false);

  useLayoutEffect(() => {
    const columnElement = columnRef.current;

    if (columnElement) {
      setIsTruncated(columnElement.scrollHeight > columnElement.clientHeight);
    }
  }, []);

  const clickHandler = (e: MouseEvent<HTMLDivElement, globalThis.MouseEvent>) => {
    e.stopPropagation();
  };

  return (
    <PurposeText {...{ ref: columnRef }}>
      {purpose || ""}
      {isTruncated && (
        <MoreDetailsContainer {...{ onClick: clickHandler }}>
          <div>...</div>
          <PurposeTooltip
            {...{
              title: (
                <SimpleBar
                  {...{
                    style: {
                      maxHeight: 300,
                      width: 318,
                    },
                  }}
                >
                  <div
                    {...{
                      dangerouslySetInnerHTML: {
                        __html: replaceUrlsWithAnchors(purpose),
                      },
                    }}
                  />
                </SimpleBar>
              ),
              getPopupContainer: () => document.getElementById(DASHBOARD_LAYOUT_ID)!,
              trigger: "click",
              placement: "bottom",
              align: {
                offset: [0, -5],
              },
            }}
          >
            <MoreDetailsText>More details</MoreDetailsText>
          </PurposeTooltip>
        </MoreDetailsContainer>
      )}
    </PurposeText>
  );
};

export default PurposeColumn;
