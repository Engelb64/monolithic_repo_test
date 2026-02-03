import type { IContext } from "@core/common";

export type TMockSNSMessage = { message: string; subject?: string };
export type TMockSNSMessageCache = Record<string, TMockSNSMessage[]>;

/** @deprecated Move this to packages/sns or better yet, replace with aws-v3 SNS mock library */
export class SNS {
  createPlatformEndpoint(_params: unknown, done: (err: unknown, result: object) => void) {
    const result = {
      EndpointArn: "MOCK_ENDPOINT_ARN",
    };

    done(null, result);
  }

  getEndpointAttributes(
    params: { EndpointArn: string },
    done: (err: unknown, result: object) => void,
  ) {
    const result = {
      Attributes: {
        Token: params.EndpointArn,
        Enabled: true,
      },
    };

    done(null, result);
  }

  publish(_params: unknown, done?: () => void) {
    if (done) {
      done();
    } else {
      return {
        promise: () => Promise.resolve(),
      };
    }
  }

  setEndpointAttributes(_params: unknown, done: () => void) {
    done();
  }

  /** Helper method that mostly wraps some type checking to retrieve messages from IsolatedMockSNS (see below) */
  public static getMessages(ctx: IContext, topicName: string): TMockSNSMessage[] {
    return ctx.params!.MockSNSMessageCache![topicName];
  }
}

/**
 * A generator function that returns a simple SNS mock that allows publishing messages, and then reading
 * the values of published messages from ctx.params.MockSNSMessageCache or SNS.getMessages().
 *
 * @deprecated This is better than what we've had, but needs to be replaced.
 */
export function createMockSNS(ctx: IContext): typeof SNS {
  const messageCache: TMockSNSMessageCache = {};
  ctx.params!.MockSNSMessageCache = messageCache;

  class IsolatedMockSNS extends SNS {
    public publish(
      params: { Message: string; Subject: string; TargetArn: string },
      done?: () => void,
    ) {
      const topic = params.TargetArn.split(":").pop()!;
      let messages = messageCache[topic];
      if (!messages) {
        messages = [];
        messageCache[topic] = messages;
      }
      messages.push({
        subject: params.Subject,
        message: params.Message,
      });
      if (done) {
        done();
      } else {
        return {
          promise: () => Promise.resolve(),
        };
      }
    }
  }
  return IsolatedMockSNS;
}
