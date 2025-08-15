import { useCallback } from "react";
import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

import Plus from "../../assets/imgs/plus-for-merchant-field.svg?react";

const AddNewMerchantButtonStyled = styled.div`
  padding: 1rem;
  cursor: pointer;
  color: ${Colors.link};
  border: 1px solid ${Colors.lunar_gray};

  :hover {
    background-color: ${Colors.sky};
  }
`;

const StyledPlus = styled(Plus)`
  margin-bottom: 0.3rem;
  margin-right: 0.5rem;
`;

export type Options = {
  name: string;
}[];
export const AddNewButton = ({
  searchValue,
  options,
  onClick,
}: {
  onClick: (newMerchant: string) => Promise<void>;
  options: Options;
  searchValue: string;
}) => {
  const showAddButton = !options.some(
    (option) => option.name.toLowerCase().trim() === searchValue.toLowerCase().trim(),
  );

  const handleClick = useCallback(async () => {
    await onClick(searchValue);
  }, [onClick, searchValue]);

  if (!showAddButton) return null;
  return (
    // eslint-disable-next-line @typescript-eslint/no-misused-promises
    <AddNewMerchantButtonStyled onMouseDown={handleClick}>
      <StyledPlus />
      Use custom merchant
    </AddNewMerchantButtonStyled>
  );
};
