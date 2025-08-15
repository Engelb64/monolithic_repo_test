import { arePropsEqual } from "../arePropsEqual";

describe("arePropsEqual", () => {
  it("should return true", () => {
    const prevProps = {
      firstProps: true,
      secondProps: true,
    };
    const nextProps = {
      firstProps: true,
      secondProps: true,
    };

    expect(arePropsEqual(prevProps, nextProps)).toBe(true);
  });

  it("should return false", () => {
    const prevProps = {
      firstProps: true,
      secondProps: true,
    };
    const nextProps = {
      firstProps: true,
      secondProps: false,
    };

    expect(arePropsEqual(prevProps, nextProps)).toBe(false);
  });

  it("should return true if isPageVisible = false", () => {
    const prevProps = {
      firstProps: true,
      secondProps: true,
    };
    const nextProps = {
      firstProps: true,
      secondProps: false,
      isPageVisible: false,
    };

    expect(arePropsEqual(prevProps, nextProps)).toBe(true);
  });

  it("should return false if isPageVisible = true", () => {
    const prevProps = {
      firstProps: true,
      secondProps: true,
    };
    const nextProps = {
      firstProps: true,
      secondProps: false,
      isPageVisible: true,
    };

    expect(arePropsEqual(prevProps, nextProps)).toBe(false);
  });

  it("should return false if isPageVisible = undefined", () => {
    const prevProps = {
      firstProps: true,
      secondProps: true,
    };
    const nextProps = {
      firstProps: true,
      secondProps: false,
    };

    expect(arePropsEqual(prevProps, nextProps)).toBe(false);
  });

  it("should return false if isPageVisible = null", () => {
    const prevProps = {
      firstProps: true,
      secondProps: true,
    };
    const nextProps = {
      firstProps: true,
      secondProps: false,
      isPageVisible: null,
    };

    expect(arePropsEqual(prevProps, nextProps)).toBe(false);
  });
});
