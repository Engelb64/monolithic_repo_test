import { PureComponent } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Tabs } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { partitionData } from "../../utils";
import Link from "../Link";
import ActivityItem from "./ActivityItem";

const { TabPane } = Tabs;

const ALL_KEY = "all-activity";
// const FEED_KEY = 'feed-activity';
const COMMENTS_KEY = "comments-activity";
const LABELS = {
  ALL: "All",
  FEED: "Activity Feed",
  COMMENTS: "Comments",
};

const DivStyled = styled.div`
  color: ${Colors.monumental};
  font-size: 1rem;
  min-height: 3.375rem;
`;

const TabsStyled = styled(Tabs)`
  .ant-tabs-tab-active {
    color: ${Colors.midnight} !important;
  }

  .ant-tabs-ink-bar {
    background-color: ${Colors.midnight} !important;
  }

  .ant-tabs-nav-container {
    border-bottom: 1px solid ${Colors.bg_gray} !important;
  }
`;

const defaultMaxItemsToView = 10;

const LinkStyled = styled(Link)`
  margin: 0.5rem 0 !important;

  button {
    padding: 0 !important;
  }
`;

const partitionEvents = (events) =>
  partitionData(events, {
    type: ["addComment as comments", "* as feed"],
  });

class ActivityTabs extends PureComponent {
  state = {
    currentMenuItem: ALL_KEY,
    isViewAll: false,
  };

  handleViewAll = () => this.setState({ isViewAll: true });

  renderEvent = (eventID, event) => <ActivityItem key={eventID} eventID={eventID} event={event} />;

  renderTab = (params) => {
    const {
      key,
      label,
      content: { events },
    } = params;
    const { isViewAll } = this.state;
    let eventItems = events;
    const hasMoreItems = !isViewAll && eventItems.length > defaultMaxItemsToView;
    if (hasMoreItems) {
      eventItems = eventItems.slice(0, defaultMaxItemsToView);
    }
    return (
      <TabPane key={key} tab={label}>
        {eventItems.map((event, idx) => this.renderEvent(`activity-item-${idx}`, event))}
        {hasMoreItems && (
          <LinkStyled id="view-all-activity" onClick={this.handleViewAll}>
            View all
          </LinkStyled>
        )}
      </TabPane>
    );
  };

  renderTabs = ({ currentMenuItem, comments }) => (
    <TabsStyled defaultActiveKey={currentMenuItem}>
      {this.renderTab({
        key: COMMENTS_KEY,
        label: LABELS.COMMENTS,
        content: { events: comments },
      })}
    </TabsStyled>
  );

  render() {
    const {
      data: { events },
    } = this.props;
    const { currentMenuItem } = this.state;
    const { comments, feed } = events && partitionEvents(events);
    return (
      <>
        {this.renderTabs({ currentMenuItem, events, feed, comments })}
        {comments.length === 0 && <DivStyled>No comments yet.</DivStyled>}
      </>
    );
  }
}

ActivityTabs.propTypes = {
  data: PropTypes.shape({
    events: PropTypes.array.isRequired,
  }),
};

export default ActivityTabs;
