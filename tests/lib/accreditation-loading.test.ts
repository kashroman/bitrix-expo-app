import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ACCREDITATION_FIELD_TITLES } from "../../client/src/lib/expo-accreditation-fields.ts";
import { EXPO_DATE_FIELDS } from "../../client/src/lib/config.ts";
import { fetchExpoOutcome, fetchExposWithAccreditationDeadlinesByMonth } from "../../client/src/lib/expo-data.ts";

// A small Bitrix SDK stand-in exercises the real discovery, filtering and
// normalization paths without writing or relying on live CRM data.
describe("accreditation loading", () => {
  it("loads direct cards and future exhibitions whose periods cross the selected month", async () => {
    const fieldEntries = Object.entries(ACCREDITATION_FIELD_TITLES);
    const codes = Object.fromEntries(fieldEntries.map(([key], index) => [key, `ufAcc${index}`]));
    const fields = Object.fromEntries(fieldEntries.map(([key, title]) => [codes[key], { title, type: "date" }]));
    const item = (id: number, start: string, values: Record<string, string>) => ({
      id, title: `Выставка ${id}`, [EXPO_DATE_FIELDS.eventStart]: `${start}T03:00:00+03:00`,
      ...Object.fromEntries(Object.entries(values).map(([key, value]) => [codes[key], `${value}T03:00:00+03:00`])),
    });
    const rows = [
      // 50% spans December, but neither change date is in December.
      item(1, "2027-01-20", { singleStoreyBase: "2026-11-15", singleStorey50: "2026-11-16", singleStorey100: "2027-01-05" }),
      // 0% ends next month, so all of December must be visible.
      item(2, "2027-01-25", { singleStoreyBase: "2027-01-05" }),
      item(3, "2026-10-25", { singleStoreyBase: "2026-10-01", singleStorey50: "2026-10-02" }),
      item(4, "2027-01-25", { singleStorey100: "2026-12-01" }),
      item(5, "2027-02-05", { singleStoreyBase: "2027-01-31" }),
    ];
    let failOneRequest = false;
    (globalThis as any).window = {
      BX24: {
        callMethod(method: string, params: any, callback: (result: any) => void) {
          let data: unknown;
          let failed = false;
          if (method === "crm.item.fields") data = { fields };
          else if (method === "crm.item.get") data = { item: rows.find((row) => row.id === params.id) };
          else if (method === "crm.item.list") {
            if (failOneRequest && Object.hasOwn(params.filter, `<=${codes.singleStorey50}`)) failed = true;
            const matches = rows.filter((row) => Object.entries(params.filter as Record<string, string>).every(([key, value]) => {
              const operator = key.slice(0, 2);
              const raw = (row as Record<string, unknown>)[key.slice(2)];
              if (!raw) return false;
              return operator === ">=" ? new Date(String(raw)).getTime() >= new Date(value).getTime() : new Date(String(raw)).getTime() <= new Date(value).getTime();
            }));
            data = { items: matches };
          } else throw new Error(`Unexpected method ${method}`);
          callback({ data: () => data, error: () => failed ? "ERROR" : null, error_description: () => failed ? "test failure" : null, more: () => false });
        },
      },
    };
    try {
      const direct = await fetchExpoOutcome(1);
      assert.equal(direct.status, "found");
      if (direct.status === "found") assert.match(direct.expo.accreditation?.singleStorey?.fifty ?? "", /^2026-11-16/);

      const result = await fetchExposWithAccreditationDeadlinesByMonth(new Date(2026, 11, 1));
      assert.deepEqual(result.items.map((row) => row.id).sort(), [1, 2, 4, 5]);
      assert.equal(result.incomplete, false);

      failOneRequest = true;
      const partial = await fetchExposWithAccreditationDeadlinesByMonth(new Date(2026, 11, 1));
      assert.equal(partial.incomplete, true);
      assert.ok(partial.items.some((row) => row.id === 2));
    } finally {
      delete (globalThis as any).window;
    }
  });
});
