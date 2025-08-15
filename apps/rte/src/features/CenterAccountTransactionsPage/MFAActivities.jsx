import { propType } from "graphql-anywhere";
import gql from "graphql-tag";
import memoize from "memoize-one";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Card, Checkbox, DatePicker, Inline, OverlineLabel } from "@core/ui-legacy";

import ComponentError from "../../components/ComponentError";
import MFAActivityTable from "../../components/MFAActivityTable";
import Section from "../../components/Section";
import { getDefaultDateRange, partitionData } from "../../utils";

const { RangePicker } = DatePicker;

const dateFormat = "MM/DD/YYYY";

const CheckboxStyled = styled(Checkbox)`
  margin-top: 1.9rem !important;
`;

const RangePickerStyled = styled(OverlineLabel)`
  max-width: 18rem;
`;

const MFAActivities = (props) => {
  const {
    data,
    loading,
    isFiltering,
    error,
    canLoadMore,
    currencyCode,
    onLoadMore,
    fetchingMore,
    onShowPending,
    defaultShowPending,
    onDateRangeChange,
  } = props;

  if (error) return <ComponentError size="large" />;
  const partition = memoize((mfaActivity) =>
    partitionData(mfaActivity, {
      "info.status": ["Pending as pending", "* as posted"],
    }),
  );

  const mfaActivity = (data && data.items.length > 0 && partition(data.items)) || null;

  const toggleShowPending = (e) => {
    const {
      target: { checked },
    } = e;
    if (onShowPending) onShowPending(checked);
  };

  const renderTableFilters = () => (
    <Section>
      <Inline
        left={
          <RangePickerStyled
            label="Date range"
            styleLabel={{
              fontSize: "0.75rem",
              fontWeight: 700,
              maxWidth: "31.25rem",
              wordBreak: "break-word",
              whiteSpace: "normal",
            }}
            text={
              <RangePicker
                size="large"
                allowClear={false}
                format={dateFormat}
                onChange={onDateRangeChange}
                defaultValue={getDefaultDateRange()}
              />
            }
          />
        }
        right={
          <CheckboxStyled defaultChecked={defaultShowPending} onChange={toggleShowPending}>
            Show Pending
          </CheckboxStyled>
        }
      />
    </Section>
  );

  const renderTable = (params) => {
    if (params.data && params.data.length === 0) return null;
    return (
      <Section>
        <MFAActivityTable
          {...params}
          loading={isFiltering}
          currencyCode={currencyCode}
          onLoadMore={onLoadMore}
          fetchingMore={fetchingMore}
          showDetails
          showUsers
        />
      </Section>
    );
  };

  return (
    <Card loading={loading} blur={!!data}>
      {renderTableFilters()}
      {mfaActivity ? (
        <>
          {renderTable({
            title: "Pending",
            data: mfaActivity.pending,
            canLoadMore: canLoadMore && mfaActivity.posted.length === 0,
          })}
          {renderTable({
            title: "Posted",
            data: mfaActivity.posted,
            canLoadMore,
          })}
        </>
      ) : (
        <MFAActivityTable data={[]} loading={isFiltering} />
      )}
    </Card>
  );
};

MFAActivities.fragments = {
  mfaActivity: gql`
    fragment MFAActivitiesFragment on MFAActivity {
      items {
        ID
        amount
        merchantName
        messageType
        transactionDate
        transactionType
        description
        location
        merchantCategoryCode
        messageType
        postedDate
        info {
          status
          typeLabel
          user {
            ID
            fullName
            avatarBackgroundColor
          }
        }
      }
      pagination {
        next
        offset
        pages
        totalItems
      }
    }
  `,
};

MFAActivities.propTypes = {
  currencyCode: PropTypes.string,
  loading: PropTypes.bool,
  isFiltering: PropTypes.bool,
  error: PropTypes.object,
  data: propType(MFAActivities.fragments.mfaActivity),
  onShowPending: PropTypes.func,
  onLoadMore: PropTypes.func,
  canLoadMore: PropTypes.bool,
  fetchingMore: PropTypes.bool,
  defaultShowPending: PropTypes.bool,
  onDateRangeChange: PropTypes.func,
};

export default MFAActivities;
