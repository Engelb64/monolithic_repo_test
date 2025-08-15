import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

const PersonalExpenseTag = styled.div`
  font-size: 0.5rem;
  font-weight: 500;
  display: inline-block;
  padding: 0.125rem 0.25rem;
  border-radius: 2px;
  background-color: ${Colors.center_yellow};
  color: ${Colors.midnight};
  letter-spacing: 0;
  text-transform: uppercase;
`;

export default PersonalExpenseTag;
