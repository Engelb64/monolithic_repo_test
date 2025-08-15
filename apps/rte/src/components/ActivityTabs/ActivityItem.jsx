import { Fragment } from "react";
import _forEach from "lodash/forEach";
import _get from "lodash/get";
import memoize from "memoize-one";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Avatar, Comment, FormattedNumber } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import API from "../../services/rest/api";
import { constructLabelTemplate, getHumanizedDate } from "../../utils";
import labelTemplate from "../../utils/labelTemplateMapper.json";

const CommentStyled = styled(Comment)`
  font-weight: 400 !important;
  white-space: normal !important;
  word-break: normal !important;

  .ant-comment-inner {
    margin: 6px 0 !important;
    padding: 0 !important;
  }

  .ant-comment-avatar {
    display: ${({ avatar }) => (avatar ? "block" : "none")} !important;
    margin-right: 0 !important;
    cursor: default;
  }

  .ant-comment-content {
    align-self: ${({ content }) => (content ? "inherit" : "center")} !important;
  }

  .ant-comment-content-detail {
    display: ${({ content }) => (content ? "inherit" : "none")} !important;
  }

  .ant-comment-content-author-name {
    color: ${Colors.midnight} !important;
    flex: 2 !important;
    height: 100% !important;
  }
`;

const FormattedNumberStyled = styled(FormattedNumber)`
  color: ${Colors.midnight} !important;
`;

const DateTime = styled.span`
  color: ${Colors.monumental};
  display: inline-block;
`;

const Emphasis = styled.span`
  color: ${Colors.midnight} !important;
  font-weight: 500 !important;
`;

const ActivityItem = (props) => {
  const { eventID, event } = props;
  const values = memoize((vals) => JSON.parse(vals))(event.values);
  const isComment = memoize((type) => type === "addComment")(event.type);

  const labelTemplateTransformFuncs = {
    timeStamp: (value) => (
      <DateTime key={`${eventID}-datetime`}>{getHumanizedDate(value)}</DateTime>
    ),
    amount: (value, vars) => (
      <FormattedNumberStyled
        key={`${eventID}-amount`}
        value={value}
        currencyCode={vars.currencyCode}
      />
    ),
    fullName: (value, vars) => {
      const name = _get(vars, "user.fullName", "Unknown User");
      return <Emphasis key={`${eventID}-name`}>{name}</Emphasis>;
    },
    field: (_, vars) => {
      const fields = [];
      const generateFieldLabel = (key) => {
        const l = key.replace(/(\w*)ID\b/g, "$1"); // Trim ID from end of key
        const label = l.replace(/([A-Z])/g, " $1"); // Split camelCase to words
        return `${label.charAt(0).toUpperCase()}${label.slice(1)}`; // Capitalize each word
      };
      if (event.type === "update") {
        _forEach(vars, (val, key) => {
          switch (key) {
            case "ID":
            case "dateTime":
            case "values":
            case "timeStamp":
            case "type":
            case "__typename":
              // noop
              break;
            default:
              fields.push(generateFieldLabel(key));
              break;
          }
        });
      }
      return fields.join(", ");
    },
    flag: (_, vars) => {
      const flagTitle = _get(vars, "flag.title", null);
      return flagTitle ? (
        <Fragment key={`${vars.ID}-flag`}>
          <Emphasis>{flagTitle}</Emphasis> flag
        </Fragment>
      ) : (
        "A flag"
      );
    },
  };

  const labelString = labelTemplate[event.type];
  // Log warning if !labelTemplate[event.type]
  if (!labelString)
    API.logError(API.LogLevel.warning, {
      message: "Web warning: Unhandled expense event.type",
      details: {
        unhandledEventType: _get(props, "event.type"),
        activityItem: props,
      },
    });

  const label = memoize((e, v) =>
    constructLabelTemplate(labelString, { ...e, ...v }, labelTemplateTransformFuncs),
  )(event, values);

  const comment = isComment ? values.comment : null;
  const fullName = memoize((v) => _get(v, "user.fullName", "Unknown User"))(values);

  return (
    <CommentStyled
      avatar={
        isComment ? (
          <Avatar
            name={fullName}
            userID={values.user.ID}
            userColor={values.user.avatarBackgroundColor}
          />
        ) : null
      }
      author={label}
      content={comment}
    />
  );
};

ActivityItem.propTypes = {
  eventID: PropTypes.string,
  event: PropTypes.object,
};

export default ActivityItem;
