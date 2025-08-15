import styled from "styled-components";

import MissingCard from "../../assets/imgs/missing-card.svg?react";
import type { CardItem } from "./types";

const Wrapper = styled.div`
  display: flex;
  justify-content: space-between;
`;

type Item = {
  fullName: string;
  cardItems?: CardItem[];
};

export const doesUserHaveActiveCard = (user?: { cardItems?: CardItem[] }) =>
  !!user?.cardItems?.some(({ statusCode }) => statusCode === "Open");
export const CustomMenuRenderer = ({ item }: { item?: Item }) => {
  const hasCard = doesUserHaveActiveCard(item);
  return (
    <Wrapper>
      {item?.fullName}
      {!hasCard && <MissingCard />}
    </Wrapper>
  );
};
