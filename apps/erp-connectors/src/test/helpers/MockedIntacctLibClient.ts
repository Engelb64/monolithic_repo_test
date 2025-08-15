export class MockedIntacctLibClient {
  executed(_request: unknown) {
    throw new Error("Some unexpected error");
  }

  execute() {
    throw new Error("use vi.spyOn to mock this method");
  }
}
