import { PureComponent } from "react";
import gql from "graphql-tag";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import { ApolloConsumer, Query } from "react-apollo";
import styled from "styled-components";
import media from "styled-media-query";

import { Card, Notifier, OverlineLabel, Select, Table } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import ComponentError from "../../components/ComponentError";
import Action from "../../components/Link";
import Section from "../../components/Section";
import API from "../../services/rest/api";
import { fileDownload } from "../../utils";
import { MIME_TYPES } from "../../utils/constants";

const { Option } = Select;

const GET_STATEMENTS = gql`
  query statements($year: String!) {
    statements(year: $year) {
      ID
      period
      periodLabel
      resourceCsv
      resourcePdf
    }
  }
`;

const YearSelector = styled(Select)`
  width: 100% !important;
  ${media.greaterThan("small")`
    max-width: 9.375rem !important;
  `};

  .ant-select-arrow {
    color: #666 !important;
  }
`;

class StatementsList extends PureComponent {
  constructor(props) {
    super(props);
    const {
      authUser: { organization },
    } = props;
    const { createdOn } = organization;
    this.years = [];
    const currentYear = new Date().getFullYear();
    const orgCreatedYear = createdOn ? moment(createdOn, "YYYY/MM/DD").year() : currentYear;
    let index = orgCreatedYear;
    while (index <= currentYear) {
      this.years.push(index.toString());
      index += 1;
    }
    this.state = {
      selectedYear: currentYear.toString(),
    };
  }

  columns = [
    {
      title: "Date",
      dataIndex: "periodLabel",
      width: "60%",
    },
    {
      dataIndex: "resourceCsv",
      width: "10%",
      align: "right",
      render: (resourceId, rec) =>
        this.renderLink(
          "exportCsvBtn",
          resourceId,
          "csv",
          rec.period,
          rec.periodLabel,
          MIME_TYPES.csv,
        ),
    },
    {
      dataIndex: "resourcePdf",
      width: "10%",
      align: "right",
      render: (resourceId, rec) =>
        this.renderLink(
          "exportPdfBtn",
          resourceId,
          "pdf",
          rec.period,
          rec.periodLabel,
          MIME_TYPES.pdf,
        ),
    },
  ];

  handleDownload = async (client, file) => {
    const { resourceId, type, period, mime } = file;
    const { selectedYear } = this.state;

    API.downloadStatement(resourceId, selectedYear, mime)
      .then((blob) => {
        fileDownload(blob, `${period}-CenterCard-Statement.${type}`, mime);
      })
      .catch((err) => {
        Notifier.notification({
          type: "error",
          message: "Statement download",
          description: err.message,
        });
      });
  };

  renderLink = (id, resourceId, type, period, periodLabel, mime) => {
    if (!resourceId) return null;
    const ariaLabel = periodLabel
      ? `Export statement ${type.toUpperCase()} for ${periodLabel}`
      : `Export statement ${type.toUpperCase()} for ${period}`;
    return (
      <ApolloConsumer>
        {(client) => (
          <Action
            id={id}
            aria-label={ariaLabel}
            onClick={() => this.handleDownload(client, { resourceId, period, type, mime })}
          >{`Export.${type}`}</Action>
        )}
      </ApolloConsumer>
    );
  };

  renderYearSelect = () => {
    const { selectedYear } = this.state;
    const yearSelectId = "year-select";
    const yearLabelId = `${yearSelectId}-label`;
    return (
      <OverlineLabel
        label="Year"
        labelId={yearSelectId}
        text={
          <YearSelector
            id={yearSelectId}
            aria-labelledby={yearLabelId}
            defaultValue={selectedYear}
            onChange={(value) => this.setState({ selectedYear: value })}
            size="large"
            onDropdownVisibleChange={(open) => {
              if (open) {
                setTimeout(() => {
                  const dropdownMenu = document.querySelector(
                    `.ant-select-dropdown:not(.ant-select-dropdown-hidden)`,
                  );
                  if (dropdownMenu) {
                    const firstOption = dropdownMenu.querySelector(
                      ".ant-select-dropdown-menu-item:first-child",
                    );
                    if (firstOption) {
                      firstOption.focus();
                    }
                  }
                }, 100);
              }
            }}
          >
            {this.years &&
              this.years.map((year) => (
                <Option key={year} value={year}>
                  {year}
                </Option>
              ))}
          </YearSelector>
        }
        styleLabel={{
          fontSize: "0.75rem",
        }}
        styleText={{
          fontWeight: "normal",
        }}
      />
    );
  };

  render() {
    const { selectedYear } = this.state;
    return (
      <Query query={GET_STATEMENTS} variables={{ year: selectedYear }} fetchPolicy="network-only">
        {({ loading, error, data = {} }) => {
          if (error) return <ComponentError size="large" error={error} />;
          const isLoading = loading;
          return (
            <Card loading={isLoading} blur={!!data.statements}>
              <Section>{this.renderYearSelect()}</Section>
              <Table
                dataSource={data?.statements || []}
                columns={this.columns}
                rowKey="ID"
                emptyStateParams={{ description: "No statements yet" }}
              />
            </Card>
          );
        }}
      </Query>
    );
  }
}

StatementsList.propTypes = {
  authUser: PropTypes.object,
};

export default withAuthUser(StatementsList);
