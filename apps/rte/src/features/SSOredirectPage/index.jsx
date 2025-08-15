import { useEffect } from "react";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import { API_URL, retrieveToken } from "../../services/rest/api";

const SSOredirectPage = () => {
  const token = retrieveToken();
  const relayState = window.location.pathname.split("/")[3];
  const SAMLRequest = window.location.pathname.split("/")[5];

  const link = `${API_URL}/oauth/v3.0/saml/sso?SAMLRequest=${SAMLRequest}&RelayState=${relayState}&token=${token?.access_token}`;

  const script = `setTimeout(function() { let linkUrl = "${link}"; location.href = linkUrl; }, 0 );`;

  useEffect(() => {
    const scriptTag = document.createElement("script");
    const scriptText = document.createTextNode(script);
    scriptTag.appendChild(scriptText);
    scriptTag.type = "text/javascript";
    document.body.appendChild(scriptTag);
    return () => {
      scriptTag.remove();
    };
  });

  return <></>;
};

export default withAuthUser(SSOredirectPage);
