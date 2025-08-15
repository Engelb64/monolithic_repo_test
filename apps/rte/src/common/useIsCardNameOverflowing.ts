import { useLayoutEffect, useRef, useState } from "react";

const useIsCardNameOverflowing = () => {
  const cardNameRef = useRef<HTMLDivElement>(null);
  const [isOverflowing, setIsOverflowing] = useState<boolean>(false);

  useLayoutEffect(() => {
    if (!cardNameRef.current) {
      return;
    }

    const { scrollWidth, clientWidth } = cardNameRef.current;

    setIsOverflowing(scrollWidth > clientWidth);
  }, []);

  return { cardNameRef, isOverflowing };
};

export default useIsCardNameOverflowing;
