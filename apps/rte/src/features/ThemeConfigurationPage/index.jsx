import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import isEqual from "lodash/isEqual";
import moment from "moment";
import PropTypes from "prop-types";
import { useHistory } from "react-router-dom";

import { Button, Form, Heading, Input, Notifier } from "@core/ui-legacy";

import { AppBrandingContext } from "../../AppBranding";
import { CENTER_BRANDING_DEFAULTS } from "../../centerBrandingDefaults";
import AuthUserContext from "../../common/contexts/AuthUserContext";
import useDraggableList from "../../common/useDraggableList";
import { userHasFeatures } from "../../common/userHasFeatures";
import DataSelector from "../../components/DataSelector";
import api from "../../services/rest/api";
import {
  BRANDING_ASSET_TYPE,
  organizationBrandingGenerateUploadURL,
  organizationBrandingUpsert,
} from "../../services/rest/developerAPI";
import { getSubdomainFromUrl, isThemeConfigBlockListSubDomain } from "../../utils";
import featureFlags from "../../utils/featureFlags";
import { EXPENSE_HUB } from "../../utils/routes";
import { ColorPickerField } from "./components/ColorPickerField";
import { CreateNavLinkModal } from "./components/CreateNavLinkModal";
import { DraggerField } from "./components/DraggerField";
import { Preview } from "./components/Preview";
import { ConfirmChangesModal } from "./components/UnsavedChangesModal";
import {
  ACTIVE_COLOR_DETAILS,
  BACKGROUND_COLOR_DETAILS,
  FONT_OPTIONS,
  FONT_VALUE_TO_URL,
  FORM_FIELDS,
  LINK_COLOR_DETAILS,
  LOGO_LINK_RULES,
  MAIN_TEXT_COLOR,
  MB,
  PRIMARY_COLOR_DETAILS,
  SECONDARY_COLOR_DETAILS,
  SITE_TITLE_RULES,
  TEXT_ELEMENT_COLOR_DETAILS,
} from "./constants";
import {
  CardContent,
  CheckboxWrapper,
  DetailsCard,
  ExternalLink,
  FormWithPreviewWrapper,
  InternalLinkSpan,
  LastEditedBy,
  ListItem,
  NavLinkPath,
  Section,
  StyledBtn,
  StyledForm,
  StyledHeading,
  StyledListDraggable,
  Text,
  ThreeFieldsWrapper,
  TopSection,
} from "./styledComponents";

const getBase64 = (img, callback) => {
  const reader = new FileReader();
  reader.addEventListener("load", () => callback(reader.result));
  reader.readAsDataURL(img);
};

const fieldCreator = (value) => Form.createFormField({ value });
/**
 * Theme Configuration Page
 * @param {object} props - form props and router props
 * @param {WrappedFormUtils} props.form - form props
 * @param {object} props.history - react-router-dom history
 * @returns {React.ReactNode}
 */
const ThemeConfigurationPage = ({ form }) => {
  const history = useHistory();
  const authUser = useContext(AuthUserContext);
  const hasToggle = userHasFeatures(authUser.toggles, [featureFlags.THEME_CONFIG]);

  if (!hasToggle || isThemeConfigBlockListSubDomain()) {
    history.push(EXPENSE_HUB);
  }

  const {
    navLinks,
    logoLinkAddress,
    updateBranding,
    appBrandingLogo,
    appBrandingFavicon,
    lastChangedDate,
    lastUpdatedBy,
    mainFont,
  } = useContext(AppBrandingContext);
  const [lastUpdatedByName, setLastUpdatedByName] = useState("");
  const subdomain = getSubdomainFromUrl();
  const initialValuesRef = useRef({
    ...form.getFieldsValue(FORM_FIELDS),
    logoLink: logoLinkAddress,
    navLinks,
    mainFont: mainFont.name,
  });
  const id = authUser.organization.ID;

  const initialLogoRef = useRef(appBrandingLogo);
  const initialFaviconRef = useRef(appBrandingFavicon);
  const [themeNavLinks, setThemeNavLinks] = useState(navLinks);
  const [logo, setLogo] = useState();
  const [logoPresignedURL, setLogoPresignedURL] = useState();
  const [faviconPresignedURL, setFaviconPresignedURL] = useState();
  const [logoURL, setLogoURL] = useState(initialLogoRef.current);
  const [favicon, setFavicon] = useState();
  const [faviconURL, setFaviconURL] = useState(initialFaviconRef.current);
  const [showThemeChangesModal, setShowThemeChangesModal] = useState(false);
  const [isFaviconLoading, setIsFaviconLoading] = useState(false);
  const [isLogoLoading, setIsLogoLoading] = useState(false);
  const [isCreateNavLinkModalOpen, setIsCreateNavLinkModalOpen] = useState(false);
  const { list, handleReorder, setList } = useDraggableList(themeNavLinks, setThemeNavLinks);

  const handleImageChange = useCallback(
    /**
     * @typedef ImageChangeParameter
     * @type {object}
     * @property {File} [file] - file to upload
     * Handle Image Change
     * @param {('favicon' | 'logo')} type - which image changed
     * @returns {function(ImageChangeParameter|undefined):Promise
     */
    (type) =>
      async ({ file } = {}) => {
        const { setImage, setImageURL, setPresigned, assetType } = {
          favicon: {
            setImage: setFavicon,
            setImageURL: setFaviconURL,
            setPresigned: setFaviconPresignedURL,
            assetType: BRANDING_ASSET_TYPE.FAVICON,
          },
          logo: {
            setImage: setLogo,
            setImageURL: setLogoURL,
            setPresigned: setLogoPresignedURL,
            assetType: BRANDING_ASSET_TYPE.LOGO,
          },
        }[type];

        if (!file) {
          setImage(undefined);
          setImageURL(undefined);
          return;
        }
        const isFavicon = type === "favicon";
        try {
          if (isFavicon) {
            setIsFaviconLoading(true);
          } else {
            setIsLogoLoading(true);
          }

          const presigned = await organizationBrandingGenerateUploadURL(id, assetType);

          if (presigned?.presignedUrl && presigned?.assetUrl) {
            setPresigned(presigned);
          }
          setImage(file);
          getBase64(file.originFileObj, (url) => {
            setImageURL(url);
          });
        } catch (e) {
          window.console.error(e);
        } finally {
          if (isFavicon) {
            setIsFaviconLoading(false);
          } else {
            setIsLogoLoading(false);
          }
        }
      },
    [id],
  );

  const isThemeColorsForNavBarChecked = form.getFieldValue("themeColorsForNavBar");
  // Create instance variable for form to use in useEffect
  const formRef = useRef(form);
  formRef.current = form;
  useEffect(() => {
    if (isThemeColorsForNavBarChecked) {
      formRef.current.setFieldsValue({
        backgroundColor: formRef.current.getFieldValue("primaryColor"),
        activeColor: CENTER_BRANDING_DEFAULTS.activeColor,
        textElementColor: CENTER_BRANDING_DEFAULTS.textElementColor,
      });
    }
  }, [isThemeColorsForNavBarChecked]);

  useEffect(() => {
    formRef.current.setFieldsValue({
      logoLink: logoLinkAddress,
      mainFont,
    });
    initialValuesRef.current.logoLink = logoLinkAddress;
    initialValuesRef.current.mainFont = mainFont;
  }, [logoLinkAddress, mainFont]);

  const getUser = useCallback(async () => {
    if (!lastUpdatedBy) return;
    try {
      const { firstName, lastName } = await api.getUserById(lastUpdatedBy);
      if (firstName) {
        setLastUpdatedByName(`${firstName} ${lastName}`);
      }
    } catch (e) {
      console.error(e);
    }
  }, [lastUpdatedBy]);

  useEffect(() => {
    getUser();
  }, [getUser]);

  // If the primaryColor changes, and the checkbox to sync nav with theme is checked,
  // update the nav background to match primary color
  const primaryColor = form.getFieldValue("primaryColor");
  useEffect(() => {
    if (!formRef.current.getFieldValue("themeColorsForNavBar")) return;
    if (primaryColor !== formRef.current.getFieldValue("backgroundColor")) {
      formRef.current.setFieldsValue({
        backgroundColor: primaryColor,
      });
    }
  }, [primaryColor]);

  const handleDragEnd = useCallback(
    ({ source, destination }) => {
      handleReorder(source, destination);
    },
    [handleReorder],
  );

  const handleAddLink = useCallback(
    /**
     * @param {object} params
     * @param {string} params.title - title for new nav link
     * @param {string} params.address - url address for new nav link
     * @param {('BLANK' | 'SELF')} params.target - target for link
     */
    (params) => {
      setList((currentNavLinks) => [
        ...currentNavLinks,
        {
          name: params.title,
          path: params.address,
          target: params.target,
          type: "EXTERNAL",
        },
      ]);
    },
    [setList],
  );

  const handleRestoreDefaultTheme = useCallback(() => {
    handleImageChange("logo")();
    handleImageChange("favicon")();
    setList(CENTER_BRANDING_DEFAULTS.navLinks);
    formRef.current.setFieldsValue({
      primaryColor: CENTER_BRANDING_DEFAULTS.primaryColor,
      secondaryColor: CENTER_BRANDING_DEFAULTS.secondaryColor,
      textColor: CENTER_BRANDING_DEFAULTS.textColor,
      linkColor: CENTER_BRANDING_DEFAULTS.linkColor,
      backgroundColor: CENTER_BRANDING_DEFAULTS.backgroundColor,
      activeColor: CENTER_BRANDING_DEFAULTS.activeColor,
      textElementColor: CENTER_BRANDING_DEFAULTS.textElementColor,
      siteTitle: CENTER_BRANDING_DEFAULTS.siteTitle,
      logoLink: CENTER_BRANDING_DEFAULTS.logoLink,
      mainFont: CENTER_BRANDING_DEFAULTS.mainFont,
    });
  }, [handleImageChange, setList]);

  const handleOpenAddLinkModal = useCallback(() => {
    setIsCreateNavLinkModalOpen(true);
  }, []);

  const handleCloseAddLinkModal = useCallback(() => {
    setIsCreateNavLinkModalOpen(false);
  }, []);

  const resetImages = useCallback(({ favicon: _favicon, logo: _logo }) => {
    setFavicon();
    setLogo();
    setFaviconURL(_favicon);
    setLogoURL(_logo);
  }, []);

  const handleSave = useCallback(async () => {
    setShowThemeChangesModal(false);
    const formValues = formRef.current.getFieldsValue([...FORM_FIELDS, "logoLink"]);
    const value = {
      logo,
      favicon,
      currentLogo: logoURL,
      currentFavicon: faviconURL,
      ...formValues,
      links: list,
      id,
      font: {
        name: formValues.mainFont,
        url: FONT_VALUE_TO_URL[formValues.mainFont],
      },
      subdomain,
      presignedURLs: {
        logoPresignedURL,
        faviconPresignedURL,
      },
    };
    try {
      const res = await organizationBrandingUpsert(value);
      Notifier.notification({
        type: "success",
        message: "Theme Update Successful",
        description: "Theme has been successfully updated.",
      });
      initialValuesRef.current = {
        ...formValues,
        navLinks: list,
      };
      resetImages({ favicon: res?.favicon, logo: res?.logo });
      initialFaviconRef.current = res?.favicon;
      initialLogoRef.current = res?.logo;
      updateBranding(res);
    } catch (e) {
      window.console.error(e);
      Notifier.notification({
        type: "error",
        message: "Theme Update Failed",
        description: "Theme failed to update.",
      });
    }
  }, [
    logo,
    favicon,
    logoURL,
    faviconURL,
    list,
    id,
    subdomain,
    logoPresignedURL,
    faviconPresignedURL,
    updateBranding,
    resetImages,
  ]);

  const handleDiscard = useCallback(() => {
    const { current: initial } = initialValuesRef;
    resetImages({
      favicon: initialFaviconRef.current,
      logo: initialLogoRef.current,
    });
    setList(initial.navLinks);
    formRef.current.setFieldsValue({
      primaryColor: initial.primaryColor,
      secondaryColor: initial.secondaryColor,
      textColor: initial.textColor,
      linkColor: initial.linkColor,
      backgroundColor: initial.backgroundColor,
      activeColor: initial.activeColor,
      textElementColor: initial.textElementColor,
      siteTitle: initial.siteTitle,
      logoLink: initial.logoLink,
      mainFont: initial.mainFont,
    });
  }, [setList, resetImages]);

  const handleDeleteLink = useCallback(
    (path) => () => {
      setList(list.filter((link) => link.path !== path));
    },
    [list, setList],
  );

  const hasChanged =
    Boolean(favicon) ||
    Boolean(logo) ||
    !isEqual(initialValuesRef.current, {
      ...formRef.current.getFieldsValue([...FORM_FIELDS, "logoLink"]),
      navLinks: list,
    });

  const navLinkPaths = useMemo(() => list.map((field) => field.path), [list]);

  return (
    <>
      <ConfirmChangesModal
        onSave={handleSave}
        hasChanged={hasChanged}
        show={showThemeChangesModal}
        setShow={setShowThemeChangesModal}
        history={history}
      />
      <CreateNavLinkModal
        isOpen={isCreateNavLinkModalOpen}
        onClose={handleCloseAddLinkModal}
        navLinks={navLinkPaths}
        addLink={handleAddLink}
      />
      <Section>
        <TopSection>
          <div>
            <Heading as="h1">Theme Editor</Heading>
            {lastChangedDate && lastUpdatedByName ? (
              <LastEditedBy>
                Last updated:&nbsp;
                {moment(lastChangedDate).format("MM/DD/YYYY [at] h:MM A")}
                &nbsp;by {lastUpdatedByName}
              </LastEditedBy>
            ) : null}
          </div>
        </TopSection>
        <FormWithPreviewWrapper>
          <StyledForm>
            <StyledBtn onClick={handleRestoreDefaultTheme} type="quaternary">
              Restore to default theme
            </StyledBtn>
            <DetailsCard>
              <Heading as="h3">Logo</Heading>
              <DraggerField
                onChange={handleImageChange("logo")}
                isLoading={isLogoLoading}
                maxSize={5 * MB}
                file={logo}
                imageUrl={logoURL}
                label="Custom Logo"
                accept="image/png, image/svg+xml"
              />
              <ThreeFieldsWrapper>
                <Form.Field
                  as={Input}
                  options={{ id: "logoLink", rules: LOGO_LINK_RULES }}
                  item={{ label: "Logo link address", form }}
                  element={{ placeholder: CENTER_BRANDING_DEFAULTS.logoLink }}
                />
              </ThreeFieldsWrapper>
            </DetailsCard>
            <DetailsCard>
              <Heading as="h3">Tab</Heading>
              <DraggerField
                isLoading={isFaviconLoading}
                onChange={handleImageChange("favicon")}
                file={favicon}
                maxSize={2 * MB}
                label="Favicon"
                imageUrl={faviconURL}
                accept="image/png, image/x-icon"
              />
              <ThreeFieldsWrapper>
                <Form.Field
                  as={Input}
                  options={{ id: "siteTitle", rules: SITE_TITLE_RULES }}
                  item={{ label: "Site Title", form }}
                />
              </ThreeFieldsWrapper>
            </DetailsCard>
            <DetailsCard>
              <Heading as="h3">Theme Colors</Heading>
              <CardContent>
                <StyledHeading as="h5">Primary Color</StyledHeading>
                <ColorPickerField form={form} id="primaryColor" details={PRIMARY_COLOR_DETAILS} />
                <StyledHeading as="h5">Secondary Color</StyledHeading>
                <ColorPickerField
                  form={form}
                  id="secondaryColor"
                  details={SECONDARY_COLOR_DETAILS}
                />
                <StyledHeading as="h5">Main Text Color</StyledHeading>
                <ColorPickerField form={form} id="textColor" details={MAIN_TEXT_COLOR} />
                <StyledHeading as="h5">Link Color</StyledHeading>
                <ColorPickerField form={form} id="linkColor" details={LINK_COLOR_DETAILS} />
              </CardContent>
            </DetailsCard>
            <DetailsCard>
              <Heading as="h3">Navigation Bar</Heading>
              <CheckboxWrapper>
                <Form.Field
                  as={Input}
                  options={{ id: "themeColorsForNavBar" }}
                  item={{ form }}
                  element={{
                    type: "checkbox",
                    checked: isThemeColorsForNavBarChecked,
                  }}
                />
                <Text>Use theme colors to set navigation bar</Text>
              </CheckboxWrapper>
              <StyledHeading as="h5">Background Color</StyledHeading>
              <ColorPickerField
                form={form}
                id="backgroundColor"
                disabled={isThemeColorsForNavBarChecked}
                details={BACKGROUND_COLOR_DETAILS}
              />
              <StyledHeading as="h5">Active Color</StyledHeading>
              <ColorPickerField
                form={form}
                id="activeColor"
                disabled={isThemeColorsForNavBarChecked}
                details={ACTIVE_COLOR_DETAILS}
              />
              <StyledHeading as="h5">Text/Element Color</StyledHeading>
              <ColorPickerField
                form={form}
                id="textElementColor"
                disabled={isThemeColorsForNavBarChecked}
                details={TEXT_ELEMENT_COLOR_DETAILS}
              />
              <Heading as="h5">Navigation Links</Heading>
              <StyledListDraggable onDragEnd={handleDragEnd}>
                {list.map((field, idx) => (
                  <ListItem index={idx} key={field.path}>
                    {field.type === "EXTERNAL" ? (
                      <ExternalLink>
                        <Heading as="h5">
                          {field.name}
                          <NavLinkPath>{field.path}</NavLinkPath>
                        </Heading>
                        <Button
                          type="quaternary"
                          icon="delete"
                          onClick={handleDeleteLink(field.path)}
                        >
                          Delete
                        </Button>
                      </ExternalLink>
                    ) : (
                      <InternalLinkSpan>{field.name}</InternalLinkSpan>
                    )}
                  </ListItem>
                ))}
              </StyledListDraggable>
              <Button type="primary" onClick={handleOpenAddLinkModal} icon="plus">
                Add link
              </Button>
            </DetailsCard>
            <DetailsCard>
              <Heading as="h3">Fonts</Heading>
              <Form.Field
                as={DataSelector}
                options={{ id: "mainFont" }}
                item={{ label: "Main Font", form }}
                element={{ children: FONT_OPTIONS }}
              />
            </DetailsCard>
          </StyledForm>
          <Preview
            form={form}
            faviconURL={faviconURL}
            logoURL={logoURL}
            onDiscard={handleDiscard}
            onSave={handleSave}
            navLinks={list}
          />
        </FormWithPreviewWrapper>
      </Section>
    </>
  );
};

ThemeConfigurationPage.propTypes = {
  form: PropTypes.object,
};

export default Form.create({
  mapPropsToFields: () => {
    const computedStyle = getComputedStyle(document.querySelector(":root"));
    const primary = computedStyle.getPropertyValue("--cen-colors-primary-500");
    const secondary = computedStyle.getPropertyValue("--cen-colors-secondary-500");
    const text = computedStyle.getPropertyValue("--cen-colors-text-500");
    const link = computedStyle.getPropertyValue("--cen-colors-link-500");
    const background =
      computedStyle.getPropertyValue("--cen-colors-navBackground-500") ||
      CENTER_BRANDING_DEFAULTS.backgroundColor;
    const activeColor =
      computedStyle.getPropertyValue("--cen-colors-navActive-500") ||
      CENTER_BRANDING_DEFAULTS.activeColor;
    const textElementColor =
      computedStyle.getPropertyValue("--cen-colors-navText-500") ||
      CENTER_BRANDING_DEFAULTS.textElementColor;
    const isThemeColorsForNavBar =
      background === primary &&
      activeColor === CENTER_BRANDING_DEFAULTS.activeColor &&
      textElementColor === CENTER_BRANDING_DEFAULTS.textElementColor;

    return {
      primaryColor: fieldCreator(primary),
      secondaryColor: fieldCreator(secondary),
      textColor: fieldCreator(text),
      linkColor: fieldCreator(link),
      backgroundColor: fieldCreator(background),
      activeColor: fieldCreator(activeColor),
      textElementColor: fieldCreator(textElementColor),
      siteTitle: fieldCreator(document.title),
      themeColorsForNavBar: fieldCreator(isThemeColorsForNavBar),
    };
  },
})(ThemeConfigurationPage);
