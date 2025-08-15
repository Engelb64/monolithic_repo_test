import _ from "lodash";

export class TextUtils {
  static includesAllWords(text, words) {
    let result = true;

    const t = text.toLowerCase();

    words.forEach((token) => {
      if (!_.includes(t, token.toLowerCase())) result = false;
    });

    return result;
  }

  static includesAnyWords(text, words) {
    let result = false;

    const t = text.toLowerCase();
    words.forEach((word) => {
      if (_.includes(t, word.toLowerCase())) result = true;
    });

    return result;
  }
}
