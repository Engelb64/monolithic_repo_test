import { expect } from "vitest";

import type { AxiosResponse, IContext, IPaginatedResponse } from "@core/common";
import { Validators } from "@core/service";
import type { OpenAPIDefinitionKey } from "@core/service/src/classes/Validators";

import type { IHTTPResponse, ILambdaErrorBody, ITypedHTTPResponse } from "./Types";

/**
 * Helper methods to wrap multiple calls to expect() to save code in unit tests.
 */
export class Expect {
  /**
   * Wrapper around expect().to.exist that also asserts in order to prevent
   * typescript from unnecessarily flagging values as 'is possibly undefined'
   * because the compiler doesn't recognize that certain expect() checks should
   * make this assertion.
   *
   * This helper exists mostly to avoid unnecessary and potentially confusing
   * application of constructs like dozens of `thing!.property` present in some
   * of our tests.
   */
  public static exists<T>(
    value: T | undefined | null,
    message?: string,
  ): asserts value is NonNullable<T> {
    expect(value, message).to.exist;
  }

  public static httpResponse(
    response: unknown,
    statusCode: number,
    err?: unknown,
  ): asserts response is NonNullable<IHTTPResponse> {
    expect(err).to.not.exist;
    Expect.exists(response);
    expect((response as IHTTPResponse).statusCode).to.exist;
    expect((response as IHTTPResponse).statusCode).to.equal(statusCode);
  }

  public static axiosResponse(
    response: unknown,
    status: number,
    err?: unknown,
  ): asserts response is NonNullable<AxiosResponse> {
    expect(err).to.not.exist;
    Expect.exists(response);
    expect((response as AxiosResponse).status).to.exist;
    expect((response as AxiosResponse).status).to.equal(status);
  }

  public static httpSuccess<T = unknown>(
    response: unknown,
    err?: unknown,
  ): asserts response is NonNullable<ITypedHTTPResponse<NonNullable<T>>> {
    Expect.httpResponse(response, 200, err);
    expect(response.body).to.exist;
  }

  public static axiosSuccess<T = unknown>(
    response: unknown,
    err?: unknown,
  ): asserts response is NonNullable<AxiosResponse<NonNullable<T>>> {
    Expect.axiosResponse(response, 200, err);
    expect(response.data).to.exist;
  }

  public static httpInvalidRequest(
    response: unknown,
    expectedErrorMessage?: string | RegExp,
  ): asserts response is NonNullable<IHTTPResponse> {
    Expect.httpResponse(response, 400);

    if (expectedErrorMessage) {
      expect(response.body).to.exist;
      if (expectedErrorMessage instanceof RegExp) {
        expect((response.body as ILambdaErrorBody).errorMessage).to.match(expectedErrorMessage);
      } else {
        expect((response.body as ILambdaErrorBody).errorMessage).to.equal(expectedErrorMessage);
      }
    }
  }

  public static httpNoContent(
    response: unknown,
    err?: unknown,
  ): asserts response is NonNullable<IHTTPResponse<undefined>> {
    Expect.httpResponse(response, 204, err);
    expect(response.body).to.not.exist;
  }

  public static axiosNoContent(
    response: unknown,
    err?: unknown,
  ): asserts response is NonNullable<AxiosResponse<undefined>> {
    Expect.axiosResponse(response, 204, err);
    expect(response.data).to.be.empty;
  }

  public static httpForbidden(
    response: unknown,
    err?: unknown,
  ): asserts response is NonNullable<IHTTPResponse> {
    Expect.httpResponse(response, 403, err);
  }

  public static httpNotFound(response: unknown): asserts response is NonNullable<IHTTPResponse> {
    Expect.httpResponse(response, 404);
  }

  public static httpResourceCreated(
    response: unknown,
    err?: unknown,
  ): asserts response is NonNullable<ITypedHTTPResponse<Record<string, unknown>>> {
    Expect.httpResponse(response, 200, err); // yes, we use 200 not 201
    Expect.exists(response.body);
    const body = response.body as Record<string, unknown>;
    expect(body.ID).to.exist;
    expect(body.uri).to.exist;
  }

  public static paginatedResponse<T = unknown>(
    response: IHTTPResponse<IPaginatedResponse<T>> | undefined,
  ): asserts response is NonNullable<ITypedHTTPResponse<IPaginatedResponse<T>>> {
    Expect.httpResponse(response, 200);
    Expect.exists(response.body);
    expect(response.body.items.length).to.exist;
    expect(response.body.pagination).to.exist;
    expect(response.body.pagination.pages).to.exist;
    expect(response.body.pagination.limit).to.exist;
    expect(response.body.pagination.totalItems).to.exist;
  }

  public static arrayResponse<T = unknown>(
    response: IHTTPResponse | undefined,
  ): asserts response is NonNullable<ITypedHTTPResponse<NonNullable<T>[]>> {
    Expect.exists(response);
    expect(response.statusCode).to.equal(200);
    expect(Array.isArray(response.body)).to.be.true;
    expect((response.body as unknown[]).length).to.exist;
  }

  /** @deprecated This method exists to support tests that haven't been updated to async/await */
  public static httpResource(response: IHTTPResponse | undefined, err: unknown, body: unknown) {
    expect(err).to.not.exist;
    Expect.exists(response);
    expect(response.statusCode).to.equal(200);
    expect(body).to.exist;
    expect(typeof body === "object").to.be.true;
  }

  public static validSchema<T = unknown, U extends object = object>(
    body: T,
    definitions: U,
    className?: OpenAPIDefinitionKey<U>,
  ): asserts body is NonNullable<T> {
    Expect.exists(body);
    const errors = Validators.SchemaValidator.validate(body, definitions, className);
    // Uncomment to debug
    // if (errors[0]) console.error(errors);
    expect(errors).to.be.empty;
  }

  public static validContextSchema<T = unknown>(
    body: T,
    ctx: IContext,
    className: string,
  ): asserts body is NonNullable<T> {
    Expect.validSchema(body, ctx.params?.OpenAPI.definitions, className);
  }
}
