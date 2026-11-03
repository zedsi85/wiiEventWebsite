import { describe, expect, it } from "vitest";
import { amountInWordsSentence, amountToFrenchWords, integerToFrenchWords } from "@/server/modules/finance/amount-in-words";
import { columnsFromKeys, csvField, csvFilename, toCsv } from "@/server/modules/finance/csv";

describe("integerToFrenchWords", () => {
  const cases: [number, string][] = [
    [0, "zéro"], [1, "un"], [10, "dix"], [16, "seize"], [17, "dix-sept"], [20, "vingt"], [21, "vingt et un"], [22, "vingt-deux"],
    [31, "trente et un"], [61, "soixante et un"], [70, "soixante-dix"], [71, "soixante et onze"], [72, "soixante-douze"], [79, "soixante-dix-neuf"],
    [80, "quatre-vingts"], [81, "quatre-vingt-un"], [90, "quatre-vingt-dix"], [91, "quatre-vingt-onze"], [99, "quatre-vingt-dix-neuf"],
    [100, "cent"], [101, "cent un"], [180, "cent quatre-vingts"], [200, "deux cents"], [201, "deux cent un"], [999, "neuf cent quatre-vingt-dix-neuf"],
    [1000, "mille"], [1001, "mille un"], [2000, "deux mille"], [80_000, "quatre-vingt mille"], [200_000, "deux cent mille"], [200_200, "deux cent mille deux cents"],
    [1_000_000, "un million"], [2_000_000, "deux millions"], [80_000_000, "quatre-vingts millions"], [200_000_000, "deux cents millions"],
    [1_234_567, "un million deux cent trente-quatre mille cinq cent soixante-sept"], [1_000_000_000, "un milliard"], [3_000_000_001, "trois milliards un"],
  ];
  it.each(cases)("%i → %s", (n, words) => expect(integerToFrenchWords(n)).toBe(words));
  it("handles negatives", () => expect(integerToFrenchWords(-5)).toBe("moins cinq"));
});

describe("amountToFrenchWords (TND)", () => {
  it("dinars and millimes", () => {
    expect(amountToFrenchWords("1234.567")).toBe("mille deux cent trente-quatre dinars et cinq cent soixante-sept millimes");
  });
  it("singulars", () => {
    expect(amountToFrenchWords("1.001")).toBe("un dinar et un millime");
  });
  it("whole dinars omit millimes", () => {
    expect(amountToFrenchWords("3534.300")).toBe("trois mille cinq cent trente-quatre dinars et trois cents millimes");
    expect(amountToFrenchWords(20825)).toBe("vingt mille huit cent vingt-cinq dinars");
  });
  it("millimes only", () => {
    expect(amountToFrenchWords("0.500")).toBe("cinq cents millimes");
  });
  it("zero", () => expect(amountToFrenchWords("0")).toBe("zéro dinar"));
  it("'de' after exact millions", () => {
    expect(amountToFrenchWords("1000000")).toBe("un million de dinars");
    expect(amountToFrenchWords("2000000.250")).toBe("deux millions de dinars et deux cent cinquante millimes");
    expect(amountToFrenchWords("1000001")).toBe("un million un dinars");
  });
  it("rounds half-up to millimes", () => {
    expect(amountToFrenchWords("10.0005")).toBe("dix dinars et un millime");
  });
  it("negative amounts (credit notes)", () => expect(amountToFrenchWords("-12.5")).toBe("moins douze dinars et cinq cents millimes"));
  it("capitalised sentence", () => expect(amountInWordsSentence("81")).toBe("Quatre-vingt-un dinars"));
  it("custom currency units", () => expect(amountToFrenchWords("12.30", { major: ["euro", "euros"], minor: ["centime", "centimes"], scale: 2 })).toBe("douze euros et trente centimes"));
});

describe("CSV serialisation", () => {
  it("quotes fields that need it and doubles quotes", () => {
    expect(csvField("plain")).toBe("plain");
    expect(csvField("a,b")).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField("line1\nline2")).toBe('"line1\nline2"');
    expect(csvField(null)).toBe("");
    expect(csvField(undefined)).toBe("");
    expect(csvField(12.5)).toBe("12.5");
    expect(csvField("a;b", ";")).toBe('"a;b"');
  });
  it("serialises rows with header, CRLF and BOM", () => {
    const csv = toCsv([{ header: "Number", value: (r: { n: string; t: number }) => r.n }, { header: "Total", value: (r) => r.t }], [{ n: "FAC-2026-00001", t: 3534.3 }, { n: "A, B", t: 0 }]);
    expect(csv).toBe("﻿Number,Total\r\nFAC-2026-00001,3534.3\r\n\"A, B\",0\r\n");
  });
  it("can omit the BOM and use another delimiter", () => {
    expect(toCsv([{ header: "x", value: (r: { x: string }) => r.x }], [{ x: "1;2" }], { bom: false, delimiter: ";" })).toBe('x\r\n"1;2"\r\n');
  });
  it("derives columns from object keys", () => {
    const rows = [{ month: "2026-01-01", inflows: 10 }];
    expect(toCsv(columnsFromKeys(rows, { inflows: "Inflows" }), rows, { bom: false })).toBe("month,Inflows\r\n2026-01-01,10\r\n");
  });
  it("builds safe filenames", () => expect(csvFilename("Cash flow", "2026-01-01", "2026-12-31")).toBe("cash-flow_2026-01-01_2026-12-31.csv"));
});
