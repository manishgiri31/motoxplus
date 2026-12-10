import { describe, it, expect } from "vitest";
import { amountInWordsINR } from "./amount-in-words";

describe("amountInWordsINR", () => {
  it("formats zero", () => {
    expect(amountInWordsINR(0)).toBe("INR Zero Only");
  });

  it("formats exact rupee amounts in Indian numbering", () => {
    expect(amountInWordsINR(3647)).toBe("INR Three Thousand Six Hundred Forty-Seven Only");
    expect(amountInWordsINR(100000)).toBe("INR One Lakh Only");
    expect(amountInWordsINR(1234567)).toBe(
      "INR Twelve Lakh Thirty-Four Thousand Five Hundred Sixty-Seven Only"
    );
    expect(amountInWordsINR(10000000)).toBe("INR One Crore Only");
  });

  it("formats amounts with paise", () => {
    expect(amountInWordsINR(3647.5)).toBe(
      "INR Three Thousand Six Hundred Forty-Seven and Fifty Paise Only"
    );
    expect(amountInWordsINR(100.05)).toBe("INR One Hundred and Five Paise Only");
  });
});
