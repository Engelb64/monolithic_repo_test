# Data Flow

This is an INCOMPLETE [Mermaid diagram](https://mermaid.js.org/intro/) of how data and events flow through our system.
_Some day we might might be able to generate this from pulumi config. Until then, if you have knowledge/time please fill
out any missing sections._

Unfortunately, the visualization of this graph is extremely busy and difficult to parse. However, the text format
should provide a good overview of how event data flows between the various services, SNS, SQS, etc.

```mermaid
graph LR;

    subgraph External

        external:corpay((CorPay))
        external:dwolla((Dwolla))
        external:spotnana((Spotnana))

    end

    subgraph SQS

        sqs:processor-xaction[[cid-$ENV-processor-xaction-e427e-8942-4485.fifo]]
        sqs:processor-card[[cid-$ENV-processor-card-e427e-8942-4485.fifo]]

        sqs:level2-data-processor[[level2-data-processor.fifo]]

    end

    subgraph SNS

        sns:expense-acx-verification{{expense-acx-verification-$ENV}}

        sns:card-transaction{{card-transaction-$ENV}}
        sns:card-change{{card-change-$ENV}}

        sns:card-transaction-declined{{card-transaction-declined-$ENV}}

        subgraph sns:eventbus:*

            subgraph sns:eventbus:card-*
                sns:eventbus:card-addCard{{card-addCard}}
            end
            subgraph sns:eventbus:booking-*
                sns:eventbus:booking-updated{{booking-updated}}
                sns:eventbus:booking-created{{booking-created}}
            end
            subgraph sns:eventbus:expense-*
                sns:eventbus:expense-adjustAmount{{expense-adjustAmount}}
                sns:eventbus:expense-batch{{expense-batch}}
                sns:eventbus:expense-create{{expense-created}}
                sns:eventbus:expense-delete{{expense-delete}}
                sns:eventbus:expense-level2datamatched{{expense-level2datamatched}}
                sns:eventbus:expense-settle{{expense-settle}}
                sns:eventbus:expense-update{{expense-update}}
            end
            subgraph sns:eventbus:organization-*
                sns:eventbus:organization-upsert{{organization-upsert}}
            end
            subgraph sns:eventbus:user-*
                sns:eventbus:user-patch{{user-patch}}
                sns:eventbus:user-update{{user-update}}

                sns:eventbus:user-cardOrderingStatus{{user-cardOrderingStatus}}
            end

        end

    end

    subgraph EventBridge

        %% TBD fill in the rest: https://us-west-2.console.aws.amazon.com/events/home?region=us-west-2#/rules

        eventbridge:acxscraper-CloudWatchEvent["acxscraper-v3-0-$ENV-CloudWatchEvent-1F419OPNWF6TP"]

        %% only prod is active
        eventbridge:CheckStuckCards["CheckStuckCards-prod"]

        %% only prod is active
        eventbridge:DailyReimbursementBatchEventBridg["dwolla-v3-0-prod-DailyReimbursementBatchEventBridg-1B3Z7JK49M37M"]

        eventbridge:SpotnanaOrgTripSyncEventBridgeEvent["travel-v3-0-$ENV-SpotnanaOrgTripSyncEventBridgeEvent"]
        eventbridge:SpotnanaOrgTravelPoliciesSyncEvent["travel-v3-0-$ENV-SpotnanaOrgTravelPoliciesSyncEvent"]
        eventbridge:BookingMetricsEventBridgeEvent["travel-v3-0-$ENV-BookingMetricsEventBridgeEvent"]

    end

    subgraph trigger["Data Triggers"]

        subgraph trigger:s3[s3]

            s3:cid-credit-statements:ac29[\cid-credit-statements:ac29/]
            s3:cid-credit-statements:pdf[\cid-credit-statements:pdf/]

        end

        subgraph trigger:eventbus[eventbus]


            eventbus:booking-created[(booking-created)]
            eventbus:booking-updated[(booking-updated)]

            eventbus:card-addCard[(card-addCard)]
            eventbus:card-issueCard[(card-issueCard)]
            eventbus:card-replaceDamagedCard[(card-replaceDamagedCard)]
            eventbus:card-replaceExpiredCard[(card-replaceExpiredCard)]
            eventbus:card-replaceLostOrStolenCard[(card-replaceLostOrStolenCard)]
            eventbus:card-updateCardStatus[(card-updateCardStatus)]
            eventbus:card-updateProfile[(card-updateProfile)]

            eventbus:user-cardOrderingStatus[(user-cardOrderingStatus)]

            %% These need to be filled out in more detail
            eventbus:expense-*[(expense-*)]
            eventbus:organization-*[(organization-*)]

        end

        subgraph trigger:mongodb[mongodb]

            mongodb:expenses[(Expense)]

        end

    end

    subgraph Services

        subgraph service:lambda["Lambda"]

            acx-scraper
                s3:cid-credit-statements:ac29 --> acx-scraper
                s3:cid-credit-statements:pdf --> acx-scraper
                eventbridge:acxscraper-CloudWatchEvent --> acx-scraper
                acx-scraper --> sns:expense-acx-verification
                acx-scraper --> sqs:level2-data-processor
            analytics
            auth
            card-programs
            cards
                eventbridge:CheckStuckCards --> cards
                sns:card-change -.-> cards
                sns:card-transaction -.-> cards
                sns:eventbus:organization-upsert -.-> cards
                sns:eventbus:user-patch -.-> cards
                sns:eventbus:user-update -.-> cards
                cards --> external:corpay
                cards --> eventbus:card-addCard
                cards --> eventbus:card-issueCard
                cards --> eventbus:card-replaceDamagedCard
                cards --> eventbus:card-replaceExpiredCard
                cards --> eventbus:card-replaceLostOrStolenCard
                cards --> eventbus:card-updateCardStatus
                cards --> eventbus:card-updateProfile
                cards --> eventbus:user-cardOrderingStatus
            comdata-asset-fetcher
            communication-preferences
            cost-centers
            decline-alerts
                sns:card-transaction-declined -.-> decline-alerts
            diagnostic-pack
            directory
            dwolla
                eventbridge:DailyReimbursementBatchEventBridg --> dwolla
            email-importer
            emails
            erp-connectors
            event-bus-trigger
                trigger:eventbus --> event-bus-trigger
                event-bus-trigger --> sns:eventbus:*
            expense-correlator
                sqs:level2-data-processor --> expense-correlator
                expense-correlator --> eventbus:expense-*
            expense-verifier
                sns:expense-acx-verification -.-> expense-verifier
            expenses
                expenses --> eventbus:expense-*
                mongodb:expenses --> expenses
                sns:card-transaction -.-> expenses
                sns:card-change -.-> expenses
                sns:eventbus:booking-updated -.-> expenses
                sns:eventbus:booking-created -.-> expenses
                sns:eventbus:expense-level2datamatched -.-> expenses
            flags
            forms
            general-ledgers
            image-converter
            insights-view-configurator
            jobs
            log-filter
            master-funding-account
            merchants
            notifications
            oauth
            organizations
            policies
            receipts
            receipts-data-processor
            reports
            sandboxes
            sftp
            spender-agent
            transactions
                transactions --> sqs:processor-xaction
                transactions --> sqs:processor-card
                external:corpay --> transactions
                transactions --x |configured but unused| sns:card-transaction
                transactions --x |configured but unused| sns:card-change
            travel
                eventbridge:BookingMetricsEventBridgeEvent --> travel
                eventbridge:SpotnanaOrgTravelPoliciesSyncEvent --> travel
                eventbridge:SpotnanaOrgTripSyncEventBridgeEvent --> travel
                sns:eventbus:expense-adjustAmount -.-> travel
                sns:eventbus:expense-batch -.-> travel
                sns:eventbus:expense-create -.-> travel
                sns:eventbus:expense-delete -.-> travel
                sns:eventbus:expense-level2datamatched -.-> travel
                sns:eventbus:expense-settle -.-> travel
                sns:eventbus:expense-update -.-> travel
                travel --> eventbus:booking-created
                travel --> eventbus:booking-updated
                travel <--> external:spotnana
            users
            utils
                utils -- "re-publish from DLQ" --> sns:card-transaction

        end

        subgraph service:k8s["Kubernetes"]

            cards-sync
            credit-queue-consumer:Transaction
                sqs:processor-xaction --> credit-queue-consumer:Transaction
                credit-queue-consumer:Transaction --> sns:card-transaction-declined
                credit-queue-consumer:Transaction --> sns:card-transaction
            credit-queue-consumer:Card
                sqs:processor-card --> credit-queue-consumer:Card
                credit-queue-consumer:Card --> sns:card-change
            global-policy-run
            importer
            reporter
            tools

        end

    end

    external:corpay --> s3:cid-credit-statements:ac29
    external:corpay --> s3:cid-credit-statements:pdf

```
