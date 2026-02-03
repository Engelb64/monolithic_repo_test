export type Handler = {
  handle(carCode: string): string;
  setNext(handler: Handler): Handler;
};

export default abstract class AbstractHandler implements Handler {
  private nextHandler?: Handler;

  public setNext(handler: Handler): Handler {
    this.nextHandler = handler;
    return handler;
  }

  public handle(carCode: string): any {
    if (this.nextHandler) {
      return this.nextHandler.handle(carCode);
    }
    return null;
  }
}
