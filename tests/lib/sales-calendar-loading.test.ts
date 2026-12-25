import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildExpoAggregate, fetchCalendarDeals, fetchExpoOutcome } from "../../client/src/lib/expo-data.ts";
import { fetchLinkedEntities, linkedOutcomeIncomplete } from "../../client/src/lib/expo-link.ts";

const field = "UF_CRM_6989BC521C964";
const entries = [
  // The actual relationship is 1, but Bitrix omits the field in its reply.
  { targets: [1], row: { ID: "10", TITLE: "Альфа", STAGE_ID: "8", ASSIGNED_BY_ID: "7", COMPANY_ID: "100" } },
  { targets: [1, 2], row: { ID: "20", TITLE: "Бета", STAGE_ID: "9", ASSIGNED_BY_ID: "7", [field]: [1, 2] } },
  { targets: [2], row: { ID: "30", TITLE: "Гамма", STAGE_ID: "8", [field]: [2] } },
];

function installSdk(options: { failCompanies?: boolean; truncateBatch?: boolean; includeLinks?: boolean } = {}) {
  const requests: number[][] = [];
  (globalThis as any).window = {
    BX24: {
      callMethod(method: string, params: any, callback: (result: any) => void) {
        let data: unknown = [];
        let error: string | null = null;
        if (method === "crm.deal.list") {
          const ids: number[] = params.filter[`@${field}`];
          requests.push(ids);
          data = entries.filter((entry) => entry.targets.some((id) => ids.includes(id))).map((entry) =>
            options.includeLinks ? { ...entry.row, [field]: entry.targets } : entry.row,
          );
          if (options.truncateBatch && ids.length > 1) {
            const page = (): any => ({
              data: () => data, error: () => null, error_description: () => null,
              more: () => true, next: (next: (result: any) => void) => next(page()),
            });
            callback(page());
            return;
          }
        } else if (method === "user.get") {
          data = [{ ID: "7", NAME: "Мария", LAST_NAME: "Иванова" }];
        } else if (method === "crm.company.list") {
          if (options.failCompanies) error = "ACCESS_DENIED";
          else data = [{ ID: "100", TITLE: "Компания Альфа" }];
        } else {
          throw new Error(`Unexpected method ${method}`);
        }
        callback({ data: () => data, error: () => error, error_description: () => error, more: () => false });
      },
    },
  };
  return requests;
}

describe("sales calendar deal loading", () => {
  it("does not substitute fixed stages when the selection is empty", async () => {
    const requests = installSdk();
    try {
      const result = await fetchCalendarDeals([1, 2], { stageIds: [] });
      assert.deepEqual(requests, []);
      assert.deepEqual(result.deals, []);
      assert.deepEqual(result.diagnostics.stageIds, []);
    } finally {
      delete (globalThis as any).window;
    }
  });

  it("splits ambiguous batches and keeps a shared deal on both exhibitions", async () => {
    const requests = installSdk();
    try {
      const result = await fetchCalendarDeals([1, 2], { stageIds: ["8", "9"], chunkSize: 2, concurrency: 1 });
      assert.deepEqual(requests, [[1, 2], [1], [2]]);
      assert.deepEqual(result.byExpoId.get(1)?.map((deal) => deal.id).sort(), [10, 20]);
      assert.deepEqual(result.byExpoId.get(2)?.map((deal) => deal.id).sort(), [20, 30]);
      assert.deepEqual(result.deals.find((deal) => deal.id === 20)?.expoIds.sort(), [1, 2]);
      assert.equal(result.deals.find((deal) => deal.id === 10)?.clientName, "Компания Альфа");
      assert.equal(result.diagnostics.dealFailures.length, 0);
    } finally {
      delete (globalThis as any).window;
    }
  });

  it("keeps responsible names when a separate client-name request fails", async () => {
    installSdk({ failCompanies: true });
    try {
      const result = await fetchCalendarDeals([1, 2], { stageIds: ["8", "9"], chunkSize: 2, concurrency: 1 });
      assert.equal(result.deals.find((deal) => deal.id === 10)?.manager, "Иванова Мария");
      assert.equal(result.deals.find((deal) => deal.id === 10)?.clientName, undefined);
      assert.equal(result.diagnostics.dealFailures.length, 0);
      assert.equal(result.diagnostics.metadataFailures?.length, 1);
    } finally {
      delete (globalThis as any).window;
    }
  });

  it("retries a truncated batch without duplicating its partial results", async () => {
    const requests = installSdk({ truncateBatch: true, includeLinks: true });
    try {
      const result = await fetchCalendarDeals([1, 2], { stageIds: ["8", "9"], chunkSize: 2, concurrency: 1 });
      assert.deepEqual(requests, [[1, 2], [1], [2]]);
      assert.deepEqual(result.byExpoId.get(1)?.map((deal) => deal.id).sort(), [10, 20]);
      assert.deepEqual(result.byExpoId.get(2)?.map((deal) => deal.id).sort(), [20, 30]);
      assert.equal(result.diagnostics.truncated, false);
    } finally {
      delete (globalThis as any).window;
    }
  });
});

describe("exhibition detail reliability", () => {
  it("loads an exhibition without a separate accreditation-field lookup", async () => {
    const methods: string[] = [];
    (globalThis as any).window = {
      BX24: {
        callMethod(method: string, _params: any, callback: (result: any) => void) {
          methods.push(method);
          if (method !== "crm.item.get") throw new Error(`Unexpected method ${method}`);
          callback({
            data: () => ({ item: { id: 1, title: "Выставка" } }),
            error: () => null,
            error_description: () => null,
          });
        },
      },
    };
    try {
      const result = await fetchExpoOutcome(1);
      assert.equal(result.status, "found");
      assert.deepEqual(methods, ["crm.item.get"]);
    } finally {
      delete (globalThis as any).window;
    }
  });

  it("reports a failed lead request instead of treating it as zero leads", async () => {
    (globalThis as any).window = {
      BX24: {
        callMethod(method: string, _params: any, callback: (result: any) => void) {
          let data: unknown = [];
          let error: string | null = null;
          if (method === "crm.item.get") data = { item: { id: 1, title: "Выставка" } };
          else if (method === "crm.lead.fields") data = { UF_CRM_1770132666: { type: "crm", formLabel: "Выставка" } };
          else if (method === "crm.deal.fields") data = { [field]: { type: "crm", formLabel: "Выставка" } };
          else if (method === "crm.lead.list") error = "ACCESS_DENIED";
          else if (method !== "crm.deal.list" && method !== "crm.status.list") throw new Error(`Unexpected method ${method}`);
          callback({ data: () => data, error: () => error, error_description: () => error, more: () => false });
        },
      },
    };
    try {
      const result = await buildExpoAggregate(1);
      assert.equal(result.status, "found");
      if (result.status === "found") {
        assert.equal(result.leadIncomplete, true);
        assert.equal(result.dealIncomplete, false);
      }
    } finally {
      delete (globalThis as any).window;
    }
  });

  it("marks an exhibition detail incomplete when Bitrix has more pages than the limit", async () => {
    (globalThis as any).window = {
      BX24: {
        callMethod(method: string, _params: any, callback: (result: any) => void) {
          if (method === "crm.lead.fields") {
            callback({ data: () => ({ UF_CRM_1770132666: { type: "crm", formLabel: "Выставка" } }), error: () => null, error_description: () => null });
            return;
          }
          if (method !== "crm.lead.list") throw new Error(`Unexpected method ${method}`);
          const page = (): any => ({
            data: () => [{ ID: "10", STATUS_ID: "NEW" }], error: () => null, error_description: () => null,
            more: () => true, next: (next: (result: any) => void) => next(page()),
          });
          callback(page());
        },
      },
    };
    try {
      const outcome = await fetchLinkedEntities("lead", 1);
      assert.equal(linkedOutcomeIncomplete(outcome), true);
      assert.equal(outcome.choice.attempted[0].incomplete, true);
    } finally {
      delete (globalThis as any).window;
    }
  });
});
