import styled from "styled-components";
import media from "styled-media-query";

import { KPI } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const KPIStyled = styled(KPI)`
  ${media.greaterThan("medium")`
  border-left: ${({ bordered }) => (bordered ? `solid ${Colors.cool_gray} 1px` : "none")};
  `};

  text-align: center;
  min-width: 9.375rem;
  padding: 0 1rem;
  margin: 1rem 0;
`;

const Summary = ({ indicators }) =>
  indicators.map((item, index) => (
    <KPIStyled key={item.label} bordered={index !== 0}>
      <KPI.Label
        label={item.label}
        styling={{
          fontSize: "0.75rem",
          fontWeight: 400,
          color: item.color || Colors.midnight,
        }}
      />
      <KPI.Value
        value={item.value}
        styling={{
          fontSize: "1.75rem",
          fontWeight: 400,
          color: item.color || Colors.midnight,
        }}
      />
    </KPIStyled>
  ));

export default Summary;
