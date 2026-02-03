import { ApolloLink, Observable } from "apollo-link";
import moment from "moment";

export class OperationQueuing {
  constructor() {
    this.queuedRequests = [];
    this.subscriptions = {};
  }

  enqueueRequest = (request) => {
    const requestCopy = { ...request };

    requestCopy.observable =
      requestCopy.observable ||
      new Observable((observer) => {
        this.queuedRequests.push(requestCopy);

        if (requestCopy.subscriber === undefined) {
          requestCopy.subscriber = {};
        }

        requestCopy.subscriber.next = requestCopy.next || observer.next.bind(observer);
        requestCopy.subscriber.error = requestCopy.error || observer.error.bind(observer);
        requestCopy.subscriber.complete = requestCopy.complete || observer.complete.bind(observer);
      });

    return requestCopy.observable;
  };

  consumeQueue = () => {
    this.queuedRequests.forEach((request) => {
      const key = request.operation.toKey();
      this.subscriptions[key] = request.forward(request.operation).subscribe(request.subscriber);

      return () => {
        this.subscriptions[key].unsubscribe();
      };
    });

    this.queuedRequests = [];
  };
}

export class TokenRefreshLink extends ApolloLink {
  constructor(params) {
    super();

    this.accessTokenField = params?.accessTokenField || "access_token";
    this.fetching = false;
    this.isTokenValidOrUndefined = params.isTokenValidOrUndefined;
    this.fetchAccessToken = params.fetchAccessToken;
    this.handleFetch = params.handleFetch;
    this.handleError =
      typeof params.handleError === "function" ? params.handleError : (err) => console.error(err);

    this.queue = new OperationQueuing();
  }

  request(operation, forward) {
    if (typeof forward !== "function") {
      throw new Error(
        "[Token Refresh Link]: Token Refresh Link is non-terminating link and should not be the last in the composed chain",
      );
    }
    // If token does not exists, which could means that this is a not registered
    // user request, or if it is does not expired -- act as always
    if (this.isTokenValidOrUndefined()) {
      return forward(operation);
    }

    if (!this.fetching) {
      void this.fetchToken();
    }

    return this.queue.enqueueRequest({
      operation,
      forward,
    });
  }

  async fetchToken() {
    try {
      this.fetching = false;
      const response = await this.fetchAccessToken();
      const bodyText = (await response?.text()) ?? "";

      let body;
      try {
        body = JSON.parse(bodyText);
      } catch (err) {
        const parseError = err;
        parseError.response = response;
        parseError.statusCode = response.status;
        parseError.bodyText = bodyText;
        throw parseError;
      }

      if (response.status >= 300) {
        const error = new Error(`Response not successful: Received status code ${response.status}`);

        error.response = response;
        error.statusCode = response.status;
        error.result = body;

        throw error;
      }

      body.expires_on = moment.utc().add(body.expires_in, "seconds").format();

      await this.handleFetch(body);

      this.fetching = false;
      this.queue.consumeQueue();
    } catch (err) {
      this.handleError(err);
    }
  }
}
