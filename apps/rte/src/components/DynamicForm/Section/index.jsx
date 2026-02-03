import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { debounce, isNil } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { useFlag } from "@core/feature-flags/clients";
import { AnimatedHeight, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@core/ui";
import { Collapse, Icon } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ConfigurationIcon from "../../../assets/imgs/configuration-icon.svg?react";
import DynamicFormContext from "../../../common/DynamicFormContext";
import SectionDetails from "../SectionDetails";
import UnlockableButton from "../UnlockableButton";
import { HeadingContainer, HeadingStyled, RowStyled, Spacer } from "./styles";

const { Panel } = Collapse;

const ConfigurationIconStyled = styled(ConfigurationIcon)`
  margin-left: 0.5rem;
`;

const CollapseStyled = styled(Collapse)`
  background-color: ${(props) =>
    props.isAdvancedCardControlsUserForm ? "#f8f8f8" : Colors.splits_gray};
  border: 1px solid
    ${(props) => (props.isAdvancedCardControlsUserForm ? "#f8f8f8" : Colors.splits_gray)};
  border-radius: 0.5rem;

  .ant-collapse-header {
    padding: 0 0 0 2.5rem !important;
    border: none;

    .anticon {
      left: 1.25rem;
    }
  }

  div[aria-expanded="true"] {
    border-bottom-left-radius: 0;
    border-bottom-right-radius: 0;
  }

  .ant-collapse-item {
    border: none;
    background-color: ${(props) =>
      props.isAdvancedCardControlsUserForm ? "#f8f8f8" : Colors.splits_gray};
    padding-bottom: 0;
  }

  .ant-collapse-content {
    background-color: ${(props) =>
      props.isAdvancedCardControlsUserForm ? "#f8f8f8" : Colors.splits_gray};
    border: none;
    overflow: visible;

    .ant-collapse-content-box {
      padding: 1rem;
      padding-top: 0;
    }
  }
`;

const HeadingIcon = styled.span(({ $style }) => $style);

const HelpTooltipButton = styled.button`
  background: none;
  border: none;
  padding: 0;
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  color: ${Colors.monumental};
  margin-left: 0.25rem;
`;

const TooltipContentStyled = styled(TooltipContent)`
  font-size: 12px;
  min-width: 200px;
  max-width: 300px;
`;

const TooltipText = styled.p`
  margin: 0;
`;

const HelpTooltip = ({ tooltip }) => {
  const [tooltipOpen, setTooltipOpen] = useState(false);

  if (isNil(tooltip)) {
    return null;
  }

  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip open={tooltipOpen} onOpenChange={setTooltipOpen}>
        <TooltipTrigger asChild>
          <HelpTooltipButton
            type="button"
            aria-label="Information about this section"
            onMouseEnter={() => setTooltipOpen(true)}
            onMouseLeave={() => setTooltipOpen(false)}
            onFocus={() => setTooltipOpen(true)}
            onBlur={() => setTooltipOpen(false)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setTooltipOpen(!tooltipOpen);
              } else if (e.key === "Escape") {
                setTooltipOpen(false);
              }
            }}
          >
            <Icon {...tooltip.option} />
          </HelpTooltipButton>
        </TooltipTrigger>
        <TooltipContentStyled side="top" align="start" sideOffset={5}>
          <TooltipText>{tooltip.title}</TooltipText>
        </TooltipContentStyled>
      </Tooltip>
    </TooltipProvider>
  );
};

HelpTooltip.propTypes = {
  tooltip: PropTypes.object,
};

export const Header = ({ name, options, tooltip }) => {
  if (isNil(name)) {
    return null;
  }

  return (
    <HeadingContainer {...{ className: "section-header" }}>
      <HeadingStyled {...{ as: "h4" }}>
        {name}
        <HeadingIcon $style={options?.iconStyle}>
          {options?.icon === "configuration" && <ConfigurationIconStyled />}
          {options?.unlockable && (
            <UnlockableButton unlocked={options.unlocked} unlock={options.unlock} />
          )}
        </HeadingIcon>
      </HeadingStyled>
      <HelpTooltip {...{ tooltip }} />
    </HeadingContainer>
  );
};

Header.propTypes = {
  name: PropTypes.string,
  options: PropTypes.object,
  tooltip: PropTypes.object,
};

const Content = ({ decorator, divider, entity, fields, name, options, tooltip }) => {
  const { dividersMap } = useContext(DynamicFormContext);
  const Divider = dividersMap[divider];
  const hasAdvancedCardControls = useFlag("release-advanced-card-controls-and-templates");
  // Need this condition to adjust styles of old section to new color scheme of the inputs and new ui lib elements
  const isAdvancedCardControlsUserForm =
    hasAdvancedCardControls && window.location.pathname === "/admin/users/create";

  return (
    <RowStyled
      {...{
        decorator,
        className: "section",
      }}
    >
      {options?.expandable ? (
        <CollapseStyled isAdvancedCardControlsUserForm={isAdvancedCardControlsUserForm}>
          <Panel
            header={<Header name={name} options={options} tooltip={tooltip} />}
            aria-label={name ? `Toggle ${name} section` : "Toggle section"}
          >
            <SectionDetails entity={entity} fields={fields} isTopLevel={false} />
          </Panel>
        </CollapseStyled>
      ) : (
        <>
          <Header name={name} options={options} tooltip={tooltip} />
          <SectionDetails entity={entity} fields={fields} isTopLevel={false} />
        </>
      )}
      {Divider && <Divider />}
    </RowStyled>
  );
};

Content.propTypes = {
  decorator: PropTypes.string,
  divider: PropTypes.string,
  entity: PropTypes.object,
  fields: PropTypes.array,
  name: PropTypes.string,
  options: PropTypes.object,
  tooltip: PropTypes.object,
};

const Section = ({ entity, field, isTopLevel }) => {
  const { name, fields: rawFields, divider, decorator, options = {}, tooltip } = field;
  const [height, setHeight] = useState("auto");
  const rowRef = useRef(null);

  const [unlocked, setUnlocked] = useState(!options?.unlockable);
  options.unlock = useCallback(() => setUnlocked(true), []);
  options.unlocked = unlocked;

  const fields = useMemo(
    () =>
      rawFields.map((item) => ({
        ...item,
        readOnly: item.readOnly || !unlocked,
        isVisible: item.isVisible && (item.uiType !== "section" || unlocked),
      })),
    [unlocked, rawFields],
  );

  useEffect(() => {
    let observer = null;
    const handleResize = debounce((entries) => {
      if (!Array.isArray(entries) || !entries.length) return;
      setHeight(rowRef.current.scrollHeight);
    }, 100);

    if (isTopLevel) {
      observer = new ResizeObserver((entries) => {
        handleResize(entries);
      });

      if (rowRef.current) {
        observer.observe(rowRef.current);
      }
    }

    return () => {
      if (observer) {
        observer.disconnect();
      }
    };
  }, [isTopLevel]);

  if (isTopLevel) {
    return (
      <>
        <AnimatedHeight isExpanded duration={200} height={height} easing="ease-out">
          <div {...{ ref: rowRef }}>
            <Content
              {...{
                decorator,
                divider,
                entity,
                fields,
                name,
                options,
                tooltip,
              }}
            />
          </div>
        </AnimatedHeight>
        <Spacer {...{ className: "top-level-section-spacer" }} />
      </>
    );
  }

  return (
    <Content
      {...{
        decorator,
        divider,
        entity,
        fields,
        name,
        options,
        tooltip,
      }}
    />
  );
};

Section.propTypes = {
  entity: PropTypes.object,
  field: PropTypes.object,
  isTopLevel: PropTypes.bool,
};

export default Section;
