export const buildDefinition = () => ({
  Comment: "Expense Service Bulk Action Step Function",
  StartAt: "Wait",
  States: {
    Wait: {
      Type: "Wait",
      Next: "Map",
      SecondsPath: "$.waitDurationSeconds",
    },
    Map: {
      Type: "Map",
      ItemsPath: "$.entityPayload",
      ItemSelector: {
        "updateEntityLambdaArn.$": "$.lambdas.updateEntityLambdaArn",
        "unlockSemaphoreLambdaArn.$": "$.lambdas.unlockSemaphoreLambdaArn",
        updatePayload: {
          "pathParams.$": "$$.Map.Item.Value.pathParams",
          "queryParams.$": "$$.Map.Item.Value.queryParams",
          "requestBody.$": "$$.Map.Item.Value.requestBody",
          "httpMethod.$": "$.lambdaPayload.httpMethod",
          "resourcePath.$": "$.lambdaPayload.resourcePath",
          "context.$": "$.lambdaPayload.context",
          "Execution.$": "$$.Execution",
          "State.$": "$$.State",
          "StateMachine.$": "$$.StateMachine",
        },
      },
      MaxConcurrency: 20,
      ResultPath: "$.results",
      ItemProcessor: {
        ProcessorConfig: {
          Mode: "INLINE",
        },
        StartAt: "Update Entity",
        States: {
          "Update Entity": {
            Type: "Task",
            Resource: "arn:aws:states:::lambda:invoke",
            Parameters: {
              "Payload.$": "$.updatePayload",
              "FunctionName.$": "$.updateEntityLambdaArn",
            },
            ResultSelector: {
              "statusCode.$": "$.Payload.statusCode",
            },
            ResultPath: "$.updateEntityResult",
            Retry: [
              {
                ErrorEquals: [
                  "Lambda.ServiceException",
                  "Lambda.AWSLambdaException",
                  "Lambda.SdkClientException",
                  "Lambda.TooManyRequestsException",
                ],
                IntervalSeconds: 2,
                MaxAttempts: 6,
                BackoffRate: 2,
              },
            ],
            Next: "Check If 200",
            Catch: [
              {
                ErrorEquals: [
                  "Lambda.ServiceException",
                  "Lambda.AWSLambdaException",
                  "Lambda.SdkClientException",
                  "Lambda.TooManyRequestsException",
                ],
                Next: "Unlock Semaphore",
              },
            ],
          },
          "Check If 200": {
            Type: "Choice",
            Choices: [
              {
                And: [
                  {
                    Variable: "$.updateEntityResult.statusCode",
                    NumericGreaterThanEquals: 200,
                  },
                  {
                    Variable: "$.updateEntityResult.statusCode",
                    NumericLessThan: 300,
                  },
                ],
                Next: "Return Success",
              },
            ],
            Default: "Return Failure",
          },
          "Return Success": {
            Type: "Pass",
            Result: "SUCCESS",
            ResultPath: "$.result",
            Next: "Return Check Result",
          },
          "Return Failure": {
            Type: "Pass",
            Result: "FAILED",
            ResultPath: "$.result",
            Next: "Return Check Result",
          },
          "Return Check Result": {
            Type: "Pass",
            Parameters: {
              "entityID.$": "$.updatePayload.pathParams.expenseID",
              "status.$": "$.result",
              "unlockSemaphoreLambdaArn.$": "$.unlockSemaphoreLambdaArn",
              "context.$": "$.updatePayload.context",
            },
            Next: "Unlock Semaphore",
          },
          "Unlock Semaphore": {
            Type: "Task",
            Resource: "arn:aws:states:::lambda:invoke",
            Parameters: {
              Payload: {
                "entityID.$": "$.entityID",
                action: "UNLOCK",
                "context.$": "$.context",
                "Execution.$": "$$.Execution",
                "State.$": "$$.State",
                "StateMachine.$": "$$.StateMachine",
              },
              "FunctionName.$": "$.unlockSemaphoreLambdaArn",
            },
            ResultSelector: {},
            ResultPath: null,
            Retry: [
              {
                ErrorEquals: [
                  "Lambda.ServiceException",
                  "Lambda.AWSLambdaException",
                  "Lambda.SdkClientException",
                  "Lambda.TooManyRequestsException",
                ],
                IntervalSeconds: 2,
                MaxAttempts: 6,
                BackoffRate: 2,
              },
            ],
            Catch: [
              {
                ErrorEquals: ["States.ALL"],
                ResultPath: null,
                Next: "Format Unlock Failure Output",
              },
            ],
            Next: "Format Unlock Success Output",
          },
          "Format Unlock Success Output": {
            Type: "Pass",
            InputPath: "$",
            Parameters: {
              "entityID.$": "$.entityID",
              "status.$": "$.status",
            },
            ResultPath: "$",
            End: true,
          },
          "Format Unlock Failure Output": {
            Type: "Pass",
            InputPath: "$",
            Parameters: {
              "entityID.$": "$.entityID",
              status: "PROCESSED_UNLOCK_FAILURE",
            },
            ResultPath: "$",
            End: true,
          },
        },
      },
      Next: "Update BulkActionInfo",
    },
    "Update BulkActionInfo": {
      Type: "Task",
      Resource: "arn:aws:states:::lambda:invoke",
      OutputPath: "$",
      Parameters: {
        Payload: {
          "ID.$": "$.bulkActionInfoRecord.ID",
          "orgID.$": "$.bulkActionInfoRecord.orgID",
          "userID.$": "$.bulkActionInfoRecord.userID",
          status: "COMPLETED",
          "entities.$": "$.results",
          "Execution.$": "$$.Execution",
          "State.$": "$$.State",
          "StateMachine.$": "$$.StateMachine",
        },
        "FunctionName.$": "$.lambdas.updateBulkActionInfoLambdaArn",
      },
      Retry: [
        {
          ErrorEquals: [
            "Lambda.ServiceException",
            "Lambda.AWSLambdaException",
            "Lambda.SdkClientException",
            "Lambda.TooManyRequestsException",
          ],
          IntervalSeconds: 2,
          MaxAttempts: 6,
          BackoffRate: 2,
        },
      ],
      End: true,
    },
  },
});
