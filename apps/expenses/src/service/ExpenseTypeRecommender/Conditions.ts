import _ from "lodash";

import type { IMerchantCategory } from "./MerchantCategoryCollection";

module.exports = {
  evaluate: function (scope, conditions, category: IMerchantCategory) {
    const code = Number.parseInt(category.code);
    let result = null;

    for (const condition of conditions) {
      switch (condition.operator) {
        case "mccIn": {
          // @ts-expect-error TS2322
          result = mccIn(code, condition.values);
          break;
        }
        case "mccIs": {
          // @ts-expect-error TS2322
          result = mccIs(code, condition.value);
          break;
        }
        case "mccIsBetween": {
          // @ts-expect-error TS2322
          result = mccIsBetween(code, condition.min, condition.max);
          break;
        }
        case "mccIncludesAllKeywords": {
          // @ts-expect-error TS2322
          if (!sentenceHasAllWords(category.description, condition.value)) result = false;
          break;
        }
        case "mccIncludesAnyKeywords": {
          // @ts-expect-error TS2322
          if (!sentenceHasAnyWord(category.description, condition.value)) result = false;
          break;
        }
        case "mccNotFound": {
          return true;
        }
        default: {
          console.log(`Invalid operator specified: ${condition.operator}`);
          // @ts-expect-error TS2322
          result = false;
          break;
        }
      }

      //When all conditions must be true, we must return false if we encounter a failed condition.
      if (scope === "all" && result === false) return false;

      //If we want any condition to match, we can return as soon as a condition succeeds.
      if (scope === "any" && result === true) return true;
    }

    //Since we haven't broken out yet, the last result is final.
    return result;
  },
};

function getSearchWordsFoundInSentence(sentence, searchWords) {
  if (_.isNil(sentence)) return [];
  const words = _.words(sentence.toLowerCase());

  if (_.isNil(searchWords)) return [];
  const searchWord = _.words(searchWords.toLowerCase());

  const results = [];

  for (const element of searchWord) {
    // @ts-expect-error TS2345
    if (_.includes(words, element)) results.push(element);
  }

  return results;
}

function mccIn(code, values) {
  return _.includes(values, code);
}

function mccIs(code, value) {
  return code === value;
}

function mccIsBetween(code, min, max) {
  return code >= min && code <= max;
}

function sentenceHasAllWords(sentence, searchWords) {
  if (_.isNil(sentence) || _.isNil(searchWords)) return false;
  const results = getSearchWordsFoundInSentence(sentence, searchWords);
  return results.length === searchWords.length;
}

function sentenceHasAnyWord(sentence, searchWords) {
  if (_.isNil(sentence) || _.isNil(searchWords)) return false;
  const results = getSearchWordsFoundInSentence(sentence, searchWords);
  return results.length !== 0;
}
