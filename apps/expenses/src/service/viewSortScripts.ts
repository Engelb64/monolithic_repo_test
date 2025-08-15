// '~' symbol is used to for Multiple values on the end of list and '!' symbol used for placing Unassigned on the start of list
// eslint-disable-next-line no-restricted-syntax
const checkForMultiplesScript = `
def source = params._source;
def value = source.get(params.value);

if (source.splits.length > 0) {
  def split = source.splits[0];
  for (def i = 1; i < source.splits.length; i++) {
	if (split[params.key] != source.splits[i][params.key]) {
	  return '~';
	}
  }

  value = split.get(params.value);
}

if (value != null) {
  return value.trim().toUpperCase();
}

return '!';
`;

export default {
  merchantName: {
    type: "string",
    script:
      "def source = params['_source']; if (doc['merchant.name'].size() !== 0) { return source['merchant']['name'].trim().toUpperCase() } else { return '' }",
  },
  amount: {
    type: "number",
    script: "if (doc['amount'].size() != 0) { return doc['amount'].value } else { return 0 }",
  },
  costCenter: {
    type: "string",
    script: checkForMultiplesScript,
    params: {
      key: "costCenterID",
      value: "costCenterName",
    },
  },
  expenseType: {
    type: "string",
    script: checkForMultiplesScript,
    params: {
      key: "expenseTypeID",
      value: "expenseTypeName",
    },
  },
  businessPurpose: {
    type: "string",
    script: checkForMultiplesScript,
    params: {
      key: "purpose",
      value: "purpose",
    },
  },
};
