export class TestUserName {
  private static syllables: string[] = [
    "wa", //  0
    "ta", //  1
    "na", //  2
    "be", //  3
    "ro", //  4
    "ka", //  5
    "ki", //  6
    "ni", //  7
    "li", //  8
    "la", //  9
    "fu", // 10
    "mi", // 11
    "ru", // 12
    "mo", // 13
    "ri", // 14
    "su", // 15
  ];

  public static getName(domain = "test.domain") {
    let n = Date.now();
    let firstName = "";
    let lastName = "";
    let p = 0;
    while (n > 0) {
      const i = n % 16;
      const s = TestUserName.syllables[i];
      if (p++ % 3 > 0) {
        lastName += s;
      } else {
        firstName += s;
      }
      n = Math.trunc(n / 16);
    }

    return {
      firstName,
      lastName,
      loginID: `${firstName}.${lastName}@${domain}`,
    };
  }
}
