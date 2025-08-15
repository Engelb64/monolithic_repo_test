import * as IA from "@intacct/intacct-sdk";

const AbstractJournalEntry_1 = IA.Functions.GeneralLedger.AbstractJournalEntry;
const IaXmlWriter_1 = IA.Xml.IaXmlWriter;

Object.defineProperty(exports, "__esModule", { value: true });

type WriteDateToXmlInput = {
  date: string | Date;
  elementName: string;
  xml: IA.Xml.IaXmlWriter;
  writeNull?: boolean;
};

/**
 * Writes a date value in the mm/dd/yyyy format to an XML document.
 * https://developer.intacct.com/api/general-ledger/journal-entries/#update-journal-entry
 * @param xml - The IA.Xml.IaXmlWriter instance to write to.
 * @param elementName - The name of the XML element.
 * @param date - The date value to be written (either a string in the format mm/dd/yyyy or a Date object).
 * @param writeNull - Optional parameter indicating whether to write null values.
 */
function writeDateToXml({ xml, elementName, date, writeNull = false }: WriteDateToXmlInput) {
  if (typeof date === "string") {
    xml.writeElement(elementName, date.slice(0, 10), writeNull);
  } else if (date instanceof Date) {
    xml.writeElementDate(elementName, date, IaXmlWriter_1.intacctDateFormat, writeNull);
  } else {
    xml.writeElement(elementName, "", writeNull);
  }
}
export class JournalEntryUpdate extends AbstractJournalEntry_1 {
  writeXml(xml: IA.Xml.IaXmlWriter) {
    xml.writeStartElement("function");
    xml.writeAttribute("controlid", this.controlId, true);
    xml.writeStartElement("update");
    xml.writeStartElement("GLBATCH");
    xml.writeElement("RECORDNO", this.recordNo, true);
    xml.writeElement("JOURNAL", this.journalSymbol, true);

    writeDateToXml({
      xml,
      elementName: "BATCH_DATE",
      date: this.postingDate,
      writeNull: true,
    });
    writeDateToXml({
      xml,
      elementName: "REVERSEDATE",
      date: this.reverseDate,
    });

    xml.writeElement("BATCH_TITLE", this.description, true);
    xml.writeElement("HISTORY_COMMENT", this.historyComment);
    xml.writeElement("REFERENCENO", this.referenceNumber);
    xml.writeElement("BASELOCATION_NO", this.sourceEntityId);
    xml.writeElement("SUPDOCID", this.attachmentsId);
    xml.writeElement("STATE", this.action);
    xml.writeCustomFieldsImplicit(this.customFields);
    xml.writeStartElement("ENTRIES");
    if (this.lines.length > 0) {
      for (const line of this.lines) {
        line.writeXml(xml);
      }
    }
    xml.writeEndElement(); // ENTRIES
    xml.writeEndElement(); // GLBATCH
    xml.writeEndElement(); // update
    xml.writeEndElement(); // function
  }
}
