import { useState } from "react";
import gql from "graphql-tag";
import { get } from "lodash";
import { useQuery } from "react-apollo";
import { Link as RouteLink } from "react-router-dom";
import styled from "styled-components";

import { Heading } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import Logo from "../../assets/imgs/centercardlogo.svg?react";
import emoji from "../../assets/imgs/emoji2.png";
import { userHasFeatures } from "../../common/userHasFeatures";
import FeatureFlags from "../../utils/featureFlags";
import * as Routes from "../../utils/routes";
import CenteredPageTemplate from "../CenteredPageTemplate";

const Wrapper = styled.div`
  max-width: 28.5rem;
  width: 100%;
  text-align: center;
  padding: 3%;
`;

const LogoStyled = styled(Logo)`
  width: 100%;
  height: 2.5rem;
  margin-top: 1.5rem;
`;

const Emoji = styled.img`
  width: 8.75rem;
  margin: 1.25rem 0;
`;

const Text = styled(Heading)`
  margin-bottom: 1rem !important;
`;

const AnchorStyled = styled.a`
  color: ${Colors.link_blue};
  text-decoration: underline;

  :hover {
    color: ${Colors.link_blue};
    opacity: 0.8;
    text-decoration: underline;
  }

  :focus {
    text-decoration: underline;
    outline: 2px solid ${Colors.link_blue};
    outline-offset: 2px;
  }
`;

const LinkStyled = styled(RouteLink)`
  color: ${Colors.link_blue};
  text-decoration: underline;

  :hover {
    color: ${Colors.link_blue};
    opacity: 0.8;
    text-decoration: underline;
  }

  :focus {
    text-decoration: underline;
    outline: 2px solid ${Colors.link_blue};
    outline-offset: 2px;
  }

  display: block;
`;

const GET_ME_TOGGLES = gql`
  {
    me {
      toggles
    }
  }
`;

const NotFoundPage = (props) => {
  const { links: propLinks, isAuthenticated } = props;
  const [links, setLinks] = useState(propLinks);
  useQuery(GET_ME_TOGGLES, {
    onCompleted: (res) => {
      if (isAuthenticated) {
        const toggles = get(res, "me.toggles", []);
        const virtualMultiCardEnabled = userHasFeatures(toggles, [FeatureFlags.VIRTUAL_MULTI_CARD]);
        if (!virtualMultiCardEnabled) {
          setLinks((prevState) => [
            ...prevState,
            { url: Routes.MYCARD_OVERVIEW, label: "CenterCard Overview" },
          ]);
        }
      }
    },
  });
  const renderLinks = () =>
    links.map((link) => {
      if (link.href) {
        return (
          <AnchorStyled key={link.href} href={link.href}>
            {link.label}
          </AnchorStyled>
        );
      }
      return (
        <LinkStyled key={link.url} to={link.url}>
          {link.label}
        </LinkStyled>
      );
    });
  return (
    <CenteredPageTemplate>
      <Wrapper>
        <Heading as="h1">Oops!</Heading>
        <Emoji alt="Page not found" src={emoji} />
        <Text as="h2">Page not found</Text>
        <p>We can’t seem to find the page you are looking for. Try one of these helpful links.</p>
        {renderLinks()}
        <LogoStyled role="img" aria-label="Center" />
      </Wrapper>
    </CenteredPageTemplate>
  );
};

export default NotFoundPage;
