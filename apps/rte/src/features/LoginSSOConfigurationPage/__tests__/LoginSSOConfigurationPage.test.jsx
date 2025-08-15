import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, waitFor, within } from "@testing-library/react";
import { BrowserRouter as Router } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import LoginSSOConfigurationPage from "..";
import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import localResolvers from "../../../services/graphql/resolvers";
import identityProviders from "../ssoConfig.json";

const authUserMock = {
  ID: "5ce46eed6b24680e065a0be2",
  organization: {
    ID: "123",
    currencyCode: "USD",
    cardPrograms: [
      {
        ID: "XX123|YY2Y2",
        name: "Comdata Credit",
        active: true,
        issueCards: true,
        __typename: "CardProgram",
      },
    ],
    shippingAddress: {
      address1: "855 106th Ave NE",
      city: "BELLEVUE",
      country: "USA",
      postalCode: "98004",
      state: "WA",
    },
  },
  roles: [RoleCode.FM],
  toggles: [],
};

jest.mock("../../../services/rest/api", () => ({
  getLoginSettings: () =>
    Promise.resolve({
      loginOption: "emailandpassword",
      publicCertificate: "",
      identityProvider: "",
      issuer: "",
      identityProviderSSOUrl: "",
      ID: "adfs",
      allowedDomains: [{ domain: "getcenter.com", isVerified: true }],
    }),
  updateLoginSettings: () =>
    Promise.resolve({
      loginOption: "sso",
      publicCertificate: "Public Certificate Value 2",
      identityProvider: "Active Directory Federation Services (ADFS)",
      issuer: "Issuer",
      identityProviderSSOUrl: "Provider URL",
      ID: "adfs",
    }),
  getSpPublicCert: () =>
    Promise.resolve({
      publicCertificate: `-----BEGIN CERTIFICATE-----
  cert body here
  -----END CERTIFICATE-----`,
    }),
  setGraphqlClient: () => {},
}));

const TestComponent = ({ mocks, authUser = authUserMock, ...rest }) => (
  <Router>
    <MockedProvider
      mocks={mocks}
      resolvers={localResolvers.resolvers}
      addTypename
      cache={mockCache}
    >
      <AuthUserContext.Provider value={authUser}>
        <LoginSSOConfigurationPage {...rest} />
      </AuthUserContext.Provider>
    </MockedProvider>
    <Notifier />
  </Router>
);

describe("LoginSSOConfigurationPage component", () => {
  beforeEach(async () => {
    await mockCache.reset();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("should render without crashing", async () => {
    const { getByText } = render(<TestComponent />);
    await waitFor(() => {
      expect(getByText("Login/SSO")).toBeInTheDocument();
      expect(getByText("Login Options")).toBeInTheDocument();
      expect(getByText("Method")).toBeInTheDocument();
      expect(getByText(/Magic Link|Email \/ Password/)).toBeInTheDocument();
      expect(getByText("Edit")).toBeInTheDocument();
    });
  });

  it("should render login method radio buttons", async () => {
    const { getByText } = render(<TestComponent />);
    await waitFor(() => {
      expect(getByText("Login/SSO")).toBeInTheDocument();
    });

    const editBtn = getByText("Edit");
    expect(editBtn).toBeInTheDocument();
    fireEvent.click(editBtn);
    expect(getByText(/Magic Link|Email \/ Password/)).toBeInTheDocument();
    expect(getByText("Single-Sign-On (SSO)")).toBeInTheDocument();
  });

  it("should render Single-Sign-On (SSO) form", async () => {
    const {
      getByText,
      getByPlaceholderText,
      getByDisplayValue,
      queryByText,
      findByText,
      getByRole,
    } = render(<TestComponent />);
    await waitFor(() => {
      expect(getByText("Login/SSO")).toBeInTheDocument();
    });

    const editBtn = getByText("Edit");
    expect(editBtn).toBeInTheDocument();
    fireEvent.click(editBtn);
    expect(getByText(/Magic Link|Email \/ Password/)).toBeInTheDocument();
    const ssoRadioBtn = getByDisplayValue("sso");
    expect(ssoRadioBtn).toBeInTheDocument();
    fireEvent.click(ssoRadioBtn);

    const identityProviderSelect = getByText("Select Identity Provider");
    expect(identityProviderSelect).toBeInTheDocument();
    fireEvent.click(identityProviderSelect);
    identityProviders.forEach((provider) => {
      expect(getByText(provider.name)).toBeInTheDocument();
    });
    fireEvent.click(getByText(identityProviders[0].name));

    const issuerInput = getByPlaceholderText("Enter Issuer");
    expect(issuerInput).toBeInTheDocument();
    fireEvent.change(issuerInput, {
      target: { value: "Issuer" },
    });

    const providerUrlInput = getByPlaceholderText("Enter Identity Provider SSO URL");
    expect(providerUrlInput).toBeInTheDocument();
    fireEvent.change(providerUrlInput, {
      target: { value: "Provider URL" },
    });

    const allowedDomainsInput = getByPlaceholderText("your.org.domain,your.org.domain2");
    expect(allowedDomainsInput).toBeInTheDocument();
    fireEvent.change(allowedDomainsInput, {
      target: { value: "getcenter.com" },
    });

    const publicCertificateInput = getByPlaceholderText("Enter Public Certificate");
    expect(publicCertificateInput).toBeInTheDocument();
    fireEvent.change(publicCertificateInput, {
      target: { value: "Public Certificate Value 1" },
    });

    const deleteCertificateBtn = getByText("Delete Certificate");
    expect(deleteCertificateBtn).toBeInTheDocument();
    fireEvent.click(deleteCertificateBtn);

    expect(queryByText("Public Certificate Value 1")).not.toBeInTheDocument();

    fireEvent.change(publicCertificateInput, {
      target: { value: "Public Certificate Value 2" },
    });
    expect(getByText("Cancel")).toBeInTheDocument();

    const updateBtn = getByText("Update");
    expect(updateBtn).toBeInTheDocument();
    fireEvent.click(updateBtn);

    const modal = within(getByRole("dialog"));
    expect(
      modal.getByText("Are you sure you want to update the login options?"),
    ).toBeInTheDocument();
    const updateModalBtn = modal.getByText("Update now");
    expect(updateModalBtn).toBeInTheDocument();
    fireEvent.click(updateModalBtn);

    expect(await findByText("Login options have been saved.")).toBeInTheDocument();
  });

  it("should render cancel modal (discard changes)", async () => {
    const { getByText, getByRole, getByDisplayValue, queryByText } = render(<TestComponent />);
    await waitFor(() => {
      expect(getByText("Login/SSO")).toBeInTheDocument();
    });

    const editBtn = getByText("Edit");
    expect(editBtn).toBeInTheDocument();
    fireEvent.click(editBtn);
    expect(getByText(/Magic Link|Email \/ Password/)).toBeInTheDocument();
    const ssoRadioBtn = getByDisplayValue("sso");
    expect(ssoRadioBtn).toBeInTheDocument();
    fireEvent.click(ssoRadioBtn);
    const cancelBtn = getByText("Cancel");
    expect(cancelBtn).toBeInTheDocument();
    fireEvent.click(cancelBtn);

    const modal = within(getByRole("dialog"));
    expect(modal.getByText("Are you sure you want to cancel?")).toBeInTheDocument();
    expect(
      modal.getByText("Changes made to the login options will be discarded."),
    ).toBeInTheDocument();
    const continueBtn = modal.getByText("Continue editing");
    expect(continueBtn).toBeInTheDocument();
    const discardBtn = modal.getByText("Discard changes");
    expect(discardBtn).toBeInTheDocument();
    fireEvent.click(discardBtn);
    expect(queryByText("Cancel")).not.toBeInTheDocument();
    expect(getByText("Edit")).toBeInTheDocument();
  });

  it("should render cancel modal (continue editing)", async () => {
    const { getByText, getByRole, getByDisplayValue, queryByText } = render(<TestComponent />);
    await waitFor(() => {
      expect(getByText("Login/SSO")).toBeInTheDocument();
    });

    const editBtn = getByText("Edit");
    expect(editBtn).toBeInTheDocument();
    fireEvent.click(editBtn);
    expect(getByText(/Magic Link|Email \/ Password/)).toBeInTheDocument();
    const ssoRadioBtn = getByDisplayValue("sso");
    expect(ssoRadioBtn).toBeInTheDocument();
    fireEvent.click(ssoRadioBtn);
    const cancelBtn = getByText("Cancel");
    expect(cancelBtn).toBeInTheDocument();
    fireEvent.click(cancelBtn);

    const modal = within(getByRole("dialog"));
    expect(modal.getByText("Are you sure you want to cancel?")).toBeInTheDocument();
    expect(
      modal.getByText("Changes made to the login options will be discarded."),
    ).toBeInTheDocument();
    const discardBtn = modal.getByText("Discard changes");
    expect(discardBtn).toBeInTheDocument();
    const continueBtn = modal.getByText("Continue editing");
    expect(continueBtn).toBeInTheDocument();
    fireEvent.click(continueBtn);
    expect(queryByText("Edit")).not.toBeInTheDocument();
    expect(getByText("Cancel")).toBeInTheDocument();
  });

  it("should render Single-Sign-On Setup Instructions", async () => {
    const { getByText, getByRole, getByDisplayValue, getAllByTestId } = render(<TestComponent />);
    await waitFor(() => {
      expect(getByText("Login/SSO")).toBeInTheDocument();
    });

    const editBtn = getByText("Edit");
    expect(editBtn).toBeInTheDocument();
    fireEvent.click(editBtn);
    expect(getByText(/Magic Link|Email \/ Password/)).toBeInTheDocument();
    const ssoRadioBtn = getByDisplayValue("sso");
    expect(ssoRadioBtn).toBeInTheDocument();
    fireEvent.click(ssoRadioBtn);

    const instructionsBtn = getByText("Single-Sign-On Setup Instructions");
    expect(instructionsBtn).toBeInTheDocument();
    fireEvent.click(instructionsBtn);

    const modal = within(getByRole("dialog"));
    expect(modal.getByText("Single-Sign-On (SSO) Instructions")).toBeInTheDocument();
    expect(
      modal.getByText(/1. Create a new SAML 2.0 app integration in your SSO tool./),
    ).toBeInTheDocument();
    expect(modal.getByText(/2. Add the following to your SSO tool:/)).toBeInTheDocument();
    expect(modal.getByText(/3. Add the SP Certificate to your SSO tool:/)).toBeInTheDocument();
    expect(
      modal.getByText(/4. Create an attribute NameID which will contain the users email address/),
    ).toBeInTheDocument();
    expect(modal.getByText(/5. Assign users or groups to the application/)).toBeInTheDocument();
    expect(
      modal.getByText(
        /6. Enter and save the Issuer, Identity Provider SSO URL and Identity Provider Public Certificate on this page/,
      ),
    ).toBeInTheDocument();

    const downloadMetaData = getByText("Download Metadata");
    expect(downloadMetaData).toBeInTheDocument();
    fireEvent.click(downloadMetaData);

    const downloadSpCertificate = getByText("Download SP Certificate");
    expect(downloadSpCertificate).toBeInTheDocument();
    fireEvent.click(downloadSpCertificate);

    const copyBtns = getAllByTestId("copy");
    expect(copyBtns.length).toBe(3);

    const closeBtn = modal.getByText("Close");
    expect(closeBtn).toBeInTheDocument();
    fireEvent.click(closeBtn);
  });
  it("should contain Import Metadata btn, which should open the import popup with uploading logic", async () => {
    const { findByText, getByText, getByDisplayValue, findByTestId } = render(<TestComponent />);
    await waitFor(() => {
      expect(getByText("Login/SSO")).toBeInTheDocument();
    });

    const editBtn = getByText("Edit");
    expect(editBtn).toBeInTheDocument();
    fireEvent.click(editBtn);
    const ssoRadioBtn = getByDisplayValue("sso");
    expect(ssoRadioBtn).toBeInTheDocument();
    fireEvent.click(ssoRadioBtn);

    const importBtn = getByText("Import Metadata");
    expect(importBtn).toBeInTheDocument();
    fireEvent.click(importBtn);
    expect(importBtn).toBeInTheDocument();
    fireEvent.click(importBtn);
    const firstStepTitle = await findByText("Drop XML file to upload");
    expect(firstStepTitle).toBeInTheDocument();
    const fileBtn = await findByTestId("xml-load-choose-btn");
    expect(fileBtn).toBeInTheDocument();
    const filename = "metadata.xml";
    const file = new File([JSON.stringify("metadata")], filename, {
      type: "text/xml",
    });
    const dropzone = await findByTestId("xml-import-dropzone");
    await waitFor(() =>
      fireEvent.drop(dropzone, {
        target: { files: [file] },
      }),
    );
    expect(dropzone.files[0].name).toBe(filename);
    expect(dropzone.files.length).toEqual(1);
  });

  it("should contain Import Certificate btn, which should open the import popup with uploading logic", async () => {
    const { findByText, getByText, getByDisplayValue, findByTestId } = render(<TestComponent />);
    await waitFor(() => {
      expect(getByText("Login/SSO")).toBeInTheDocument();
    });

    const editBtn = getByText("Edit");
    expect(editBtn).toBeInTheDocument();
    fireEvent.click(editBtn);
    const ssoRadioBtn = getByDisplayValue("sso");
    expect(ssoRadioBtn).toBeInTheDocument();
    fireEvent.click(ssoRadioBtn);

    const importBtn = getByText("Import Certificate");
    expect(importBtn).toBeInTheDocument();
    fireEvent.click(importBtn);
    expect(importBtn).toBeInTheDocument();
    fireEvent.click(importBtn);
    const firstStepTitle = await findByText("Drag and drop a file here");
    expect(firstStepTitle).toBeInTheDocument();
    const fileBtn = await findByTestId("cert-load-choose-btn");
    expect(fileBtn).toBeInTheDocument();
    const filename = "public.cert";
    const file = new File(["-----BEGIN -----END"], filename, {
      type: "application/x-x509-ca-cert",
    });
    const dropzone = await findByTestId("cert-import-dropzone");
    await waitFor(() =>
      fireEvent.drop(dropzone, {
        target: { files: [file] },
      }),
    );
    expect(dropzone.files[0].name).toBe(filename);
    expect(dropzone.files.length).toEqual(1);
  });
});
