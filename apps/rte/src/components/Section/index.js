import styled from "styled-components";
import media from "styled-media-query";

const Section = styled.div`
  margin-bottom: 1.5rem;
  ${media.lessThan("medium")`
    margin-bottom: 1rem;
  `};
`;

export default Section;
