# @core/merchants-sdk

This package contains types (and eventually other methods) related to merchants
and MCC data.

## Canonical Merchant Data

Until we can build an admin tool, our canonical production merchant data is
maintained in the
[Production_Curated_Merchants.xlsx](https://ctrid.sharepoint.com/:x:/s/Engineering/EVuUmi25KhFPoDSDLmgyf8YB-FhWfV-4-0tyiKEuGpXGfQ?e=CmL8gT)
spreadsheet and deployed via [merchants scripts](../../scripts/merchants/README.md).

## MCCs

MCCs are defined via ISO 18245:

- https://en.wikipedia.org/wiki/Merchant_category_code
- https://en.wikipedia.org/wiki/ISO_18245

While ISO 18245 specifies values for MCCs, payment networks like Mastercard often
override some of these values with their own schema.

Mastercard publishes various documents about their rules and merchant data here:
https://www.mastercard.us/en-us/business/overview/support/rules.html

This in turn links to a PDF with [the latest version of their MCC list](https://www.mastercard.us/content/dam/public/mastercardcom/na/global-site/documents/mastercard-quick-reference-booklet-merchant.pdf).
This document claims there is a spreadsheet available with more detailed information, which seems only
to be accessible via Mastercard Connect (a tool we do not have access to).

You can find additional lists of MCCs at [classification.codes](https://classification.codes/classifications/industry/mcc).
It doesn't provide anything we can't get from Mastercard but is a useful
place to start looking for potential sources of additional information should
the need arise in the future.

_Mastercard has a new public [Places API](https://developer.mastercard.com/places/documentation/)
that may provide all of the info we need, but we have not yet had time to devote to a spike to
seeing what value it (or any of the other public APIs) can provide._

## MCC Groups

The latest list of MCC groups should be available as a `*.xlsx` file in sharepoint under the
[Center Engineering `ComData` (Corpay) documents](https://ctrid.sharepoint.com/:f:/s/Engineering/EkeG-c6C_dZMndUzWplNlSsBn9DKPLq_QZu7fe1mb_Rx6g?e=f1Memd).
Currently (as of 2025-02-19), this file is provided upon request by Corpay. We are working to
establish a more regular schedule for delivery of updates.

The groups and MCCs from this file are transcribed to `MCCGroup.ts` and reconciled against the
list of known MCCs via log messages from unit tests.
