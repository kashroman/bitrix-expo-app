import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  accreditationDeadlineGroups,
  accreditationDeadlines,
  accreditationSegmentsForMonth,
  dealBarLabel,
  dealRowHeight,
  expoOverallRange,
  sortDealsByStage,
  stageFallbackColor,
} from "../../client/src/components/gantt.tsx";
import type { BuildScheduleDeal, ExpoItem } from "../../client/src/lib/expo-data.ts";
import { stageDisplayColor, stageTextColor } from "../../client/src/lib/stage-colors.ts";
import { accreditationDate, accreditationGroupWarning } from "../../client/src/lib/accreditation.ts";

function expoWithDates(
  installStart: string,
  installEnd: string,
  expoStart: string,
  expoEnd: string,
  dismantleStart: string,
  dismantleEnd: string,
): ExpoItem {
  return {
    id: 1,
    title: "Expo #1",
    installStart,
    installEnd,
    expoStart,
    expoEnd,
    dismantleStart,
    dismantleEnd,
    raw: {} as ExpoItem["raw"],
  } as ExpoItem;
}

describe("dealRowHeight", () => {
  it("returns the base height when there are no deals", () => {
    assert.equal(dealRowHeight(0, 56), 56);
  });

  it("grows with each additional deal bar once the stack outgrows the base", () => {
    const base = 56;
    const five = dealRowHeight(5, base);
    const ten = dealRowHeight(10, base);
    assert.ok(five > base, "five deals taller than the base row");
    assert.ok(ten > five, "ten deals taller than five deals");
  });

  it("never returns less than the base height", () => {
    assert.ok(dealRowHeight(1, 200) >= 200);
  });
});

describe("expoOverallRange", () => {
  it("spans from earliest install/expo start to latest dismantle/expo end", () => {
    const expo = expoWithDates(
      "2026-03-10",
      "2026-03-12",
      "2026-03-13",
      "2026-03-15",
      "2026-03-16",
      "2026-03-18",
    );
    const range = expoOverallRange(expo)!;
    assert.equal(range.start.getMonth(), 2);
    assert.equal(range.start.getDate(), 10);
    assert.equal(range.end.getMonth(), 2);
    assert.equal(range.end.getDate(), 18);
  });

  it("returns undefined when no date fields are set", () => {
    const expo = { id: 2, title: "x", raw: {} as ExpoItem["raw"] } as ExpoItem;
    assert.equal(expoOverallRange(expo), undefined);
  });
});

describe("stageFallbackColor", () => {
  it("returns a deterministic color for the same stage id", () => {
    assert.equal(stageFallbackColor("NEW"), stageFallbackColor("NEW"));
  });

  it("returns different colors for visibly different stage ids", () => {
    const a = stageFallbackColor("ASSIGN_DESIGNER");
    const b = stageFallbackColor("NEW");
    // The palette is small (10 entries), so collisions are possible — but
    // these two distinct ids should not collide.
    assert.notEqual(a, b);
  });

  it("falls back to neutral for empty input", () => {
    assert.equal(stageFallbackColor(""), "#94a3b8");
    assert.equal(stageFallbackColor(null), "#94a3b8");
  });
});

describe("stageDisplayColor", () => {
  it("prefers the native Bitrix24 stage color", () => {
    assert.equal(stageDisplayColor("9", "Строим", "#7052D3"), "#7052D3");
  });

  it("keeps deal names readable on light and dark stage colors", () => {
    assert.equal(stageTextColor("#ffe18a"), "#000000");
    assert.equal(stageTextColor("#2255aa"), "#ffffff");
    assert.equal(stageTextColor("#fff"), "#000000");
  });
});

describe("Gantt deal labels and order", () => {
  const deal = (id: number, stageId: string, clientName?: string): BuildScheduleDeal => ({
    id,
    expoIds: [1],
    title: `Сделка ${id}`,
    stageId,
    stageTail: stageId,
    status: undefined,
    clientName,
    raw: {},
  });

  it("uses the client name on a deal bar", () => {
    assert.equal(dealBarLabel(deal(1, "BUILD", "ООО Клиент")), "ООО Клиент");
    assert.equal(dealBarLabel(deal(1, "BUILD")), "Сделка 1");
  });

  it("orders deal bars by the funnel stage", () => {
    const stageSorts = new Map([
      ["FIRST", 10],
      ["BUILD", 20],
      ["WON", 30],
    ]);
    assert.deepEqual(
      sortDealsByStage([
        deal(3, "WON"),
        deal(2, "BUILD"),
        deal(1, "FIRST"),
      ], stageSorts).map((item) => item.id),
      [1, 2, 3],
    );
  });
});

describe("accreditation deadlines", () => {
  it("groups only completed deadlines by construction type and coefficient", () => {
    const expo = {
      id: 1,
      title: "Expo #1",
      accreditation: {
        singleStorey: { base: "2026-05-01", fifty: "2026-05-15" },
        outdoor: { hundred: "2026-05-20" },
        suspension: {},
      },
      raw: {},
    } as ExpoItem;

    assert.deepEqual(
      accreditationDeadlineGroups(expo).map((group) => ({
        key: group.key,
        dates: group.deadlines.map((deadline) => ({
          key: deadline.key,
          label: deadline.label,
          date: `${deadline.date.getFullYear()}-${String(deadline.date.getMonth() + 1).padStart(2, "0")}-${String(deadline.date.getDate()).padStart(2, "0")}`,
        })),
      })),
      [
        {
          key: "singleStorey",
          dates: [
            { key: "singleStorey-base", label: "0%", date: "2026-05-01" },
            { key: "singleStorey-fifty", label: "+50%", date: "2026-05-15" },
          ],
        },
        {
          key: "outdoor",
          dates: [
            { key: "outdoor-hundred", label: "+100%", date: "2026-05-20" },
          ],
        },
      ],
    );
    assert.equal(accreditationDeadlines(expo).length, 3);
  });

  it("draws 0% from the left edge for the deadline month and its predecessor", () => {
    const expo = {
      id: 1,
      title: "Expo #1",
      accreditation: {
        singleStorey: {
          base: "2026-11-05",
          fifty: "2026-11-12",
          hundred: "2026-11-19",
        },
      },
      raw: {},
    } as ExpoItem;
    const group = accreditationDeadlineGroups(expo)[0];

    assert.deepEqual(
      accreditationSegmentsForMonth(group, 2026, 9).map((segment) => [
        segment.level,
        segment.start.getDate(),
        segment.end?.getDate(),
      ]),
      [["base", 1, 5]],
    );
    assert.deepEqual(
      accreditationSegmentsForMonth(group, 2026, 8),
      [],
    );
  });

  it("uses the entered surcharge start dates instead of treating them as deadlines", () => {
    const expo = {
      id: 688,
      title: "Металл-Экспо 2026",
      accreditation: { singleStorey: { base: "2026-10-15", fifty: "2026-10-16", hundred: "2026-10-30" } },
      raw: {},
    } as ExpoItem;
    const dateKey = (date: Date | undefined) => date
      ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
      : undefined;
    assert.deepEqual(accreditationSegmentsForMonth(accreditationDeadlineGroups(expo)[0], 2026, 9).map((segment) => ({
      level: segment.level, start: dateKey(segment.start), end: dateKey(segment.end),
    })), [
      { level: "base", start: "2026-10-01", end: "2026-10-15" },
      { level: "fifty", start: "2026-10-16", end: "2026-10-29" },
      { level: "hundred", start: "2026-10-30", end: undefined },
    ]);
  });

  it("does not invent dates between the base deadline and the next rate", () => {
    const expo = { id: 724, title: "Электрические сети", accreditation: {
      singleStorey: { base: "2026-10-23", fifty: "2026-10-26", hundred: "2026-11-10" },
    }, raw: {} } as ExpoItem;
    const segments = accreditationSegmentsForMonth(accreditationDeadlineGroups(expo)[0], 2026, 9);
    assert.equal(segments[0].end?.getDate(), 23);
    assert.equal(segments[1].start.getDate(), 26);
    assert.equal(segments[1].end?.getDate(), 9);
    assert.equal(segments[1].end?.getMonth(), 10);
  });

  it("keeps an open-ended surcharge visible in later months without inventing an end", () => {
    const expo = { id: 662, title: "Лифт Экспо", accreditation: {
      singleStorey: { base: "2026-10-31", fifty: "2026-11-01" },
      suspension: { base: "2026-11-02", hundred: "2026-11-03" },
    }, raw: {} } as ExpoItem;
    const [stand, suspension] = accreditationDeadlineGroups(expo);
    const standSegments = accreditationSegmentsForMonth(stand, 2026, 10);
    assert.equal(standSegments[0].level, "fifty");
    assert.equal(standSegments[0].start.getDate(), 1);
    assert.equal(standSegments[0].end, undefined);
    const suspensionSegments = accreditationSegmentsForMonth(suspension, 2026, 10);
    assert.deepEqual(suspensionSegments.map((segment) => segment.level), ["base", "hundred"]);
    assert.equal(suspensionSegments[1].start.getDate(), 3);
  });

  it("hides contradictory periods instead of showing the wrong rate", () => {
    const expo = { id: 1, title: "Тест", accreditation: {
      singleStorey: { base: "2026-10-15", fifty: "2026-10-14" },
    }, raw: {} } as ExpoItem;
    const group = accreditationDeadlineGroups(expo)[0];
    assert.deepEqual(accreditationSegmentsForMonth(group, 2026, 9), []);
    assert.match(accreditationGroupWarning(group) ?? "", /проверьте порядок дат/i);
  });

  it("preserves Bitrix calendar dates regardless of the viewer's time zone", () => {
    const value = accreditationDate("2026-10-31T03:00:00+03:00")!;
    assert.deepEqual([value.getFullYear(), value.getMonth(), value.getDate()], [2026, 9, 31]);
    assert.equal(accreditationDate("2026-02-31"), undefined);
  });

  it("shows a January 0% deadline in December but not in November", () => {
    const expo = { id: 1, title: "Тест", accreditation: {
      singleStorey: { base: "2027-01-05" },
    }, raw: {} } as ExpoItem;
    const group = accreditationDeadlineGroups(expo)[0];
    assert.deepEqual(accreditationSegmentsForMonth(group, 2026, 11).map((segment) => segment.level), ["base"]);
    assert.deepEqual(accreditationSegmentsForMonth(group, 2026, 10), []);
  });
});
