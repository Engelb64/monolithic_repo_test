# CID Cloud : Smart Receipts RFC

PRD:
<a href="https://centerid.atlassian.net/wiki/spaces/PM/pages/586776708"
data-linked-resource-id="586776708" data-linked-resource-version="55"
data-linked-resource-type="page">Smart Receipts (fka Receipt
Automation)</a>

Design: <a
href="https://www.figma.com/file/Paps6j4u16vluTQX6lRWra/Receipt-Automation?type=design&amp;node-id=323-1262&amp;mode=design&amp;t=ALMBEEu965yeSRb2-0"
class="external-link" data-card-appearance="inline"
rel="nofollow">Smart Receipts Figma Designs</a>

Data Pipeline: <a
href="https://miro.com/welcomeonboard/Z29ZRWV2V256QVl5dGtVbDdLY25lZXlBSEx1NklJQUhsdG1COUZwRlk4ZFpsb1lOcXpadGY1dll3RVFDbzBhOXwzNDU4NzY0NTI2MTk5MzIyMjkwfDI=?share_link_id=115692321093"
class="external-link" data-card-appearance="inline"
rel="nofollow">Miro Board</a>

Project Team: <a
href="https://centerid.atlassian.net/wiki/people/5f9b6e3558f2620072508965?ref=confluence"
class="confluence-userlink user-mention"
data-account-id="5f9b6e3558f2620072508965" target="_blank"
data-linked-resource-id="98703" data-linked-resource-version="1"
data-linked-resource-type="userinfo"
data-base-url="https://centerid.atlassian.net/wiki">Clariz Mariano</a>
<a
href="https://centerid.atlassian.net/wiki/people/620308fc8df9a200718e385e?ref=confluence"
class="confluence-userlink user-mention"
data-account-id="620308fc8df9a200718e385e" target="_blank"
data-linked-resource-id="131631" data-linked-resource-version="1"
data-linked-resource-type="userinfo"
data-base-url="https://centerid.atlassian.net/wiki">Kevin Tran</a> <a
href="https://centerid.atlassian.net/wiki/people/62bccb9e174792b4ae09c3a0?ref=confluence"
class="confluence-userlink user-mention"
data-account-id="62bccb9e174792b4ae09c3a0" target="_blank"
data-linked-resource-id="91291700" data-linked-resource-version="1"
data-linked-resource-type="userinfo"
data-base-url="https://centerid.atlassian.net/wiki">Nick Nesterov</a> <a
href="https://centerid.atlassian.net/wiki/people/620308df5d18ad0072997cec?ref=confluence"
class="confluence-userlink user-mention"
data-account-id="620308df5d18ad0072997cec" target="_blank"
data-linked-resource-id="131317" data-linked-resource-version="1"
data-linked-resource-type="userinfo"
data-base-url="https://centerid.atlassian.net/wiki">Tetiana Gordin</a>

## Goal

Enable automated receipt generation leveraging the L2/L3 data that is
available to us on transactions.

## Terminology

- data sources: (<a
  href="https://www.marqeta.com/blog/data-details-what-is-level-1-2-and-3-data"
  class="external-link" data-card-appearance="inline"
  rel="nofollow">https://www.marqeta.com/blog/data-details-what-is-level-1-2-and-3-data</a>
  )

  - Level 1 data includes basic information about a transaction,
    such as the amount, date, last4 card number, idMatchNumber,
    merchant information (raw name and MCC)

  - Level 2 data includes additional information, such as the
    foreign fees tax amount, airfare / car rental booking details,
    product information from nightly AC29 dump of settled expenses.
    Technically, the product data we get from AC29 are L3 data from
    the vendors themselves, which CorPay collects and sends to us.

  - Level 3 data includes even more information, such as line-item
    details of the transaction, including product descriptions,
    quantities, and prices. Current integration is with

- IRS compliant receipt - from
  <a href="https://centerid.atlassian.net/wiki/spaces/PM/pages/586776708"
  data-linked-resource-id="586776708" data-linked-resource-version="55"
  data-linked-resource-type="page">Smart Receipts (fka Receipt
  Automation)</a> receipt must contain the following (TODO: should we
  revalidate this?):

<table class="confluenceTable" data-table-width="760"
data-layout="default"
data-local-id="6e3f6c3f-1193-414b-8b67-5002ac16d516">
<colgroup>
<col style="width: 33%" />
<col style="width: 33%" />
<col style="width: 33%" />
</colgroup>
<tbody>
<tr class="odd">
<td class="confluenceTd"><ol>
<li><p>Date/time of transaction</p></li>
<li><p>Total Tax Amount</p></li>
<li><p>Discount</p></li>
<li><p>Total Amount</p></li>
<li><p>Product Description</p></li>
</ol></td>
<td class="confluenceTd"><ol start="5">
<li><p>Unit Price</p></li>
<li><p>Quantity</p></li>
<li><p>Line Item Total</p></li>
<li><p>Merchant Name</p></li>
<li><p>Merchant Address</p></li>
</ol></td>
<td class="confluenceTd"><ol start="10">
<li><p>Payment Method</p></li>
<li><p>Spender Name</p></li>
<li><p>Last 4 of CC</p></li>
</ol></td>
</tr>
</tbody>
</table>

## Why

Attaching receipts is a tedious process. We are getting some enriched
data transactions from certain merchants but we’re not using them.

## Problem

- How can we identify the products/services our customers have
  purchased to automate receipt generation?

- How can we identify IRS required data in existing L2/3 data?

- How well would our users trust auto-generated receipts?

- What data are we missing on non-compliant receipts?

- Does having Smart Receipts help with the “swipe to GL” \# of days
  KPI?

## Solution

- Create a decision model that allows given l2/3 data, determine
  **confidence interval** (CI) based on IRS compliance:

  - would have a list of rules that increases confidence interval

  - outputs a value of the confidence interval

  - creates a report of reasons why confidence interval is low
    (basically list of rules that were not satisfied)

- Based on returned confidence interval, generate a receipt

  - based from this, we do not have to binary decision whether or
    not to create a receipt

- <span class="inline-comment-marker"
  ref="52f5c006-b5c0-4dbf-8d55-267c1dddaba3">Build a backend to store
  and provide l2/l3 and use existing data to generate receipts and
  display them on the UI.</span>

- Regressive comparative testing and analysis - create receipts from
  existing expenses, and compare fidelity

  - scrape existing L2/L3 data, perhaps starting with merchants with
    a good confidence level

  - <span class="inline-comment-marker"
    ref="182f919b-1458-4f15-97f1-bbe7718806e7">need to scrape
    existing jpg/pdf data and compare with scraped data from
    L2</span>

- Add a new receipt type of `autogen` that will be projected to
  expense documents, so that web and mobile clients can distinguish
  them for special handling (ie: not showing rotate button)

- Add reporting and analytics around useful L2/3 data:

  - if IRS compliant, and if a receipt has been created

  - if confidence level is low, what is the reason

  - identify merchants that are sending IRS-compliant data

  - identify merchants that are inconsistent with sending
    IRS-compliant data

## Technologies

- Data enrichment

  - L2 - <a
    href="https://us-west-2.console.aws.amazon.com/cloudwatch/home?region=us-west-2#logsV2:logs-insights$3FqueryDetail$3D~(end~0~start~-1814400~timeType~&#39;RELATIVE~unit~&#39;seconds~editorString~&#39;fields*20*40timestamp*2c*20alias*20as*20slot*2c*20servicename*20as*20service*2c*20logLevel*2c*20coalesce*28logBody*2c*20*40message*29*20as*20message*0a*7c*20filter*20*40message*20like*20*27SQS*20message*20received*20from*20cid*27*0a*7c*20filter*20*40message*20like*20*27HOME*20DEPOT*27*0a*7c*20sort*20*40timestamp*20desc*0a~queryId~&#39;c280afb2-f935-4b39-98a9-d130514ebb97~source~(~&#39;*2faws*2flambda*2fexpense-correlator-v3-0-prod))"
    class="external-link" rel="nofollow">example logs from ComData
    webhook</a>

  - L3 / Spotnana

  - <a href="https://plaid.com/products/enrich/" class="external-link"
    data-card-appearance="inline"
    rel="nofollow">https://plaid.com/products/enrich/</a><span class="inline-comment-marker"
    ref="215c06a1-b4d1-4070-8e55-7ce303d2538f"> …</span>

- Compute - AWS Lambda

- Database - AWS DynamoDB

- Queues - AWS SQS

- Pub Sub Notifications - AWS SNS

- API - AWS API Gateway

- Receipt image
  generation<a href="https://www.npmjs.com/package/html-to-image"
  class="external-link" data-card-appearance="inline"
  rel="nofollow">https://www.npmjs.com/package/html-to-image</a>

  note: consider https://cloudinary.com/developers for thumbnails, caching, intelligent cropping

## Design Considerations

The existing ACX pipeline to expense enrichment only takes consideration
of travel, forex, and nightly verification features and processes.
<span class="inline-comment-marker"
ref="41103f09-81fa-4e8e-8369-f675e5106fae">Based from the ACx specs
CorPay has given us, there’s more information we can derive</span> from
such as production descriptions, quantity, amount per unit, discounts,
etc (see <a
href="https://centerid.atlassian.net/wiki/spaces/tsidcloud/pages/13631885/Expense+Consistency+Check?preview=/13631885/14778380/Comdata%20AC%20Data%20Layout%20-%20AC18-29%20AC19-30%20AC24-31_AC41.xls"
data-card-appearance="inline"
rel="nofollow">ACX documentation xls</a>
for specs).

Existing data pipeline for L2 data:
<span class="confluence-embedded-file-wrapper image-center-wrapper confluence-embedded-manual-size"><img src="images/883097661.png?width=760"
class="confluence-embedded-image image-center" loading="lazy"
data-image-src="images/883097661.png" data-height="129"
data-width="1144" data-unresolved-comment-count="0"
data-linked-resource-id="883097661" data-linked-resource-version="1"
data-linked-resource-type="attachment"
data-linked-resource-default-alias="Screenshot 2024-05-08 at 4.31.17 PM.png"
data-base-url="https://centerid.atlassian.net/wiki"
data-linked-resource-content-type="image/png"
data-linked-resource-container-id="882900994"
data-linked-resource-container-version="56"
data-media-id="cb6ed550-f1d0-4fe7-9385-385717b31bfe"
data-media-type="file" width="760"
alt="Screenshot 2024-05-08 at 4.31.17 PM.png" /></span>

Transactions create expense with `idMatchNumber`. Settled expenses
should have record entries AC29 that contains L2/3 data from merchants.
We then use `idMatchNumber` as the primary key for correlating the L2/3
data, and if there's multiple expenses that has the same
`idMatchNumber`, we use the fingerprint of the expenses for the best
match.

Level 3 data is available one day after settlement.

<span class="confluence-embedded-file-wrapper image-center-wrapper confluence-embedded-manual-size"><img src="images/900300811.png?width=760"
class="confluence-embedded-image image-center" loading="lazy"
data-image-src="images/900300811.png" data-height="129"
data-width="1144" data-unresolved-comment-count="0"
data-linked-resource-id="900300811" data-linked-resource-version="1"
data-linked-resource-type="attachment"
data-linked-resource-default-alias="Screenshot 2024-05-08 at 4.31.17 PM.png"
data-base-url="https://centerid.atlassian.net/wiki"
data-linked-resource-content-type="image/png"
data-linked-resource-container-id="882900994"
data-linked-resource-container-version="56"
data-media-id="cb6ed550-f1d0-4fe7-9385-385717b31bfe"
data-media-type="file" width="760"
alt="Screenshot 2024-05-08 at 4.31.17 PM.png" /></span>

#### Mapping of IRS required fields to existing data properties

The availability of data is highly dependent on the merchants. In some instances, the fidelity of product descriptions and taxes are not the same as in real-life receipts. This will be handled by the `Decision Model` to determine if the data contains all required fields by the IRS.

<table class="confluenceTable" data-table-width="1352"
data-layout="default"
data-local-id="1fc16059-e7ee-4f32-94ed-2ea2baf4d5db">
<tbody>
<tr class="header">
<th class="confluenceTh"><p>Required By</p></th>
<th class="confluenceTh"><p><strong>Field</strong></p></th>
<th class="confluenceTh"><p><strong>FUEL Type</strong></p></th>
<th class="confluenceTh"><p><strong>PRODUCTS Type</strong></p></th>
<th class="confluenceTh"><p><strong>SERVICES Type</strong></p></th>
<th class="confluenceTh"><p><strong>Airfare</strong></p></th>
<th class="confluenceTh"><p><strong>Vehicle Rental</strong></p></th>
</tr>
&#10;<tr class="odd">
<td class="confluenceTd"><p>IRS</p></td>
<td class="confluenceTd"><p>Date/time of transaction </p></td>
<td colspan="5" class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.dateTime</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>IRS</p></td>
<td class="confluenceTd"><p>Merchant Name</p></td>
<td colspan="5" class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.merchantData.name</p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>IRS</p></td>
<td class="confluenceTd"><p>Payment Method</p></td>
<td colspan="5" class="confluenceTd"
data-highlight-colour="#e3fcef"><p>derived</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>IRS</p></td>
<td class="confluenceTd"><p>Last 4 of CC</p></td>
<td colspan="5" class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.card.last4</p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>IRS</p></td>
<td class="confluenceTd"><p>Spender Name / <span
data-colorid="bg52otu2el">Cardholder in Figma</span></p></td>
<td colspan="5" class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.userFullName</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>IRS</p></td>
<td class="confluenceTd"><p>Merchant Address</p></td>
<td colspan="5" class="confluenceTd"
data-highlight-colour="#e3fcef"><p><code>merchantData.addressLine1, merchantData.city, merchantData.state, merchantData.zip</code></p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>Figma</p></td>
<td class="confluenceTd"><p>Merchant Logo</p></td>
<td colspan="5" class="confluenceTd"
data-highlight-colour="#ffffff"><p>Plaid API</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>IRS</p></td>
<td class="confluenceTd"><p>Total Tax Amount</p></td>
<td colspan="3" class="confluenceTd"
data-highlight-colour="#e3fcef"><p>could be derived from
acx.product.*description &amp; *.total</p></td>
<td class="confluenceTd" data-highlight-colour="#ffbdad"><p><span
data-colorid="udkdyogr81">external: undefined</span><br />
TMC: expense.fields.travel.booking.airfare.*.totalTaxes</p></td>
<td class="confluenceTd" data-highlight-colour="#ffbdad"><p><span
data-colorid="j6vx93xqm7">external: undefined</span><br />
TMC:<br />
bookingSource.spotnana.pnrInfo.pnrDetails.carPnr.carReservationDetails.carRateDetails.*<br />
”componentType": PUBLISHED_TOTAL_TAX</p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>IRS</p></td>
<td class="confluenceTd"><p>Discount</p></td>
<td class="confluenceTd"><p>unknown</p></td>
<td class="confluenceTd"><p>unknown</p></td>
<td class="confluenceTd"><p>unknown</p></td>
<td class="confluenceTd"><p>external: unknown</p>
<p>TMC: PNR ?</p></td>
<td class="confluenceTd"><p>external: unknown</p>
<p>TMC: PNR ?</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>IRS</p></td>
<td class="confluenceTd"><p>Total Amount</p></td>
<td colspan="5" class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.amount</p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>IRS</p></td>
<td class="confluenceTd"><p>Product Description</p></td>
<td colspan="3" class="confluenceTd"
data-highlight-colour="#e3fcef"><p>acx.product.*.description</p></td>
<td class="confluenceTd"
data-highlight-colour="#ffbdad"><p>acx.product.*.description /
BookingSource.level2.product.description</p>
<p><br />
usually one of<br />
MISC ADJUSTMENT<br />
OTHER MISCELLANEOUS TRANS<br />
AIRLINE FARE</p></td>
<td class="confluenceTd"
data-highlight-colour="#ffbdad"><p>acx.product.*.description /
BookingSource.level2.product.description</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>IRS</p></td>
<td class="confluenceTd"><p>Quantity</p></td>
<td colspan="3" class="confluenceTd"
data-highlight-colour="#e3fcef"><p>acx.product.*.quantity</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>IRS</p></td>
<td class="confluenceTd"><p>Unit Price</p></td>
<td colspan="3" class="confluenceTd"
data-highlight-colour="#e3fcef"><p>acx.product.*.total</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>IRS</p></td>
<td class="confluenceTd"><p>Line Item Total</p></td>
<td class="confluenceTd"><p>unknown</p></td>
<td class="confluenceTd"><p>unknown</p></td>
<td class="confluenceTd"><p>unknown</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>Figma</p></td>
<td class="confluenceTd"><p>Transaction #</p></td>
<td class="confluenceTd"><p>unknown</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>Figma</p></td>
<td class="confluenceTd"><p>Vehicle #</p></td>
<td class="confluenceTd"><p>unknown</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>Figma</p></td>
<td class="confluenceTd"><p>Tips</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
<td class="confluenceTd"><p>unknown</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>Figma</p></td>
<td class="confluenceTd"><p>Fees</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A</p></td>
<td class="confluenceTd"><p>unknown</p></td>
<td class="confluenceTd"><p>unknown</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A -
specific airfare fees</p></td>
<td class="confluenceTd" data-highlight-colour="#f4f5f7"><p>N/A -
specific rental fees</p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>Figma</p></td>
<td class="confluenceTd"><p>Currency</p></td>
<td colspan="5" class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.fields.originatingCurrency.name,
expense.fields.billingCurrency.name</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>PRD</p></td>
<td class="confluenceTd"><p>Ticket number</p></td>
<td colspan="3" rowspan="12" class="confluenceTd"
data-highlight-colour="#f4f5f7"><p>N/A</p></td>
<td class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.fields.travel.booking.airfare.*.ticketNumber</p></td>
<td rowspan="12" class="confluenceTd"
data-highlight-colour="#f4f5f7"><p>N/A</p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>PRD</p></td>
<td class="confluenceTd"><p>Booked on datetime</p></td>
<td class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.fields.travel.booking.airfare.*.issueDate</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>PRD</p></td>
<td class="confluenceTd"><p>Passenger name</p></td>
<td class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.fields.travel.booking.airfare.*.passengerName</p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>PRD</p></td>
<td class="confluenceTd"><p>Flight number</p></td>
<td class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.fields.travel.booking.airfare.*.flightLegs[*].flightNumber</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>PRD</p></td>
<td class="confluenceTd"><p>Cabin class</p></td>
<td class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.fields.travel.booking.airfare.*.flightLegs[*].serviceClassName</p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>PRD</p></td>
<td class="confluenceTd"><p>Departure datetime</p></td>
<td class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.fields.travel.booking.airfare.*.flightLegs[*].departureDate</p>
<p><br />
expense.fields.travel.booking.airfare.*.flightLegs[*].departureTime</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>PRD</p></td>
<td class="confluenceTd"><p>Departure airport</p></td>
<td class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.fields.travel.booking.airfare.*.flightLegs[*].originAirportName</p>
<p>expense.fields.travel.booking.airfare.*.flightLegs[*].originAirportCode<span
data-colorid="lkrev5slun"> </span></p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>PRD</p></td>
<td class="confluenceTd"><p>Arrival datetime</p></td>
<td class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.fields.travel.booking.airfare.*.flightLegs[*].arrivalDate<br />
</p>
<p>expense.fields.travel.booking.airfare.*.flightLegs[*].arrivalTime</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>PRD</p></td>
<td class="confluenceTd"><p>Arrival airport</p></td>
<td class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.fields.travel.booking.airfare.*.flightLegs[*].destinationAirportName</p>
<p>expense.fields.travel.booking.airfare.*.flightLegs[*].destinationAirportCode</p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>Figma</p></td>
<td class="confluenceTd"><p>Base Fare</p></td>
<td class="confluenceTd"><p><span data-colorid="e2x0pyhgma">external:
undefined</span><br />
TMC: expense.fields.travel.booking.airfare.*.totalFare - <span
data-colorid="g965oerxak">including surcharges</span></p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>Figma</p></td>
<td class="confluenceTd"><p>Carrier Surcharges</p></td>
<td class="confluenceTd"><p><span
data-colorid="mm0bejjggo">undefined</span></p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>Figma</p></td>
<td class="confluenceTd"><p>Air Trevellers Security Charge</p></td>
<td class="confluenceTd"><p><span
data-colorid="gv9i0v9z0i">undefined</span></p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>PRD</p></td>
<td class="confluenceTd"><p>Renter name</p></td>
<td colspan="4" rowspan="10" class="confluenceTd"
data-highlight-colour="#f4f5f7"><p>N/A</p></td>
<td class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.fields.travel.booking.vehicleRental.*.renterName</p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>PRD</p></td>
<td class="confluenceTd"><p>Rental agreement number</p></td>
<td class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.fields.travel.booking.vehicleRental.*.rentalAgreementNumber</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>PRD</p></td>
<td class="confluenceTd"><p>Car class / Rental car in Figma</p></td>
<td class="confluenceTd"
data-highlight-colour="#e3fcef"><p>expense.fields.travel.booking.vehicleRental.*.rentalClassName</p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>PRD</p></td>
<td class="confluenceTd"><p>Pick-up datetime</p></td>
<td class="confluenceTd" data-highlight-colour="#ffbdad"><p>external:
expense.fields.travel.booking.vehicleRental.*.checkoutDate<br />
<span data-colorid="c2eauqd9wf">no info on checkoutTime</span><br />
<br />
TMC:<br />
bookingSource.spotnana.pnrInfo.pnrDetails.carPnr.carReservationDetails.pickupDetails.pickupDateTime.iso8601</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>PRD</p></td>
<td class="confluenceTd"><p>Pick-up location</p></td>
<td class="confluenceTd" data-highlight-colour="#ffebe6"><p><span
data-colorid="oq8ms81o1s">external</span>:<br />
expense.fields.travel.booking.vehicleRental.*.rentalLocationCity</p>
<p><br />
expense.fields.travel.booking.vehicleRental.*.rentalLocationState<br />
<br />
expense.fields.travel.booking.vehicleRental.*.rentalLocationCountry<br />
</p>
<p><span data-colorid="gluy1z4pae">no info on address &amp; zip code -
might get it in plaid</span></p>
<p><br />
TMC:
bookingSource.spotnana.pnrInfo.pnrDetails.carPnr.carReservationDetails.pickupDetails.pickupLocation.*</p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>PRD</p></td>
<td class="confluenceTd"><p>Return datetime</p></td>
<td class="confluenceTd" data-highlight-colour="#ffbdad"><p><span
data-colorid="uwxa3fgpe5">external:</span>
expense.fields.travel.booking.vehicleRental.*.returnDate<br />
<span data-colorid="nw3fw37iq0">no info on returnTime</span></p>
<p>TMC:
bookingSource.spotnana.pnrInfo.pnrDetails.carPnr.carReservationDetails.dropOffDetails.dropOffDateTime.iso8601</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>PRD</p></td>
<td class="confluenceTd"><p>Return location</p></td>
<td class="confluenceTd" data-highlight-colour="#ffebe6"><p><span
data-colorid="rjaihedmin">external:
</span>expense.fields.travel.booking.vehicleRental.*.returnCity</p>
<p>expense.fields.travel.booking.vehicleRental.*.returnState</p>
<p>expense.fields.travel.booking.vehicleRental.*.returnCountry</p>
<p><span data-colorid="dowou8ogx0">no info on address &amp; zip code -
might get it in plaid</span></p>
<p>TMC:
bookingSource.spotnana.pnrInfo.pnrDetails.carPnr.carReservationDetails.dropOffDetails.dropOffLocation.*</p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>Figma</p></td>
<td class="confluenceTd"><p>Base rate</p></td>
<td class="confluenceTd" data-highlight-colour="#ffbdad"><p><span
data-colorid="b0b4sm7rxv"><span class="inline-comment-marker"
data-ref="77905b15-4ba0-4ede-b6c2-027431785d74">external:
expense.fields.travel.booking.vehicleRental.rentalRate (21026 out of
82515 have it &gt; 0)</span></span><br />
<span class="inline-comment-marker"
data-ref="77905b15-4ba0-4ede-b6c2-027431785d74">TMC:</span><br />
<span class="inline-comment-marker"
data-ref="77905b15-4ba0-4ede-b6c2-027431785d74">bookingSource.spotnana.pnrInfo.pnrDetails.carPnr.carReservationDetails.carRateDetails.*</span><br />
<span class="inline-comment-marker"
data-ref="77905b15-4ba0-4ede-b6c2-027431785d74">”componentType":
"APPROXIMATE_TOTAL_PRICE",</span></p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p>Figma</p></td>
<td class="confluenceTd"><p>Surcharge</p></td>
<td class="confluenceTd" data-highlight-colour="#ffffff"><p><span
data-colorid="ye7ifcs6pf"><span class="inline-comment-marker"
data-ref="d74e046a-56e0-44eb-b3c6-6f4dd03405a5">undefined</span></span></p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p>Figma</p></td>
<td class="confluenceTd"><p>Rental Period</p></td>
<td class="confluenceTd" data-highlight-colour="#ffffff"><p>can be
calculated based on pickup &amp; return dates</p></td>
</tr>
</tbody>
</table>

- Data model

<span class="expand-control-text">Level2
data types: airfare, forex, hotel, rail, rental</span>

    - type ILevel2Rental = {
        rentalRateIndicator: RentalRateIndicator;
        checkoutDate?: string;
        customerServiceNumber?: string;
        // Identifies special circumstances such as frequent renter
        programCode?: string;
        // YYMMDD
        rentalAgreementNumber?: string;
        rentalClassID?: string;
        // Where auto was rented
        rentalLocationCity?: string;
        // Country where the vehicle was rented
        rentalLocationCountry?: string;
        // Agency code, phone #, or address abbreviation used to identify the auto rental
        rentalLocationID?: string;
        // State or Province where auto was rented
        rentalLocationState?: string;
        rentalRate?: number;
        renterName?: string;
        returnCity?: string;
        returnCountry?: string;
        returnDate?: string;
        returnLocationID?: string;
        returnState?: string;
        totalMiles?: number;
      }

      type ILevel2Rail = {
        destinationStation?: string;
        fare?: number;
        numberOfAdults?: number;
        numberOfChildren?: number;
        originStation?: string;
        passengerName?: string;
        serviceClass?: string;
        serviceProvider?: string;
        ticketNumber?: string;
        travelAgencyCode?: string;
        travelAgencyName?: string;
        travelDate?: string;
      }

      type ILevel2Hotel = {
        arrivalDate?: string;
        customerServiceNumber?: string;
        departureDate?: string;
        folioName?: string;
        propertyPhoneNumber?: string;
        roomRate?: number;
        roomTax?: number;
      }

      type ILevel2Airfare = {
        customerCode?: string;
        finalDestinationCity?: string;
        flightLegs?: [{
          arrivalTime?: string;
          carrierCode?: string;
          departureTime?: string;
          destinationAirportCode?: string;
          fare?: number;
          fareBasisCode?: string;
          fee?: number;
          flightNumber?: string;
          originAirportCode?: string;
          serviceClassCode?: string;
          stopOverCode?: string;
          travelDate?: string;
        }];
        issueDate?: string;
        issuingCarrier?: string;
        passengerName?: string;
        ticketNumber?: string;
        totalFare?: number;
        totalFees?: number;
        totalTaxes?: number;
        travelAgencyCode?: string;
        travelAgencyName?: string;
      };

      type IForExDetails = {
        originatingCurrency: ICurrencyField;
        billingCurrency?: ICurrencyField;
        exchangeRate?: number;
      };

      type ICurrencyField = {
        amountRaw: number;
        // for compatibilty with forms, this is `name` but actually matches `ICIDCurrency.code`
        name: string;
        // should be amountRaw + crossBorderFee
        amountTotal?: number;
        crossBorderFee?: number;
        decimalSeparator?: string;
        // matches `ICIDCurrency.namePlural` or `IEnrichedForEx.*CurrencyName`
        namePlural?: string;
        symbol?: string;
        thousandsSeparator?: string;
      };

<span class="expand-control-text">Existing Receipt type</span>

    type Receipt {
      fileID: String!
      URI: String!
      type: String! // enum of `autogen`, `mileage`, `normal`*
      uploadDate: String
      lowResThumbURI: String
      medResThumbURI: String
      hdResThumbURI: String
    }

- type should be an enum

- perhaps we should project results from the confidence interval value
  here (cc’ing <a
  href="https://centerid.atlassian.net/wiki/people/62bccb9e174792b4ae09c3a0?ref=confluence"
  class="confluence-userlink user-mention"
  data-account-id="62bccb9e174792b4ae09c3a0" target="_blank"
  data-linked-resource-id="91291700" data-linked-resource-version="1"
  data-linked-resource-type="userinfo"
  data-base-url="https://centerid.atlassian.net/wiki">Nick Nesterov</a>
  )

<span class="expand-control-text">Existing Merchant type</span>

    type Merchant {
      ID: ID
      categoryCode: String
      logoUri: String // unused
      name: String
      rawName: String
    }

<span class="expand-control-text">Proposed EnrichedExpenseSummary</span>

    type EnrichedExpenseSummary = {
      orgID: string;
      userID: string;
      approvalCode: number;
      cardToken: string;
      controlNumber: number;
      idMatchNumber: string;
      internalTransactionNumber: string;
      last4: string;
      level2Data: ILevel2Data;
      postedDateTime: string;
      product: ISummaryProduct[];
      transactionDateTime: string;
      type: "Debit" | "Credit";
      ID: string;
      amountDue?: number;
      env?: string;
      firstName?: string;
      lastName?: string;
      location?: string;
      merchant?: string;
      orgID?: string;
      userID?: string;
      // lines above this already exists in IExpenseSummary which we don't store. Below are additional info
      type: forex | travel | products | fuel | services | compound
      // compound is when forex exists with other types combination
      expenseID: ID;
      createdDateTime: Date;
      updatedDateTime: Date;
      // derived:
      totalTaxAmount?: Number;
      tax?: []Tax;
      discounts?: []Discount
      isIRSCompliant: Bool
      reasons: []String
      events: []IActivityEvent
    };

<span class="expand-control-text">Existing Level2 Product Summary</span>

    type ISummaryProduct = {
      goodsOrServices: "Goods" | "Services";
      price: number;
      total: number;
      description?: string;
      quantity?: number;
      unitOfMeasure?: string;
    };

- Mongo Migration

  We have a list of protected organizations that are still using Elastic Search as its db for getting merchants. As of 5/13/2024, there are 50 organizations do not have feature flag `merchants.datasource.usemongo` enabled.

  We will treat enabling `merchants.datasource.usemongo` as a dependency for organizations to enable the smart receipts feature for simplicity. This flag is also a dependency for OOP Travel Details.

## Backend design

<span class="confluence-embedded-file-wrapper image-center-wrapper confluence-embedded-manual-size"><img src="images/design.jpg?width=760"
class="confluence-embedded-image image-center" loading="lazy"
data-image-src="images/design.jpg" data-height="129"
data-width="1144" data-unresolved-comment-count="0"
data-linked-resource-id="900300811" data-linked-resource-version="1"
data-linked-resource-type="attachment"
data-base-url="https://centerid.atlassian.net/wiki"
data-linked-resource-content-type="image/png"
data-linked-resource-container-id="882900994"
data-linked-resource-container-version="56"
data-media-id="cb6ed550-f1d0-4fe7-9385-385717b31bfe"
data-media-type="file" width="760"
alt="Architectural Design" /></span>

- continue with event-driven design where write-events on a new DynamoDB table called `EnrichedExpenseSummary` triggers `receipt` auto-generation if data is complete / has a confidence level above the threshold (starting at 100%)

  - DynamoDB is chosen for storage not only because of CRUD operations, but for better scanning and querying inherent in DynamoDB. There would be scenarios where ACX events will have multiple `idMatchNumber`, and deduplication would be needed. Travel and forex transactions do not have complete information until forms evaluation / matching/enriching are done. And it's assumed that `EnrichedExpenseSummary` of those types will have multiple writes during it's lifetime. (Devs should be wary of eventual consistency issues - travel-expense enrichment has triggers similar to ping-pong, so we've to be sure we're only going to update `EnrichedExpenseSummary` on terminal events, aside from covering reversals and amount adjustment events).
    Should we have outages or bugs where we need to regenerate receipts, we can easily get source data without re-download the AC29 files from `cid-credit-statements`, which is how we currently reprocess L2 enrichment when we need to recover data. The other benefit is that we can also siphon off DynamoDB documents to S3, where it can be processed in Athena, or other data reporting apps.
  - COR-1341 - task to instantiate a new DynamoDB table that stores `EnrichedExpenseSummary` (see Data Model section) that can be enriched
  - COR-1372 - `acx-scraper` only sends ExpenseSummary's related to travel and forex. It needs to send other expense summary from other types of transactions (fuel/products/services).

  - COR-1348 - after `expense-correlator` finds the expense the transaction is related to, it saves `EnrichedExpenseSummary` to DynamoDB

- merchant logo would be attached with the merchant field on the `expense-create` event
  - COR-1338 - copies of the logo will be stored in S3
  - COR-1339 - if no logo is found, we will query Plaid
  - note: latency and lambda timeouts will be an issue because expenses will not be created should there be an issue from getting the merchants, which would be very bad, need to queue the transaction enrichment so we aren't blocking
  - note: we should put cloudfront CDN in-front of the merchant data reads, don't want each call going to s3
  - note: need a versioning/cache busting strategy for the merchant data changing
- the `receipts` service will be arbiter whether the data available is IRS compliant or not.
  - COR-1352 - receipts service listens to `EnrichedExpenseSummary` table, and triggers receipt generate event, if applicable
  - if the transaction is `fuel`, `products`, or `service` (determined by MCC), we trigger the `Decision Model` that has a series of rules that would determine whether the details are IRS compliant
  - COR-1347- if the transaction has data on `forex` or `travel`, we just log that we receive it. The services `expenses`, `travel`, `forms` will enrich the expense to do more calculations (for forex), matching or enrichment (for travel). Those services will have to update the table `EnrichedExpenseSummary` so receipts can be triggered again.
  - COR-1346 - if it is IRS compliant, we create a receipt, store that on existing S3 buckets, and update the `EnrichedExpenseSummary` table.
  - COR-1349 - if data is not IRS compliant, we update `EnrichedExpenseSummary` to record reasons such as missing data
    - note: we need to figure out if ExpenseSummaries can be updated by CorPay, and if so, we'll need to do a diff
- feature flag considerations:
  - frontend:
    - release-receipt-viewer-enhancements - UX improvements to the display of receipts in the Center app
    - release-smart-receipts-toggle - a flag to show Smart Receipts toggle, which allows FMs to show autogenerated receipts
  - backend:
    - configure-smart-receipts-view - determines whether we filter smart receipts from the GET receipts end-point
    - configure-smart-receipts-confidence-target - confidence interval target for generating a receipt
- existing feature considerations:
  - COR-1351 - when a user removes a receipt, we'll need to filter it out as well
  - COR-1374 - the field `hasAutogeneratedReceipt` needs to be set false on the expense
  - COR-1374 - in the expense table found in the `Expense Hub`, `My Approvals`, and `Spend` pages in the frontend, there is an indicator that we need to show that an expense has an autogenerated receipt

### End-points

These will be used for testing & post-release support

- **GET /v3/expense/summary?transactionID={txnId}&expenseid={id}** - COR-1376 - an end-point for getting `EnrichedExpenseSummary`'s from DynamoDB for investigation purposes
- **PATCH /v3/expense/summary** - updates an `EnrichedExpenseSummary` document
- **POST /v3/receipts/generate** COR-1355 - an end-point for regenerating a receipt

  - query params should include a `dryRun` option, so we can see a diff
  - consider `EnrichedExpenseSummary` table to have previous record

- **PATCH /v3/utils/flag/{flag name}** - updates a feature flag in LaunchDarkly for so FMs can enable smart receipts

## Frontend Integration

- **UX improvements:**

  - Expense table - `Expense Hub` , `My Approvals` & `My Expense`
    pages

    - yellow auto-generated receipt indicator from Expense table

    - receipt preview is now on the right side panel

      - should account for smaller size. If screen size &lt;
        Npx, this panel should be centered

    - new icons (close button and receipt bin)

  - `Receipts` panel in the `Expense Details` page

    - darker background

    - the whole container is clickable

    - ellipsis menu replaced with separate buttons

      - if no receipt attached - receipt bin, missing receipt

      - if no receipt attached - receipt bin, add receipt,
        delete receipt and rotate

    - new icons - white outline with gray background

      - has hover text

    - rotate icon - disabled for autogenerated receipts. Backend
      must respond with a new type of `autogen`

    - receipt preview is now on the right side panel

    - yellow zoom controller is now yellow

  - Rewording for the “Delete Receipt” pop-up prompt

- **Usability improvement:**

  - short cuts -
    <a href="https://ui.shadcn.com/docs/components/carousel"
    class="external-link" data-card-appearance="inline"
    rel="nofollow">shadcn/ui carousel component</a>
    has this already, but we'll need to update the styling

    - arrow key functionality to flip receipts

    - make receipts scroll up and down when user scrolls (zooming
      currently on image receipts, pdfs work as expected)

  - smart zooming

- **Receipt Generation HTML → JPG:**

  - in `receipts` service

  - from <a
    href="https://centerid.atlassian.net/wiki/people/620308df5d18ad0072997cec?ref=confluence"
    class="confluence-userlink user-mention"
    data-account-id="620308df5d18ad0072997cec" target="_blank"
    data-linked-resource-id="131317" data-linked-resource-version="1"
    data-linked-resource-type="userinfo"
    data-base-url="https://centerid.atlassian.net/wiki">Tetiana Gordin</a>
    : pdf's can be generated from html in email-importer <a
    href="https://github.com/touchstone-id/core/blob/main/apps/email-importer/src/lib/ReceiptImage.ts"
    class="external-link" rel="nofollow">[code]</a>

  - logo will be enriched by `Plaid` API

  - if logo is not available, use default icons based on type

  - for testing purposes, we probably need to add notes confidence
    level/ decision model results

- **Receipt Admin UI:**

  - Adding toggle for Smart Receipt generation

- **GraphQL:**

  - data models might change based on BE updates

## Initial Thoughts on Design - 5/1

6 areas of focus:

1.  Backend grab of L2/L3 and store in db

    1.  separate table to store all receipts

        1.  currently only travel and forex expenses are extracted for
            L2 data and stored in expense object (as well as
            BookingSources if travel data exists)

    2.  Get L2/L3 from AC29 data from 2023 for testing

    3.  Possible option: store data in S3 (and can eventually feed into
        Athena)

2.  Service to grab logo, merchant table

    1.  We are building, but should sync with other team so they can
        consume it <a
        href="https://centerid.atlassian.net/wiki/people/62bccb9e174792b4ae09c3a0?ref=confluence"
        class="confluence-userlink user-mention"
        data-account-id="62bccb9e174792b4ae09c3a0" target="_blank"
        data-linked-resource-id="91291700" data-linked-resource-version="1"
        data-linked-resource-type="userinfo"
        data-base-url="https://centerid.atlassian.net/wiki">Nick Nesterov</a>

3.  Front end UI and API

    1.  FF question, see below

4.  receipt generation (HTML =&gt; jpg | pdf), store in S3

5.  No free data, need to set up Faker for testing based off real data,
    and testing in general

    1.  would be nice to scrape out existing receipts in prod and
        compare generated receipts from our end (we can try to use OCR
        for this, but would have to look at physical receipts and
        build/match them)

6.  Analytics and reporting - figuring out how many are non-compliant
    and possibly storing data

    1.  database table like Booking. Will have metadata around the L2
        data and extra attribute with array of reasons for
        non-compliance

    2.  Whatever the object of the extra attribute is, it should be
        easily query-able so that we can analyze and sort why receipts
        were non-compliant

## Open Questions

Product Questions:

1.  <span class="inline-comment-marker"
    ref="dac2381d-aa1e-49f9-ada7-df98dcb73349">From the Measuring
    Success section in the PRD, ie “Reduce time from swipe to GL” value
    stream-- do we have baseline data for these? Or does the dev team
    need to figure these out?</span>

2.  <span class="inline-comment-marker"
    ref="7ab7db9b-5e60-4be7-b902-403e04a51e3a">is create a plan for more
    L3 integrations out of scope?</span>

3.  Auto generate non-travel related receipts for the following merchant
    & MCC code combinations

    1.  Does this mean that any of these whitelisted combos will always
        give compliant data? Or does it mean we should fill in the
        blanks with acceptable data because they’re trusted combos?
        aka - should we still not generate a receipt if it’s missing key
        data

        1.  Answered - we should not generate if it is non-compliant.
            White-list is more of a guide

    2.  We may want to draw out a pipeline/flow diagram of how we want
        to evaluate receipts and determine confidence

4.  <span class="status-macro aui-lozenge aui-lozenge-success">ANSWERED</span>
    Will UI be on the same or different FF as smart receipt? For UI, it
    seems the FM will be able to toggle on smart receipts, where is the
    Figma for that? Also, will users all use the non-ellipse UI if they
    toggle it on?

    1.  Answered - We will have at least two FFs one for UI, and one for
        Smart Receipts (backend)

5.  <span class="inline-comment-marker"
    ref="9e2ec685-4469-4b13-b281-568cd97d2061">For misc travel expenses
    that has L2 data, what kind of receipt do we want to show them? For
    example, expenses with MCC can have L2 data, but the amount is below
    a threshold, making it a misc expense. Do we hide the receipt in
    this case, even though L2 is available? Do we show airfare vs
    regular? Or like luggage upgrade</span>

    1.  \*\*Check if exists in the PRD

6.  <span class="inline-comment-marker"
    ref="ed4db9c3-cf6b-461f-8bc4-0f84ea36588d">Analytics - measuring
    success</span>

    1.  <span class="inline-comment-marker"
        ref="ed4db9c3-cf6b-461f-8bc4-0f84ea36588d">how can we help or
        contribute to measuring KPIs like "Smart Receipts maps to the
        “Reduce time from swipe to GL” value stream"</span>

    2.  <span class="inline-comment-marker"
        ref="ed4db9c3-cf6b-461f-8bc4-0f84ea36588d">how should we
        structure reports to help with KPIs?</span>

7.  <span class="inline-comment-marker"
    ref="6bc20e9a-6d50-4926-ae4a-685d0bf2e141">Should we generate
    receipts for submitted / approved expenses ? </span>

8.  <span class="inline-comment-marker"
    ref="8bdc971e-0ebd-4ebe-8179-4608ed5dd330">We don’t have Figma
    design for UI toggle to enable/disable receipt
    autogeneration.</span>

9.  For non-US based companies, do we still want to provide receipts
    with itemization in US$. Do they have the same compliance
    requirements?

10. We don’t have merchant address for some of the merchants? Should we
    generate a receipt if only merchant name is available?

Internal Team Questions:

1.  What kind of other services CorPay can we leverage? (<a
    href="https://centerid.atlassian.net/wiki/people/6074dfed852e71006c5f35b8?ref=confluence"
    class="confluence-userlink user-mention"
    data-account-id="6074dfed852e71006c5f35b8" target="_blank"
    data-linked-resource-id="98709" data-linked-resource-version="1"
    data-linked-resource-type="userinfo"
    data-base-url="https://centerid.atlassian.net/wiki">Chris Petersen</a>
    mentioned there might be more info) / ask CAT team (answered -
    nothing at the moment, use all AC29 is currently giving us)

2.  Do we need to normalize data between Level2Data and Product data?
    (Currently we only store L2Data in Expense and BookingSources
    tables, but properties like taxes are present in both attributes).
    Someone should look into if taxes for travel exist in both L2 and
    Products objects <a
    href="https://centerid.atlassian.net/wiki/people/620308df5d18ad0072997cec?ref=confluence"
    class="confluence-userlink user-mention"
    data-account-id="620308df5d18ad0072997cec" target="_blank"
    data-linked-resource-id="131317" data-linked-resource-version="1"
    data-linked-resource-type="userinfo"
    data-base-url="https://centerid.atlassian.net/wiki">Tetiana Gordin</a>

3.  There’s different types of receipts that need more data and has
    different reqs for compliance. Example: gas and forex receipts.
    Needs research on where data is coming from <a
    href="https://centerid.atlassian.net/wiki/people/5f9b6e3558f2620072508965?ref=confluence"
    class="confluence-userlink user-mention"
    data-account-id="5f9b6e3558f2620072508965" target="_blank"
    data-linked-resource-id="98703" data-linked-resource-version="1"
    data-linked-resource-type="userinfo"
    data-base-url="https://centerid.atlassian.net/wiki">Clariz Mariano</a>

4.  We need to ensure that if FF for Smart Receipt is turned off, then
    auto-generated receipts will be excluded from the S3 get. But the
    shape of the Receipt object in the Expense object will not change,
    just need to add a new type: <a
    href="https://github.com/touchstone-id/core/blob/main/apps/rte-gateway/schema.graphql#L2123-L2131"
    class="external-link"
    rel="nofollow">https://github.com/touchstone-id/core/blob/main/apps/rte-gateway/schema.graphql#L2123-L2131</a>

5.  According to the diagram in the RFC, the L2 data extracted from the
    AC29 is either put into the expense object in expense-correlator or
    in expense service. Where does this actually happen and should we
    make a new service solely for AC29 extraction and receipt
    generation? Example to generate: <a
    href="https://github.com/touchstone-id/core/blob/main/apps/email-importer/src/lib/ReceiptImage.ts"
    class="external-link"
    rel="nofollow">https://github.com/touchstone-id/core/blob/main/apps/email-importer/src/lib/ReceiptImage.ts</a>
    <a
    href="https://centerid.atlassian.net/wiki/people/620308fc8df9a200718e385e?ref=confluence"
    class="confluence-userlink user-mention"
    data-account-id="620308fc8df9a200718e385e" target="_blank"
    data-linked-resource-id="131631" data-linked-resource-version="1"
    data-linked-resource-type="userinfo"
    data-base-url="https://centerid.atlassian.net/wiki">Kevin Tran</a>

6.  Met with Chris on 5/2, takeaways:

    1.  Prior research was done a year ago when this started:

        1.  <a
            href="https://centerid.atlassian.net/wiki/spaces/PM/pages/341639237/Receipt+Automation+Requirements?atlOrigin=eyJpIjoiNGY2YzYwYTcyZGRlNDY3Mjg1YjE5OTk4NDUzNDE1MGYiLCJwIjoiY29uZmx1ZW5jZS1jaGF0cy1pbnQifQ"
            data-card-appearance="inline"
            rel="nofollow">https://centerid.atlassian.net/wiki/spaces/PM/pages/341639237/Receipt+Automation+Requirements?atlOrigin=eyJpIjoiNGY2YzYwYTcyZGRlNDY3Mjg1YjE5OTk4NDUzNDE1MGYiLCJwIjoiY29uZmx1ZW5jZS1jaGF0cy1pbnQifQ</a>

        2.  <span class="confluence-jim-macro jira-issue"
            jira-key="CV3-21536">
            <a href="https://centerid.atlassian.net/browse/CV3-21536"
            class="jira-issue-key"><img
            src="https://centerid.atlassian.net/rest/api/2/universal_avatar/view/type/issuetype/avatar/10316?size=medium"
            class="icon" />CV3-21536</a> - <span class="summary">Store
            all level2 / ac29 events</span>
            <span class="aui-lozenge aui-lozenge-subtle aui-lozenge-complete jira-macro-single-issue-export-pdf">To
            Do</span> </span>

    2.  We need to account for some odd scenarios, especially with
        travel - <span class="confluence-jim-macro jira-issue resolved"
        jira-key="FS-217">
        <a href="https://centerid.atlassian.net/browse/FS-217"
        class="jira-issue-key"><img
        src="https://centerid.atlassian.net/rest/api/2/universal_avatar/view/type/issuetype/avatar/10303?size=medium"
        class="icon" />FS-217</a> - <span class="summary">H-326 -
        Discrepancy in United Airlines Fees on Spotnana</span>
        <span class="aui-lozenge aui-lozenge-subtle aui-lozenge-success jira-macro-single-issue-export-pdf">Done</span>
        </span>

        1.  Summary is user had one single card swipe, but three
            transactions showed up. One for the seat (that included
            taxes) and two more for seat upgrades/changes

            1.  The sales tax was not mentioned in the product array and
                just lumped together. This will be a pain point for us
                as it’s non-compliant if we can’t determine tax

        2.  Chris suggested we look closer into merchants and the data
            they provide as it seems that each individual merchant needs
            to be processed separately, covering them with certain rules

7.  Met with CAT team on 5/2, takeaways:

    1.  CAT team has already implemented their own, new way of
        harvesting AC29 data. There is a lot of useful data for receipts
        that was not previously extracted. They have a table called
        `AcxEvents` we could follow or leverage, but currently we don’t
        have access to their AWS account

    2.  They have a few things still planned in the backlog, including
        handling for off-cases like accounts and rebates, which
        “accidentally” come through and then doesn’t match with AC29, so
        expense-verifier or customer complains when there’s a
        discrepancy

    3.  Core expenses isn’t using any of CAT’s utilities to map
        expenses, but there is overlap of work it seems like. They are
        thinking of eventually offering an API that, given expenses
        data, they can return receipt info with confidence score of how
        accurate it is compared to the AC29

    4.  Reiterated that sales tax will be a major pain point for
        compliance. It is not reliably listed out or separated,
        sometimes tax is included in the total amount but not the
        `product` attribute, sometimes it’s listed as a separate amount.

        1.  <span class="inline-comment-marker"
            ref="e26f2ffa-946d-464f-adf7-d4bfbb2840be">Corpay’s template
            shows that they can have sales tax listed as a separate
            item, but it seems we’re (Center) not paying them enough to
            provide more detailed information (they have a tier
            subscription it seems)</span>

    5.  If we do this without collaborating with CAT, our first steps
        will be to enhance the acx-scraper to get more data, then
        modifying expense-correlator to store the data in our place of
        choosing

8.  Vehicle \# and Transaction \# in the Figma are not IRS compliance
    required, are these nice to have or needed for the generated
    receipts?

9.  When does merchant data come in? Can we utilize that flow to store
    and retrieve logos? <a
    href="https://centerid.atlassian.net/wiki/people/620308fc8df9a200718e385e?ref=confluence"
    class="confluence-userlink user-mention"
    data-account-id="620308fc8df9a200718e385e" target="_blank"
    data-linked-resource-id="131631" data-linked-resource-version="1"
    data-linked-resource-type="userinfo"
    data-base-url="https://centerid.atlassian.net/wiki">Kevin Tran</a>

10. Discussion point for greater team: Pros and Cons about separation of
    data? What should we do with non-compliant receipts?

    1.  Embed all data into expense, and add indexed attribute
        (isIRSCompliant) or something similar so we can query and grab
        data where applicable

    2.  Store receipt JSON data into separate S3 directory or DB table.
        Parse and analyze data via lambda/endpoint or even Athena? We
        can keep both so we can compare

11. <span colorid="sev6hvbamr">Do we need 3 FF? </span>  
    1 - For FE updates, will be removed after the feature released  
    2 - For BE changes, will be removed after the feature released  
    3 - BE, that’s responsible for FM toggling flag that
    enables/disables feature on org level

12. What image format should we generate?

13. update expense to have autogen receipt prop - receipt attached/not

14. update get receipt - don't return autogen if FF disabled

15. s3 bucket original vs autogen. Should we separate them?

16. call to plaid - save logo in S3, what about merchant address? what
    if company changes their logo?

17. create table schema + required API calls

Questions for CorPay:

1.  On the pdf attached, the first page has a Home Depot transaction
    (`04HJ60TCKV`) that contains product codes, instead of
    descriptions.

    - Do you have product codes for those? Is there a way to make
      those descriptions higher fidelity?

    - One of the items have a discount, but AC29 record does not
      indicate it. Is there a way to get that information?

2.  On page 2 of the pdf, there’s an Amazon transaction (`04HJ6K5X8G`)
    that combines the price and the tax. Is there a way to separate
    them?

3.  On page 3, there’s a forex transaction for a car rental in Japan
    (**04HJ67NJHN**). We received the forex l2 data, but not car rental.
    Is there a way to get that information? Or is that highly dependent
    on the vendors?

4.  Is there detailed tax information for airfare and car rental?

5.  Do we get pickup and drop-off times for car rentals?

6.  Would you be able to send the UPC (universal product code) of the
    goods and services we get from L2?

7.  Does Corpay have an end-point where we can fetch information 1
    transaction, say keyed off by the transaction ID (ex: `04HJ60TCKV`)?

8.  does AC29 provide the spender card’s account currency?

## Related Documents/Prior Meetings

<table class="confluenceTable" data-table-width="760"
data-layout="default"
data-local-id="5e7120d9-8d06-4c7c-94b0-4fad2f9a7fcd">
<tbody>
<tr class="header">
<th class="confluenceTh"></th>
<th class="confluenceTh"><p><strong>Notes:</strong></p></th>
</tr>
&#10;<tr class="odd">
<td class="confluenceTd"><p><a
href="https://centerid.atlassian.net/wiki/spaces/PM/pages/341639237/Receipt+Automation+Requirements"
data-linked-resource-id="341639237" data-linked-resource-version="16"
data-linked-resource-type="page">Receipt Automation
Requirements</a></p></td>
<td class="confluenceTd"><p><a
href="https://centerid.atlassian.net/wiki/people/6074dfed852e71006c5f35b8?ref=confluence"
class="confluence-userlink user-mention"
data-account-id="6074dfed852e71006c5f35b8" target="_blank"
data-linked-resource-id="98709" data-linked-resource-version="1"
data-linked-resource-type="userinfo"
data-base-url="https://centerid.atlassian.net/wiki">Chris Petersen</a>
's recommendation was to look into retail services that manage this sort
of stuff. There are back-channel APIs to get this info, whether from a
broker or through a specific retailer’s vendor relations</p>
<ul>
<li><p>Amazon vendor - distributes taxes per item, and not in 1
line</p></li>
<li><p>feed AC29 - we pay for travel</p></li>
<li><p>alcohol tax - not specified</p></li>
</ul></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p><a
href="https://centerid.atlassian.net/wiki/spaces/PM/pages/327975044"
data-linked-resource-id="327975044" data-linked-resource-version="3"
data-linked-resource-type="page">Receipt Automation - COMDATA Meeting
(3/28/2023)</a></p></td>
<td class="confluenceTd"><p>Product meeting with CorPay regarding data
sources</p>
<ul>
<li><p>L3 data in webhook/API format would be a future item (not
currently on the roadmap), therefore available data at the moment comes
from AC29</p></li>
</ul></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p><a
href="https://centerid.atlassian.net/wiki/spaces/tsidcloud/pages/13631885/Expense+Consistency+Check?preview=/13631885/14778380/Comdata%20AC%20Data%20Layout%20-%20AC18-29%20AC19-30%20AC24-31_AC41.xls"
data-card-appearance="inline"
rel="nofollow">https://centerid.atlassian.net/wiki/spaces/tsidcloud/pages/13631885/Expense+Consistency+Check?preview=/13631885/14778380/Comdata%20AC%20Data%20Layout%20-%20AC18-29%20AC19-30%20AC24-31_AC41.xls</a></p></td>
<td class="confluenceTd"><p>Contains AC29 specs</p></td>
</tr>
<tr class="even">
<td class="confluenceTd"><p><a
href="https://ctrid-my.sharepoint.com/:x:/r/personal/clariz_mariano_getcenter_com/_layouts/15/Doc.aspx?sourcedoc=%7BA0456C46-DB4A-4D0E-96A6-10E90DC10547%7D&amp;file=fuel.xlsx&amp;action=default&amp;mobileredirect=true&amp;DefaultItemOpen=1&amp;login_hint=clariz.mariano%40getcenter.com&amp;ct=1715015450685&amp;wdOrigin=OFFICECOM-WEB.MAIN.REC&amp;cid=c47506a9-13fb-42ed-9b9c-13b28fbd32b6&amp;wdPreviousSessionSrc=HarmonyWeb&amp;wdPreviousSession=5467481e-063a-4ece-a2f2-3bf0b0fdbad5"
class="external-link" rel="nofollow">Prod Data Sample: fuel</a></p></td>
<td class="confluenceTd"><p>Contains scraped AC29 files from fuel
merchants</p></td>
</tr>
<tr class="odd">
<td class="confluenceTd"><p><a
href="https://ctrid-my.sharepoint.com/:w:/r/personal/clariz_mariano_getcenter_com/_layouts/15/Doc.aspx?sourcedoc=%7BEC21D143-79F7-4951-939A-0F9999B61225%7D&amp;file=Document.docx&amp;action=default&amp;mobileredirect=true&amp;DefaultItemOpen=1&amp;login_hint=clariz.mariano%40getcenter.com&amp;ct=1715015610883&amp;wdOrigin=OFFICECOM-WEB.MAIN.REC&amp;cid=0ab67e7a-b8de-4303-b2e1-670e4e6ba0bd&amp;wdPreviousSessionSrc=HarmonyWeb&amp;wdPreviousSession=5467481e-063a-4ece-a2f2-3bf0b0fdbad5"
class="external-link" rel="nofollow">Prod Data Sample: products and
subscription</a></p></td>
<td class="confluenceTd"><p>Contains scraped data for some whitelisted
merchants</p></td>
</tr>
</tbody>
</table>

### Spotnana Airfare and Vehicle Rental Invoice Samples

<a href="files/894664724.pdf">Example 1</a>
<a href="files/891617281.pdf">Example 2</a>

airfare expenseID - d1e2de0e-24b9-4519-9d77-b36e0f15c2b6 - base rate +
taxes, no fees/surcharges  
rental expenseID - <span class="inline-comment-marker"
ref="e59f4aaf-98e4-45d5-897b-59cabd2edb9b">c51acc00-8c9a-4e83-a01e-25e952399538</span> -
fare + taxes, no fees/surcharges

- <span class="inline-comment-marker"
  ref="f56a86b7-d655-4446-92c0-0ae550c21cb6">in rental expenseID
  above, we found that Corpay sent bad data back, where the city seems
  to have a phone number instead of the city, and location has
  city/state. We saw it in Mongo and verified it from the raw webhook
  data that came in </span><a
  href="https://us-west-2.console.aws.amazon.com/cloudwatch/home?region=us-west-2#logsV2:logs-insights$3FqueryDetail$3D~(end~&#39;2024-04-06T06*3a59*3a59.000Z~start~&#39;2024-04-05T07*3a00*3a00.000Z~timeType~&#39;ABSOLUTE~tz~&#39;LOCAL~editorString~&#39;fields*20*40timestamp*2c*20*40message*2c*20*40logStream*2c*20*40log*0a*7c*20filter*20*40message*20like*20*2704HJ60N907*27*0a*7c*20sort*20*40timestamp*20desc*0a*7c*20limit*201000~queryId~&#39;4f58eb569453183-6e1ba857-4514be6-d84712a-40c16cfb33112d3b22faccf8~source~(~&#39;*2faws*2flambda*2ftransactions-v3-0-prod~&#39;*2faws*2flambda*2facxscraper-v3-0-prod))"
  class="external-link" rel="nofollow">logs</a>

- analyzing 1100 random expenses from March - April 2024, we found
  that 454 of them had similar issues:

  - merchantData.city contained website, like
    <a href="http://amzn.com/bill" class="external-link"
    rel="nofollow">amzn.com/bill</a> ,
    <a href="http://MSBILL.INFO" class="external-link"
    rel="nofollow">MSBILL.INFO</a>

  - merchantData.city contained phone numbers i.e

    - 8005928996 for uber

    - 877-850-1977 - starbucks

    - 8559731040 - doordash

  - merchantData.city: null (129) - often all address props are
    null, used for different merchants including
    <a href="http://Amazon.com" class="external-link"
    rel="nofollow">Amazon.com</a>, uber…

### _level2.product.description_ can provide taxes paid for Products and Services. However, when querying L2 BookingSource DB for taxes and fees, we get the following results:

{type: 'airfare', sourceName:"level2",  "level2.product.description":
/tax/i}  
0  
{type: 'vehicleRental', sourceName:"level2", 
"level2.product.description": /tax/i}  
261 out of 82038 total and 91 / 18769 in 2024  
{type: 'airfare', sourceName:"level2",  "level2.product.description":
/fee/i}  
0  
{type: 'vehicleRental', sourceName:"level2", 
"level2.product.description": /fee/i}  
95 out of 82038 total and 24 / 18769 in 2024

### Some of the airlines can be queried to get detailed payment information including fare, taxes and fees:

i.e. <a href="https://www.aa.com/your-receipts/" class="external-link"
data-card-appearance="inline"
rel="nofollow">https://www.aa.com/your-receipts/</a> that calls to POST
<a href="https://www.aa.com/your-receipts/api/ticketreceipt"
class="external-link"
rel="nofollow">https://www.aa.com/your-receipts/api/ticketreceipt</a>
with body:

    {"ticketNumber": "", "lastName": ""}

The response has detailed information on payment, but the way it’s
categorized differs from Figma.

                "fareTaxesFees": {
                    "baseFareAmount": "228.84",
                    "baseFareCurrencyCode": "USD",
                    "totalFareAmount": "276.20",
                    "taxFareAmount": "47.36",
                    "taxes": [
                        {
                            "taxCodeSequenceId": "1",
                            "taxCode": "US1",
                            "taxDescription": "TAX",
                            "taxAmount": "17.16",
                            "taxCurrencyCode": "USD"
                        },
                        {
                            "taxCodeSequenceId": "2",
                            "taxCode": "AY",
                            "taxDescription": "SECURITY SERVICE FEE",
                            "taxAmount": "11.20",
                            "taxCurrencyCode": "USD"
                        },
                        {
                            "taxCodeSequenceId": "3",
                            "taxCode": "XF",
                            "taxDescription": "SYS GEN PFC (MIA)",
                            "taxAmount": "4.50",
                            "taxCurrencyCode": "USD"
                        },
                        {
                            "taxCodeSequenceId": "4",
                            "taxCode": "XF",
                            "taxDescription": "SYS GEN PFC (MSP)",
                            "taxAmount": "4.50",
                            "taxCurrencyCode": "USD"
                        },
                        {
                            "taxCodeSequenceId": "5",
                            "taxCode": "ZP",
                            "taxDescription": "U.S. SEGMENT TAX",
                            "taxAmount": "10.00",
                            "taxCurrencyCode": "USD"
                        }
                    ]
                },

However, other airlines, like Delta, don’t provide such data and may
only send detailed info to the spender’s email - <a
href="https://www.delta.com/us/en/need-help/support-other-information"
class="external-link" rel="nofollow">here</a>  
The same applies to Vehicle Rentals as well.
