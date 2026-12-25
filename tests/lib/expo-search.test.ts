import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EXPO_DATE_FIELDS } from "../../client/src/lib/config.ts";
import { expoSearchMonth, searchExposByTitle } from "../../client/src/lib/expo-data.ts";

describe("exhibition search", () => {
  it("searches all months by title and reports when there are more results", async () => {
    const calls: Array<{ method: string; params: any }> = [];
    (globalThis as any).window = {
      BX24: {
        callMethod(method: string, params: any, callback: (result: any) => void) {
          calls.push({ method, params });
          const data = method === "crm.item.fields" ? { fields: {} } : {
            items: [
              { id: 1, title: "Выставка 2027", [EXPO_DATE_FIELDS.eventStart]: "2027-05-11T03:00:00+03:00", [EXPO_DATE_FIELDS.eventEnd]: "2027-05-14T03:00:00+03:00" },
              { id: 2, title: "Выставка без даты" },
            ],
          };
          callback({ data: () => data, error: () => null, error_description: () => null, more: () => method === "crm.item.list" });
        },
      },
    };
    try {
      const short = await searchExposByTitle("а");
      assert.equal(short.items.length, 0);
      assert.equal(calls.length, 0);

      const found = await searchExposByTitle("  Выставка  ");
      const request = calls.find((call) => call.method === "crm.item.list")!;
      assert.deepEqual(request.params.filter, { "%title": "Выставка" });
      assert.equal(found.truncated, true);
      assert.deepEqual(found.items.map((expo) => expo.id), [1, 2]);
      assert.equal(expoSearchMonth(found.items[0])?.getMonth(), 4);
      assert.equal(expoSearchMonth(found.items[1]), undefined);
    } finally {
      delete (globalThis as any).window;
    }
  });

  it("uses the end month if the start is missing and does not invent a date", () => {
    assert.equal(expoSearchMonth({ expoEnd: "2027-01-03" })?.getFullYear(), 2027);
    assert.equal(expoSearchMonth({ expoEnd: "2027-01-03" })?.getMonth(), 0);
    assert.equal(expoSearchMonth({ expoStart: "2027-02-31" }), undefined);
  });
});
