import { useMemo } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import CancelIcon from "../../assets/imgs/cancel-btn.svg?react";
import { useGooglePlaces } from "../../common/useGooglePlaces";
import DataSelector from "../DataSelector";

const Label = styled.label`
  display: inline-block;
  font-weight: 600;
  font-size: 0.75rem !important;
  margin-top: 0.5rem !important;
`;

const RowWrapper = styled.div`
  display: flex;
`;

const DataSelectorStyled = styled(DataSelector)`
  width: 100%;
  min-width: 26rem;

  .ant-select-selection__placeholder {
    margin-top: -8px;
  }
`;

const IconWrapper = styled.button`
  background-color: transparent;
  border: none;
  cursor: pointer;

  svg {
    margin-left: 0.94rem;
    width: 0.6rem;
    height: 0.6rem;
  }
`;

const GooglePlacesInput = ({
  label,
  point,
  index,
  onChange,
  disabled,
  allowDeleteAction,
  onDelete,
}) => {
  const { status, data, getLocation, setValue, clearSuggestions } = useGooglePlaces();

  const suggestions = useMemo(() => {
    if (status === "OK" && data) {
      const places = data.map(({ place_id, description }) => ({
        label: description,
        ID: place_id,
      }));
      return places;
    }
    return [];
  }, [data, status]);

  const handleSelect = async (placeId) => {
    const selectedPlace = suggestions.find((suggestion) => suggestion.ID === placeId);

    const coordinates = await getLocation(selectedPlace.label);

    onChange({
      label: selectedPlace.label,
      location: coordinates,
      ID: selectedPlace.ID,
    });
  };

  return (
    <div>
      <Label htmlFor={`point_${index}`}>{`${label}*`}</Label>
      <RowWrapper>
        <DataSelectorStyled
          id={`point_${index}`}
          data-keyid={`point_${index}`}
          key={`point_${index}`}
          placeholder={`Choose a ${label.toLowerCase()}`}
          optionValue="label"
          optionKey="ID"
          value={point.label}
          onBlur={clearSuggestions}
          onSelect={handleSelect}
          disabled={disabled}
          onSearch={(searchValue) => {
            if (searchValue.length > 2) {
              setValue(searchValue);
            }
          }}
        >
          {suggestions}
        </DataSelectorStyled>
        {allowDeleteAction && (
          <IconWrapper onClick={onDelete}>
            <CancelIcon />
          </IconWrapper>
        )}
      </RowWrapper>
    </div>
  );
};

GooglePlacesInput.propTypes = {
  index: PropTypes.string,
  point: PropTypes.object,
  label: PropTypes.string,
  onChange: PropTypes.func,
  onDelete: PropTypes.func,
  disabled: PropTypes.bool,
  allowDeleteAction: PropTypes.bool,
};

export default GooglePlacesInput;
