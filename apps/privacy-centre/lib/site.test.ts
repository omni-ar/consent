import { describe, expect, it } from "vitest";
import { localePath } from "./site";

describe("localePath", () => {
  it("maps the same page between languages", () => {
    expect(localePath("en", "/")).toBe("/");
    expect(localePath("hi", "/")).toBe("/hi");
    expect(localePath("en", "/requests/RQ-2611-0042")).toBe(
      "/requests/RQ-2611-0042",
    );
    expect(localePath("hi", "/requests/RQ-2611-0042")).toBe(
      "/hi/requests/RQ-2611-0042",
    );
  });
});
