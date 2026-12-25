import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { computeDealStats, computeLeadStats, fetchExpoCountsBulk } from "../../client/src/lib/expo-data.ts";
import { ExpoCountsMini } from "../../client/src/pages/calendar.tsx";

const leadStatuses = [
  { STATUS_ID: "NEW", NAME: "Новый", EXTRA: { SEMANTICS: "process" } },
  { STATUS_ID: "CONVERTED", NAME: "Получено ТЗ", SEMANTICS: "S" },
  { STATUS_ID: "JUNK", NAME: "Нет контакта", SEMANTICS: "F" },
  { STATUS_ID: "UC_RU5H3G", NAME: "Не участвуют в этом году", SEMANTICS: "F" },
];
const dealStatuses = [
  { STATUS_ID: "8", NAME: "Подписание договора", EXTRA: { SEMANTICS: "process" } },
  { STATUS_ID: "9", NAME: "Строим", EXTRA: { SEMANTICS: "process" } },
  { STATUS_ID: "WON", NAME: "Проект завершён", SEMANTICS: "S" },
  { STATUS_ID: "UC_CANCEL", NAME: "Клиент отменил участие", SEMANTICS: "F" },
];

describe("exhibition counters", () => {
  it("uses Bitrix's success and failure meanings, while treating signing as work in progress", () => {
    const leads = [
      { STATUS_ID: "UC_RU5H3G" }, { STATUS_ID: "UC_RU5H3G" },
      { STATUS_ID: "UC_RU5H3G" }, { STATUS_ID: "JUNK" }, { STATUS_ID: "CONVERTED" },
    ];
    const leadStats = computeLeadStats(leads, new Map(leadStatuses.map((row) => [row.STATUS_ID, row.NAME])), new Map([["UC_RU5H3G", "F"]]));
    assert.deepEqual([leadStats.total, leadStats.inWork, leadStats.declined, leadStats.success], [5, 0, 4, 1]);
    const dealStats = computeDealStats([{ STAGE_ID: "PREPARATION" }, { STAGE_ID: "8" }, { STAGE_ID: "9" }, { STAGE_ID: "UC_CANCEL" }], new Map(dealStatuses.map((row) => [row.STATUS_ID, row.NAME])), new Map([["UC_CANCEL", "F"]]));
    assert.deepEqual([dealStats.inWork, dealStats.refusal, dealStats.won], [2, 1, 1]);
  });

  it("splits incomplete batches and counts a lead linked to two exhibitions once in each", async () => {
    const leadField = "UF_CRM_1770132666";
    const dealField = "UF_CRM_6989BC521C964";
    const leads = [
      { ID: "11", STATUS_ID: "UC_RU5H3G", [leadField]: ["T1050_1", "T1050_2"] },
      { ID: "12", STATUS_ID: "CONVERTED", [leadField]: ["1"] },
      { ID: "13", STATUS_ID: "JUNK", [leadField]: ["3"] },
      { ID: "14", STATUS_ID: "NEW", [leadField]: ["4"] },
    ];
    const deals = [
      { ID: "21", STAGE_ID: "WON", [dealField]: ["1", "2"] },
      { ID: "22", STAGE_ID: "UC_CANCEL", [dealField]: ["3"] },
      { ID: "23", STAGE_ID: "8", [dealField]: ["4"] },
    ];
    (globalThis as any).window = {
      BX24: {
        callMethod(method: string, params: any, callback: (result: any) => void) {
          if (method === "crm.status.list") {
            const statuses = params.filter.ENTITY_ID === "STATUS" ? leadStatuses : dealStatuses;
            callback({ data: () => statuses, error: () => null, error_description: () => null });
            return;
          }
          const field = method === "crm.lead.list" ? leadField : dealField;
          const all = method === "crm.lead.list" ? leads : deals;
          const ids: number[] = params.filter[`@${field}`];
          const rows = all.filter((row) => (row as any)[field].some((value: string) => ids.includes(Number(value.match(/\d+$/)?.[0]))));
          // A simulated overly large first chunk keeps reporting more pages.
          // Its partial rows must be discarded before retrying smaller groups.
          const makePage = (page: number): any => ({
            data: () => page === 0 ? rows : [],
            error: () => null,
            error_description: () => null,
            more: () => ids.length > 2 || (method === "crm.lead.list" && ids.includes(9)),
            next: (next: (result: any) => void) => next(makePage(page + 1)),
          });
          callback(makePage(0));
        },
      },
    };
    try {
      const result = await fetchExpoCountsBulk([1, 2, 3, 4], { chunkSize: 4, concurrency: 1 });
      const one = result.byExpoId.get(1)!;
      const two = result.byExpoId.get(2)!;
      const three = result.byExpoId.get(3)!;
      const four = result.byExpoId.get(4)!;
      assert.deepEqual([one.leads.total, one.leads.declined, one.leads.success], [2, 1, 1]);
      assert.deepEqual([two.leads.total, two.leads.declined, two.deals.total], [1, 1, 1]);
      assert.deepEqual([three.leads.total, three.deals.unsuccessful], [1, 1]);
      assert.deepEqual([four.leads.new, four.leads.inWork, four.deals.inWork], [1, 0, 1]);
      assert.ok(result.diagnostics.leadRequests > 1);
      assert.ok(Array.from(result.byExpoId.values()).every((counts) => !counts.partial));

      one.leads.truncated = true;
      one.partial = true;
      const html = renderToStaticMarkup(createElement(ExpoCountsMini, {
        expoId: 1,
        state: { isEnabled: true, isLoading: false, isError: false, byExpoId: result.byExpoId, diagnostics: result.diagnostics, refetch() {} },
      }));
      assert.match(html, /неполные данные/);
      assert.match(html, /Сделки:/);

      const partial = await fetchExpoCountsBulk([9], { chunkSize: 1, concurrency: 1 });
      assert.equal(partial.byExpoId.get(9)?.leads.truncated, true);
      assert.equal(partial.byExpoId.get(9)?.deals.truncated, false);
    } finally {
      delete (globalThis as any).window;
    }
  });
});
