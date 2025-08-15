import SimpleBar from "simplebar-react";
import styled from "styled-components";

// setting height to get rid of browser scroll bar
export const SimpleBarStyled = styled(SimpleBar)`
  height: 100%;
  overflow: auto;
`;
