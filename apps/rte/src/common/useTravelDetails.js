import gql from "graphql-tag";
import { useMutation, useQuery } from "react-apollo";

const SECTIONS = ["airfare", "hotel", "vehicleRental"];

export const GET_PAGE_CONTEXT = gql`
  query sections {
    sections {
      ID
      name
      uiType
      lockedFields
      fields {
        ID
        name
        referenceID
        isRequired
      }
    }
  }
`;

export const PUT_TRAVEL_DETAILS = gql`
  mutation updateFieldSection($sectionID: ID!, $fieldID: ID!, $input: SectionFieldInput) {
    updateFieldSection(sectionID: $sectionID, fieldID: $fieldID, input: $input) {
      ID
      isRequired
    }
  }
`;

export const useUpdateTravelDetails = () => {
  const [updateTravelDetails] = useMutation(PUT_TRAVEL_DETAILS, {
    awaitRefetchQueries: true,
  });

  return {
    updateTravelDetails,
  };
};

export default () => {
  const { data, loading, error, refetch } = useQuery(GET_PAGE_CONTEXT);
  const reversedData = [];

  if (data?.sections) {
    SECTIONS.forEach((prioritySection) => {
      const result = data.sections.find((item) => item.uiType === prioritySection);

      if (result) {
        reversedData.push(result);
      }
    });
  }

  return {
    data: reversedData,
    error,
    loading,
    refetch,
  };
};
