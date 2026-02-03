import cuid from "cuid";
import * as _ from "lodash";

/** @deprecated Merge with ../MockSQSClient */
export class SQS {
  static instance: SQS; // singleton

  _q: any[];
  _inFlight: any[];

  /**
   * Original implementation used a singleton, which isn't compatible with parallel test execution.
   * TODO: Remove (or change default to false) once tests have been fixed to be compatible with non-singleton mode.
   */
  constructor(options?: { useSingleton?: boolean }) {
    if (options?.useSingleton === false) {
      this._q = [];
      this._inFlight = [];
    } else {
      this._q = SQS.instance?._q || [];
      this._inFlight = SQS.instance?._inFlight || [];
      if (!SQS.instance) {
        SQS.instance = this;
      }
    }
  }

  getInFlight(handle: string): any {
    const index = _.findIndex(
      this._inFlight,
      (entry: { msg: any; receiptHandle: string }): boolean => {
        return handle == entry.receiptHandle;
      },
    );
    if (index >= 0) {
      // excise it
      const msg = this._inFlight.splice(index, 1);
      return msg;
    } else {
      return null;
    }
  }

  // debug interface
  queueLength(): number {
    return this._q.length;
  }

  // export interface SendMessageParams {
  //	QueueUrl?: string;
  //	MessageBody: string;
  //	DelaySeconds?: number;
  //	MessageAttributes?: { [name: string]: MessageAttribute; }
  // }
  sendMessage(params: any, done: any) {
    if (typeof params.MessageBody !== "string") {
      const msg = "MessageBody must be a string";
      if (done) {
        return done(msg);
      }

      return {
        promise: Promise.reject(msg),
      };
    }

    this._q.unshift(params.MessageBody);
    if (done) {
      setTimeout(() => {
        done(null, { MessageID: "someID" });
      }, 100);
    } else {
      return {
        promise: () => Promise.resolve({ MessageID: "someID" }),
      };
    }
  }

  // export interface ReceiveMessageParams {
  //	QueueUrl: string;
  //	MaxNumberOfMessages?: number;
  //	VisibilityTimeout?: number;
  //	AttributeNames?: string[];
  //	MessageAttributeNames?: string[];
  //	WaitTimeSeconds?: number;
  //}
  receiveMessage(params: any, callback: (arg0: null, arg1: { Messages: any[] }) => void) {
    const messages: any[] = [];

    let handle: string;
    const queueLength = this._q.length;
    if (queueLength > 0) {
      for (let i = 0; i < queueLength; i++) {
        const msg = this._q.pop();
        handle = String(Date.now());

        // keep track in case delete never arrives
        this._inFlight.unshift({ receiptHandle: handle, msg });

        // synthesize to match aws protocol
        const sqsMessage = {
          MessageId: cuid(),
          ReceiptHandle: handle,
          MD5OfBody: "",
          Body: msg,
          Attributes: {},
          MD5OfMessageAttributes: "",
          MessageAttributes: {},
        };
        messages.push(sqsMessage);
      }
    } else {
      console.log("queue empty...");
    }

    setTimeout(() => {
      // always callback
      callback(null, { Messages: messages });
      if (handle) {
        // restore if visibility timeout expires and not deleted (specified in s)
        const timeout = _.get(params, "VisibilityTimeout", 300) * 1000;
        setTimeout(() => {
          // move it back to the main queue if not deleted
          const stale = this.getInFlight(handle);
          if (stale) {
            // restore
            this._q.push(stale);
          }
        }, timeout);
      }
    }, 100);
  }

  deleteMessage(params: { QueueUrl: string; ReceiptHandle: string }, callback: any) {
    if (this._inFlight.length > 0) {
      const index = _.findIndex(
        this._inFlight,
        (entry: { msg: any; receiptHandle: string }): boolean => {
          return params.ReceiptHandle == entry.receiptHandle;
        },
      );
      if (index >= 0) {
        // excise it
        const msg = this._inFlight.splice(index, 1);
        callback(null, msg);
      } else {
        throw new Error("MockSQS: attempt to delete message that does not exist");
      }
    } else {
      callback("queue empty");
    }
  }
}
