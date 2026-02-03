import type { SSOConfigurationDto } from "../../api-schema/frontegg";
import type { ILoginSettings } from "../../domain/saml";

const BEGIN_CERTIFICATE = "-----BEGIN CERTIFICATE-----";
const END_CERTIFICATE = "-----END CERTIFICATE-----";

export const mapSSOConfigurationForFrontegg = (ssoConfig: any): SSOConfigurationDto => {
  return {
    type: ssoConfig?.type || "saml",
    ssoEndpoint: ssoConfig.identityProviderSSOUrl,
    publicCertificate: String(formatCertificate(btoa(ssoConfig.publicCertificate), "add")),
    enabled: ssoConfig.loginOption === "sso",
    domains:
      ssoConfig?.domains ||
      ssoConfig.allowedDomains.map(({ domain }) => ({ domain, validated: true })),
    configMetadata: {
      ...ssoConfig.configMetadata,
      selectedGuide: `saml/${ssoConfig.identityProvider}`,
    },
    ...(ssoConfig.id && { id: ssoConfig.id }),
    ...(ssoConfig.acsUrl && { acsUrl: ssoConfig.acsUrl }),
    ...(ssoConfig.spEntityId && { spEntityId: ssoConfig.spEntityId }),
  };
};

export const mapSSOConfigurationForMongo = (
  ssoConfig: SSOConfigurationDto,
  orgID: string,
): ILoginSettings => ({
  ID: orgID,
  allowedDomains: ssoConfig.domains.map(({ domain }) => ({ domain, isVerified: true })),
  identityProvider: ssoConfig?.configMetadata?.selectedGuide?.split("/")[1] ?? "",
  identityProviderSSOUrl: ssoConfig.ssoEndpoint ?? "",
  issuer: "",
  loginOption: ssoConfig.enabled ? "sso" : "emailandpassword",
  publicCertificate: String(formatCertificate(ssoConfig?.publicCertificate, "remove")),
});

const formatCertificate = (certificate: string | undefined, addOrRemove: "add" | "remove") => {
  if (!certificate) return "";
  if (addOrRemove === "remove") {
    return removeCertificateHeaderAndFooter(certificate);
  }
  if (certificate.startsWith(BEGIN_CERTIFICATE)) {
    return certificate;
  }
  return `${BEGIN_CERTIFICATE}\n${certificate}\n${END_CERTIFICATE}`;
};

function removeCertificateHeaderAndFooter(certificate: string | undefined): string {
  if (certificate) {
    const lines = certificate.split("\n");
    const filteredLines = lines.filter(
      (line) => !line.startsWith(BEGIN_CERTIFICATE) && !line.startsWith(END_CERTIFICATE),
    );
    return filteredLines.join("\n");
  }
  return "";
}
