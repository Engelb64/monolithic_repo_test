import _ from "lodash";

import { ApiResponse, type IUserExternal } from "@core/common";
import { Mocks } from "@core/test-utils";

export class MockServiceRequest extends Mocks.ServiceRequest {
  private static defaultResponses: Record<string, (...oneOrMoreProps) => unknown> = {
    "/v3.0/{userID}/authorizer": (request: MockServiceRequest): unknown => {
      const { userID } = request.pathParams;
      const user = Users.getByID(userID);

      if (user) return user;
      else throw ApiResponse.notFound();
    },
    "/v3.0/ssoinfo/{email}/private": (): unknown => ({
      // @ts-expect-error TS2532
      ID: Users.allUsers[0].ID,
      // @ts-expect-error TS2532
      orgID: Users.allUsers[0].orgID,
      firstName: "user",
      lastName: "user",
    }),
    "/v3.0/private": (): unknown => ({
      // @ts-expect-error TS2532
      ID: Users.allUsers[0].ID,
      // @ts-expect-error TS2532
      orgID: Users.allUsers[0].orgID,
      firstName: "user",
      lastName: "user",
      loginRestricted: false,
    }),
  };

  private static mockResponses = _.cloneDeep(MockServiceRequest.defaultResponses);

  async send(): Promise<any> {
    const mockResponseFunk = await Promise.resolve(
      MockServiceRequest.mockResponses[this.resourcePath],
    );
    if (_.isFunction(mockResponseFunk)) {
      return mockResponseFunk(this);
    }
  }

  public static setMockResponse(
    resourcePath: keyof typeof MockServiceRequest.defaultResponses,
    responseFunc: (request: MockServiceRequest) => unknown,
  ): void {
    MockServiceRequest.mockResponses[resourcePath] = responseFunc;
    // @ts-expect-error TS2345
    responseFunc(null);
    const result2 = MockServiceRequest.mockResponses[resourcePath]!(null);
    console.log(result2);
  }

  public static resetMockResponse(
    resourcePath: keyof typeof MockServiceRequest.defaultResponses,
  ): void {
    MockServiceRequest.mockResponses[resourcePath] =
      MockServiceRequest.defaultResponses[resourcePath]!;
  }

  public static resetAllMocks(): void {
    MockServiceRequest.mockResponses = _.cloneDeep(this.defaultResponses);
  }
}

export class Users {
  static allUsers = [
    {
      ID: "0fewfj",
      loginID: "0fewfj@v3test.domain",
      emailAddress: "0fewfj@v3test.domain",
      orgID: "testOrgID",
      firstName: "John",
      lastName: "Doe",
    },
  ];

  static getByID(userID: string) {
    const foundUser = _.find(Users.allUsers, (user) => {
      return user.ID === userID;
    });
    return (foundUser as IUserExternal) ?? null;
  }
}

export class CognitoMock {
  adminCreateUser(params) {
    return {
      promise: function (): any {
        if (_.get(params, "Username").toLowerCase() === "duplicate@domain.domain") {
          throw {
            statusCode: 400,
            code: "user_exists",
          };
        }
        return {};
      },
    };
  }

  adminSetUserPassword() {
    return {
      promise: function (): any {
        return {};
      },
    };
  }

  adminInitiateAuth(params) {
    return {
      promise: function (): any {
        if (params.AuthParameters.PASSWORD === "invalid password") {
          throw {
            message: "Incorrect username or password.",
            code: "NotAuthorizedException",
            time: "Wed May 18 2022 14:20:29 GMT-0700 (Pacific Daylight Time)",
            requestId: "dc024848-681d-4e87-b389-d8ad83f45937",
            statusCode: 400,
            retryable: false,
            retryDelay: 48.17704650591092,
          };
        }
        return {
          // All these tokens are expired and should not be a security issue
          ChallengeParameters: {},
          AuthenticationResult: {
            AccessToken:
              "eyJraWQiOiJyN3VMa3BkaWEzN3N6S1NWZkpjcFpLdnN3Z1wvWFh2UEt3WHBEbkN5K3FDST0iLCJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJhOTE4NGVhMC1lYTNmLTQ5ODAtYjAyYS00OGEzOWM4OGVlOTAiLCJpc3MiOiJodHRwczpcL1wvY29nbml0by1pZHAudXMtd2VzdC0yLmFtYXpvbmF3cy5jb21cL3VzLXdlc3QtMl8wN0NMdGZrYW0iLCJjbGllbnRfaWQiOiIydDhnNGFtbWgwcDFyYmxnZ2FmM205MGt0MCIsIm9yaWdpbl9qdGkiOiIyNDY4YjE1NS0wNGRhLTQzNWEtYjA5Zi1hYWFlZDZjNTM0NjEiLCJldmVudF9pZCI6IjAxNWE5NzcwLTAyYWUtNGE0NC04MGI2LWEwNWVhZmUzNWEyMiIsInRva2VuX3VzZSI6ImFjY2VzcyIsInNjb3BlIjoiYXdzLmNvZ25pdG8uc2lnbmluLnVzZXIuYWRtaW4iLCJhdXRoX3RpbWUiOjE2ODkyMDkyNDgsImV4cCI6MTY4OTIxMjg0OCwiaWF0IjoxNjg5MjA5MjQ4LCJqdGkiOiI0NGJlZDBhOC0zOTQwLTQzNzMtOWU5Zi0xZDNkYjkxOTc0ZWUiLCJ1c2VybmFtZSI6ImE5MTg0ZWEwLWVhM2YtNDk4MC1iMDJhLTQ4YTM5Yzg4ZWU5MCJ9.qTPysEO4Vc1hOuGZDFCAaSLxn0wr92JHsLSbZ9MZvO3N3BaU4K6FR6-x_fF6HykfjMRVhiPAvpAoVNLJHCo4uZnCl2Cm4ckfVhFURgPBcGSbLlUvndBIzOCIN1S6sRX7pzjQ1WLAKNoHwZWEoSVzniADYc_IBQmrdOfgq2PIpxmr4VXXmdCvdlWRNMESgqXTUJFkRyJ0qniaX4i4YcKXdFN-FXfN2N5XdIn7WebGV_TdwVvrINqQNcvosLiqFfuYQhkYzl63CjxKwdAmO9XA2tBxl0jDp8YJEMXqPyrSZjmnnr5CiTWeM5gbS0BRVtcCvsavH4kzieVhIBp-AVHm6A",
            ExpiresIn: 3600,
            TokenType: "Bearer",
            RefreshToken:
              "eyJjdHkiOiJKV1QiLCJlbmMiOiJBMjU2R0NNIiwiYWxnIjoiUlNBLU9BRVAifQ.g4IzBNaVklJbVNH9DxJBAXqRWpc804it28dxsM",
            IdToken:
              "eyJraWQiOiJoOUJFbndmTWJheVhjTHlVcis4eE1pTGRZd09iRmZUWGVITXJLM2ticlA0PSIsImFsZyI6IlJTMjU2In0.eyJzdWIiOiJhOTE4NGVhMC1lYTNmLTQ5ODAtYjAyYS00OGEzOWM4OGVlOTAiLCJpc3MiOiJodHRwczpcL1wvY29nbml0by1pZHAudXMtd2VzdC0yLmFtYXpvbmF3cy5jb21cL3VzLXdlc3QtMl8wN0NMdGZrYW0iLCJjb2duaXRvOnVzZXJuYW1lIjoiYTkxODRlYTAtZWEzZi00OTgwLWIwMmEtNDhhMzljODhlZTkwIiwiY3VzdG9tOnVzZXJpZCI6IjYwMTc2ZjFlYzUyZjllMDA2YWY0NDhhZSIsIm9yaWdpbl9qdGkiOiI4ZGM2MTg0MC1mNjZiLTRkZmQtODNkZS1kNjZjMTUzODc5N2UiLCJhdWQiOiIydDhnNGFtbWgwcDFyYmxnZ2FmM205MGt0MCIsImV2ZW50X2lkIjoiZjRkNWFmYzUtMTBiNi00ZWExLTg0MmQtOGM4OGJkMTY3YzEyIiwidG9rZW5fdXNlIjoiaWQiLCJhdXRoX3RpbWUiOjE2Nzc4MDg1ODAsIm5hbWUiOiJNYW5hZ2VyLCBGaW5hbmNlIiwiY3VzdG9tOm9yZ2lkIjoiMjgwNTA1MjEtZTY4Yy00YzM2LWIxZDMtMzllNTI1M2QyMGIxIiwiZXhwIjoxNjc3ODA5NzEzLCJpYXQiOjE2Nzc4MDk0MTMsImp0aSI6Ijc3MDUyNjNmLTM3YzMtNGU3YS1iY2JhLWE5ZmY2OWQ4OTVlOCIsImVtYWlsIjoiamFzb25ydWxlc0BnZXRjZW50ZXIuY29tIn0.HdCT3Ef1QAAyERkbyWbBmcOR3S0l6vBei3sOKC87K6IJlEfbMOgOkbkJEaytisIxYRbhNSzLsgtr-MPUiicIZIPZl8eOzUzgTkAqwFOl2eUSe2LzNp-5BJ7brhKjNv69atUvzBy7xPs5TYlevFi7QVK28CIY6zKjmSmmUDN4ZQeSixKJ3SRKv0EAnt_hjluNwr2F4EkJYdN-lLmwYqUcra2IyZd5i4WJejTC-uHxJqReVN-qR8Zn-Cy5CCGf1VsmDKVuEBAyUBZ4UPemztk1eRpAougc0T-09xzf7xvGGsDuebU-rPrnpzHzxcWgJ6tpO9qB4nJjYe_09-la6vf4zg",
          },
        };
      },
    };
  }

  adminUpdateUserAttributes() {
    return {
      promise: async function (): Promise<any> {
        return Promise.resolve({});
      },
    };
  }

  adminRespondToAuthChallenge() {
    return {
      promise: async function (): Promise<any> {
        return Promise.resolve({
          AuthenticationResult: {
            IdToken: "new_access_token",
            ExpiresIn: "",
            RefreshToken: "",
            TokenType: "",
          },
        });
      },
    };
  }

  adminGetUser() {
    return {
      promise: async function () {
        return Promise.resolve({
          UserAttributes: [
            {
              Name: "custom:orgid",
              Value: "6102e2b6-e4e6-4651-809a-38d528d0df87",
            },
            {
              Name: "custom:userid",
              // @ts-expect-error TS2532
              Value: Users.allUsers[0].ID,
            },
          ],
        });
      },
    };
  }
}
