import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

import Link from "../Link";

const DrillDownLink = styled(Link)`
  color: ${Colors.midnight};
  text-decoration: underline;

  button {
    padding: 0;
  }

  :hover {
    text-decoration: underline;
    opacity: 1 !important;
  }

  :focus {
    text-decoration: underline;
    outline: 2px solid ${Colors.link_blue};
    outline-offset: 2px;
  }

  & > *:hover {
    text-decoration: underline;
    opacity: 1 !important;
  }
`;

export default DrillDownLink;
