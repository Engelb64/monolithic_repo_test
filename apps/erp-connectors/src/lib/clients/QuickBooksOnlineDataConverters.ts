export default {
  convertGetCustomerResponse: (response) => {
    return response?.data?.QueryResponse?.Customer ?? [];
  },
  convertGetEmployeeResponse: (response) => {
    return response?.data?.QueryResponse?.Employee ?? [];
  },
};
