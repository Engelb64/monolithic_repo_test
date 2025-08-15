import { useEffect, useRef, useState, type RefObject } from "react";

import { replaceUrlsWithAnchors } from "../../CardModals/IssueNewCardComponents/utils";
import { Field, FieldLabel } from "../styles";
import { FullPurpose, SeeMoreButton, SeeMoreContainer, ShortPurpose, Value } from "./styles";

const PurposeField = ({ purpose }: { purpose: string }) => {
  const ref: RefObject<HTMLDivElement> = useRef(null);
  const [isTruncated, setIsTruncated] = useState(false);
  const [showFullPurpose, setShowFullPurpose] = useState(false);

  useEffect(() => {
    const element = ref.current;

    if (element) {
      const isTruncated = element.scrollHeight > element.clientHeight;
      setIsTruncated(isTruncated);
    }
  }, []);

  const clickHandler = () => {
    setShowFullPurpose(true);
  };

  const textWithLinks = replaceUrlsWithAnchors(purpose);

  return (
    <Field>
      <FieldLabel>Purpose</FieldLabel>
      <Value>
        {showFullPurpose ? (
          <FullPurpose
            dangerouslySetInnerHTML={{
              __html: textWithLinks,
            }}
          />
        ) : (
          <ShortPurpose
            ref={ref}
            dangerouslySetInnerHTML={{
              __html: textWithLinks,
            }}
          />
        )}

        {isTruncated && !showFullPurpose && (
          <SeeMoreContainer>
            <SeeMoreButton type="button" onClick={clickHandler}>
              ... See more
            </SeeMoreButton>
          </SeeMoreContainer>
        )}
      </Value>
    </Field>
  );
};

export default PurposeField;
