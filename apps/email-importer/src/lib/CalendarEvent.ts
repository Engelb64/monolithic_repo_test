type IContact = {
  emailAddress: string;
  fullName: string;
  type?: string;
};

export default class CalendarEvent {
  attendees: IContact[] = [];
  organizer: IContact | null = null;
  subject: string | null = null;

  constructor(buffer: Buffer | string) {
    if (!buffer) throw new Error("Missing buffer.");

    //First we need to convert the text to an array.
    const originalLines = buffer.toString().split("\n");
    const rebuiltLines: string[] = [];
    let currentLine = "";
    originalLines.forEach((originalLine) => {
      const line = originalLine.replace("\r", "");

      if (line.startsWith(" ")) {
        //Append the current line to the previous.
        currentLine += line.slice(1, 1 + line.length - 1);
      } else {
        //Start a new line.
        if (currentLine) rebuiltLines.push(currentLine);
        currentLine = line;
      }
    });
    rebuiltLines.push(currentLine);

    //Now that we have reconstructed the lines, we can start parsing data from it.
    rebuiltLines.forEach((line) => {
      if (line.startsWith("SUMMARY:")) this.subject = line.replace("SUMMARY:", "");

      if (line.startsWith("ATTENDEE;")) {
        //NOTE: the semicolon is intentional!
        this.attendees.push({
          emailAddress: this.textBetween(line, "EMAIL=", ";"),
          fullName: this.textBetween(line, "CN=", ";"),
          type: this.textBetween(line, "CUTYPE=", ":"),
        });
      }

      if (line.startsWith("ORGANIZER;")) {
        //NOTE: the semicolon is intentional!
        this.organizer = {
          emailAddress: this.textBetween(line, "EMAIL=", ":"),
          fullName: this.textBetween(line, "CN=", ";"),
        };
      }
    });
  }

  private textBetween(text: string, startToken: string, endToken: string) {
    const startingPosition = text.indexOf(startToken) + startToken.length;
    const endingPosition = text.indexOf(endToken, startingPosition);

    return text.slice(startingPosition, endingPosition);
  }
}
