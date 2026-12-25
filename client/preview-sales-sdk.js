(() => {
  const now = new Date();
  const date = (day) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const makeExpo = (id, title, first, last) => ({
    id, title, assignedById: 7,
    ufCrm8_1766066484758: date(first), ufCrm8_1766066501630: date(last),
    ufCrm8_1778070067219: [date(first - 2)], ufCrm8_1778070672: date(first - 1),
    ufCrm8_1778070708: date(last), ufCrm8_1778070734: date(last + 1),
  });
  const expos = [makeExpo(101, "Технологии будущего", 7, 10), makeExpo(102, "Интерьер и дизайн", 14, 17), makeExpo(103, "Промышленность", 23, 26)];
  const dealField = "UF_CRM_6989BC521C964", leadField = "UF_CRM_1770132666";
  const deals = [
    { ID: "201", TITLE: "Разработка стенда", COMPANY_ID: "301", STAGE_ID: "PREPARATION", ASSIGNED_BY_ID: "7", OPPORTUNITY: "420000", CURRENCY_ID: "RUB", [dealField]: [101] },
    { ID: "202", TITLE: "Строительство стенда", COMPANY_ID: "302", STAGE_ID: "8", ASSIGNED_BY_ID: "8", OPPORTUNITY: "680000", CURRENCY_ID: "RUB", [dealField]: [101] },
    { ID: "203", TITLE: "Стенд партнёра", COMPANY_ID: "303", STAGE_ID: "9", ASSIGNED_BY_ID: "7", OPPORTUNITY: "950000", CURRENCY_ID: "RUB", [dealField]: [102] },
  ];
  const leads = [
    ...Array.from({ length: 8 }, (_, i) => ({ ID: String(400 + i), STATUS_ID: i < 2 ? "NEW" : i < 5 ? "IN_PROCESS" : i < 7 ? "CONVERTED" : "JUNK", [leadField]: [101] })),
    ...Array.from({ length: 6 }, (_, i) => ({ ID: String(500 + i), STATUS_ID: i < 4 ? "IN_PROCESS" : "CONVERTED", [leadField]: [102] })),
    ...Array.from({ length: 4 }, (_, i) => ({ ID: String(600 + i), STATUS_ID: "IN_PROCESS", [leadField]: [103] })),
  ];
  const stages = [
    { STATUS_ID: "NEW", NAME: "Новая сделка", SORT: 10, COLOR: "#60a5fa", SEMANTICS: "P" },
    { STATUS_ID: "AGREEMENT", NAME: "Согласование участия", SORT: 20, COLOR: "#94a3b8", SEMANTICS: "P" },
    { STATUS_ID: "PREPARATION", NAME: "Подготовка предложения", SORT: 30, COLOR: "#facc15", SEMANTICS: "P" },
    { STATUS_ID: "8", NAME: "Подписание договора", SORT: 40, COLOR: "#a78bfa", SEMANTICS: "P" },
    { STATUS_ID: "9", NAME: "Строим", SORT: 50, COLOR: "#3b82f6", SEMANTICS: "P" },
    { STATUS_ID: "WON", NAME: "Проект завершён", SORT: 60, COLOR: "#22c55e", SEMANTICS: "S" },
    { STATUS_ID: "LOSE", NAME: "Отказ", SORT: 70, COLOR: "#ef4444", SEMANTICS: "F" },
  ];
  const statuses = [
    { STATUS_ID: "NEW", NAME: "Новый", SEMANTICS: "P" },
    { STATUS_ID: "IN_PROCESS", NAME: "В работе", SEMANTICS: "P" },
    { STATUS_ID: "CONVERTED", NAME: "Успешный", SEMANTICS: "S" },
    { STATUS_ID: "JUNK", NAME: "Отказ", SEMANTICS: "F" },
  ];
  const users = [{ ID: "7", NAME: "Мария", LAST_NAME: "Иванова" }, { ID: "8", NAME: "Алексей", LAST_NAME: "Петров" }];
  const companies = [{ ID: "301", TITLE: "Компания Альфа" }, { ID: "302", TITLE: "Бета Групп" }, { ID: "303", TITLE: "Гамма" }];
  const selected = (rows, field, filter = {}) => {
    const raw = filter[`@${field}`] ?? filter[field];
    const ids = raw === undefined ? null : (Array.isArray(raw) ? raw : [raw]).map(Number);
    const allowed = filter["@STAGE_ID"];
    return rows.filter((row) => (!ids || row[field]?.some((id) => ids.includes(Number(id)))) && (!allowed || allowed.includes(row.STAGE_ID)));
  };
  const sdk = {
    init: (cb) => cb?.(), ready: (cb) => cb?.(), placement: { info: () => ({}) },
    openPath: () => {},
    callMethod(method, params, callback) {
      let data = [];
      if (method === "crm.item.fields") data = { fields: {} };
      else if (method === "crm.item.list") data = { items: expos };
      else if (method === "crm.item.get") data = { item: expos.find((expo) => expo.id === Number(params.id)) };
      else if (method === "crm.lead.fields") data = { [leadField]: { type: "crm", formLabel: "Выставка", settings: { DYNAMIC_1050: "Y" } } };
      else if (method === "crm.deal.fields") data = { [dealField]: { type: "crm", formLabel: "Выставка", settings: { DYNAMIC_1050: "Y" } } };
      else if (method === "crm.status.list") data = params.filter?.ENTITY_ID === "STATUS" ? statuses : stages;
      else if (method === "crm.deal.list") data = selected(deals, dealField, params.filter);
      else if (method === "crm.lead.list") data = selected(leads, leadField, params.filter);
      else if (method === "user.current") data = users[0];
      else if (method === "user.get") data = users.filter((user) => String(user.ID) === String(params.FILTER?.ID));
      else if (method === "crm.company.list") data = companies;
      else if (method === "crm.contact.list") data = [];
      callback({ data: () => data, error: () => null, error_description: () => null, more: () => false });
    },
  };
  window.BX24 = sdk;
})();
