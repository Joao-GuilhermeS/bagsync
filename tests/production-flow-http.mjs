// Execute com node tests/production-flow-http.mjs. Use --serve para inspecionar o cenário no navegador.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {createServer} from "node:http";

const uuid = n => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`;
const [company, otherCompany, group, component, sibling, bag, legacy, otherGroup, foreign, archived, kit] =
 Array.from({length: 11}, (_, index) => uuid(index + 1));
const accounts = {
 manager: {id: uuid(20), role: "gerente_logistico", permissions: ["inicio", "consultas", "pedidos", "motorista", "estoque", "observacoes", "expedicao"]},
 reader: {id: uuid(21), role: "gestor", permissions: ["consultas"]},
 observer: {id: uuid(22), role: "gestor", permissions: ["observacoes"]},
 blocked: {id: uuid(23), role: "gestor", permissions: ["inicio"]},
 driver: {id: uuid(24), role: "motorista", permissions: ["motorista"]},
};
const orders = "/painel/pedidos";
const detail = `${orders}/${group}/componentes/${component}`;
const legacyDetail = `${orders}/${legacy}/componentes/${legacy}`;
const stamp = "2026-12-15T14:30:00Z";
const summary = {company_id: company, created_at: stamp, expected_quantity: "500", received_quantity: "85", remaining_quantity: "415", excess_receipt: false};
const overview = (id, name, grouped, components) => ({...summary, id, name, grouped, components, component_count: grouped ? "2" : "1"});
const progress = (id, groupId, name, componentName, override = {}) => ({
 ...summary, id, group_id: groupId, name, component_name: componentName, bag_id: bag,
 model_name: "Modelo de teste", distributed_quantity: "150", archived_at: null, ...override,
});
const tracking = (workshopId, name, override = {}) => ({
 company_id: company, order_id: component, bag_id: bag, order_name: "Pedido de teste", workshop_id: workshopId,
 workshop_name: name, distributed_quantity: "100", received_quantity: "40", remaining_quantity: "60", excess_quantity: "0",
 distribution_count: "1", unstarted_kit_count: "0", receipt_count: "1", note_count: "0",
 has_pending: true, has_excess: false, first_distribution_at: stamp, last_distribution_at: stamp, last_receipt_at: stamp, ...override,
});
const recipients = Array.from({length: 26}, (_, index) => {
 const number = index + 1;
 return tracking(uuid(100 + number), `Facção ${String(number).padStart(2, "0")}`, number === 2
  ? {received_quantity: "110", remaining_quantity: "0", excess_quantity: "10", has_pending: false, has_excess: true} : {});
});
const noteOnly = tracking(uuid(130), "Facção só com observação", {distribution_count: "0", distributed_quantity: "0", has_pending: false});
const elsewhere = tracking(uuid(131), "Facção de outro componente", {order_id: sibling});
const acrossTenants = tracking(uuid(132), "Facção de outra empresa", {company_id: otherCompany, order_id: foreign});
const allTracking = [...recipients, noteOnly, elsewhere, acrossTenants];
const driverOpenKit = {
 company_id: company, bag_id: bag, workshop_id: uuid(101), order_id: component, order_name: "Pedido de teste",
 kit_id: kit, bag_quantity: "100", remaining_quantity: "60", due_on: "2026-12-20",
};
const dispatches = [
 ["a_entregar", uuid(101), null], ["entregue", uuid(102), stamp], ["estornado", uuid(103), null],
].map(([delivery_status, workshop_id, delivered_at], index) => ({
 company_id: company, submission_id: uuid(300 + index), kit_id: kit, order_id: component, bag_id: bag, bag_quantity: "100",
 workshop_id, issued_at: stamp, delivered_at, delivery_status, delivery_note: null,
 dispatch_type: index === 0 ? "complemento" : "original", complement_of_submission_id: index === 0 ? uuid(3000) : null,
}));
const components = [
 progress(component, group, "Pedido de teste", "Componente principal"),
 progress(sibling, group, "Pedido de teste", "Componente irmão"),
 progress(legacy, null, "Pedido legado", null),
 progress(archived, group, "Pedido de teste", "Componente retirado", {archived_at: stamp}),
 progress(foreign, otherGroup, "Pedido de outra empresa", "Componente estrangeiro", {company_id: otherCompany}),
];
const fixtures = {
 companies: [{id: company, name: "Empresa de teste"}],
 production_order_overview: [
  overview(group, "Pedido de teste", true, "Componente principal, Componente irmão"),
  overview(legacy, "Pedido legado", false, "Modelo de teste"),
 ],
 production_component_progress: components,
 production_tracking: allTracking,
 shipment_dispatches: dispatches,
 driver_open_receipts: [driverOpenKit],
 driver_collection_models: [{company_id: company, id: bag, name: "Modelo de teste"}],
 driver_collection_workshops: [{company_id: company, bag_id: bag, id: uuid(101), name: "Facção 01"}],
 production_kit_distribution: [{company_id: company, order_id: component, workshop_id: uuid(101), kit_id: kit, historical_distributed_on: "2026-12-12"}],
 workshops: allTracking.map(row => ({id: row.workshop_id, company_id: row.company_id, name: row.workshop_name, phone: "555-0100"})),
 bags: [{company_id: company, id: bag, name: "Modelo de teste"}],
 production_orders: components,
 materials: [
  {id: uuid(50), company_id: company, unit_id: uuid(52), name: "Linha de costura de teste"},
  {id: uuid(51), company_id: company, unit_id: uuid(52), name: "Zíper"},
 ],
 measurement_units: [{id: uuid(52), company_id: company, symbol: "m"}],
 material_stock_balances: [
  {company_id: company, material_id: uuid(50), balance: "1200.5"},
  {company_id: company, material_id: uuid(51), balance: "-15"},
 ],
 shipment_kits: [{...driverOpenKit, id: kit, created_at: stamp, historical_distributed_on: null, excluded_at: null}],
 shipment_kit_status: [{company_id: company, kit_id: kit, status: "incompleto", item_count: "3", pending_items: "1"}],
 shipment_kit_complements: [],
 production_order_groups: [{id: group, company_id: company, name: "Pedido de teste"}],
 production_order_checklist_items: [{
  id: uuid(60), company_id: company, production_order_id: component, source_template_item_id: null,
  material_id: uuid(50), label: "Linha para expedição", input_type: "checkbox", position: 1,
  active: true, default_quantity: "2",
 }],
 shipment_kit_items: [],
 inventory_operations: [],
 stock_movements: [],
};
const notes = [{id: uuid(40), created_at: stamp, created_role: "gestor", note: "Observação de teste"}];
let historyCalls = 0;
const expeditionCreates = new Map();
const expeditionIssues = new Map();
const mockErrors = [];
const json = (response, value, status = 200, headers = {}) => {
 response.writeHead(status, {"content-type": "application/json", ...headers}).end(JSON.stringify(value));
};
const accountFor = request => Object.values(accounts).find(account =>
 request.headers.authorization === `Bearer local-${account.id}`);
const matching = (source, search) => source.filter(row => [...search].every(([key, criterion]) => {
 if (["offset", "limit", "select", "order"].includes(key)) return true;
 const [op, ...value] = criterion.split(".");
 const operand = value.join(".");
 if (op === "eq") return String(row[key]) === operand;
 if (op === "neq") return String(row[key]) !== operand;
 if (op === "is") return String(row[key]) === operand;
 if (op === "in") return operand.slice(1, -1).split(",").includes(String(row[key]));
 throw new Error(`Filtro de teste não reconhecido: ${key}.${op}`);
}));
const readBody = async request => JSON.parse(await new Response(request).text());
const mock = createServer(async (request, response) => {
 try {
  const url = new URL(request.url, "http://localhost");
  const resource = url.pathname.split("/").at(-1);
  const account = accountFor(request);
  if (!account) return json(response, {message: "Sessão local ausente"}, 401);
  if (url.pathname === "/auth/v1/user") return json(response, {id: account.id, aud: "authenticated", role: "authenticated"});
  if (resource === "get_access_context") return json(response, {
   userId: account.id, companyId: company, role: account.role, permissions: account.permissions, active: true,
  });
  if (resource === "production_tracking_history") {
   const {p_bag_id, p_order_id, p_workshop_id, p_kind, p_page} = await readBody(request);
   assert.equal(p_bag_id, bag);
   assert.equal(p_order_id, component);
   assert.equal(p_workshop_id, uuid(101));
   historyCalls++;
   const receipt = {id: uuid(41), created_at: stamp, quantity: "40", is_reversed: true};
   const distribution = {id: kit, created_at: stamp, quantity: "100", distributed_at: stamp, delivery_count: "1"};
   const rows = {notes, receipts: [receipt], distributions: [distribution]}[p_kind];
   return json(response, {found: true, kind: p_kind, page: p_page, count: rows.length, rows: p_page === 1 ? rows : []});
  }
  if (resource === "add_production_note") {
   const input = await readBody(request);
   assert.equal(input.p_order_id, component);
   assert.equal(input.p_workshop_id, uuid(101));
   assert.ok(account.permissions.includes("observacoes"));
   notes.unshift({id: uuid(45), note: input.p_note, created_at: stamp, created_role: account.role});
   return json(response, {note_id: uuid(45)});
  }
  if (resource === "create_shipment_kit") {
   const input = await readBody(request);
   assert.ok(account.permissions.includes("expedicao"));
   const existing = expeditionCreates.get(input.p_request_key);
   if (existing) {
    assert.deepEqual(input, existing.input);
    return json(response, {kit_id: existing.id});
   }
   const id = uuid(600 + expeditionCreates.size);
   expeditionCreates.set(input.p_request_key, {id, input});
   fixtures.shipment_kit_items.push({id: uuid(700 + expeditionCreates.size), company_id: company,
    kit_id: id, production_order_checklist_item_id: uuid(60), template_item_id: null});
   return json(response, {kit_id: id});
  }
  if (resource === "submit_shipment_checklist_review") {
   const input = await readBody(request);
   assert.ok(account.permissions.includes("expedicao"));
   const existing = expeditionIssues.get(input.p_request_key);
   if (existing) assert.deepEqual(input, existing);
   else {
    expeditionIssues.set(input.p_request_key, input);
    if (expeditionIssues.size === 1) return json(response, {code: "08006", message: "Falha de rede simulada"}, 503);
   }
   const submissionId = uuid(800 + [...expeditionIssues.keys()].indexOf(input.p_request_key));
   if (!dispatches.some(dispatch => dispatch.submission_id === submissionId)) {
    dispatches.push({...dispatches[0], kit_id: input.p_kit_id, submission_id: submissionId});
   }
   return json(response, {submission_id: submissionId});
  }
  if (resource === "set_shipment_kit_review") {
   const input = await readBody(request);
   assert.ok(account.permissions.includes("expedicao"));
   assert.ok([...expeditionCreates.values()].some(entry => entry.id === input.p_kit_id));
   return json(response, {saved: true});
  }
  const source = resource === "company_users" ? [{user_id: account.id, company_id: company, role: account.role}] : fixtures[resource];
  assert.ok(source, `Recurso de teste não reconhecido: ${url.pathname}`);
  if (resource === "production_tracking") {
   assert.equal(url.searchParams.get("company_id"), `eq.${company}`);
   assert.match(url.searchParams.get("order_id") ?? "", /^eq\./);
   assert.equal(url.searchParams.get("bag_id"), `eq.${bag}`);
   if (url.searchParams.get("select") !== "received_quantity") assert.equal(url.searchParams.get("distribution_count"), "neq.0");
  }
  if (resource.startsWith("driver_") || resource === "shipment_dispatches") {
   assert.equal(url.searchParams.get("company_id"), `eq.${company}`);
  }
  if (resource === "driver_open_receipts" || resource === "driver_collection_workshops") {
   assert.equal(url.searchParams.get("bag_id"), `eq.${bag}`);
   if (resource === "driver_open_receipts") assert.match(url.searchParams.get("workshop_id") ?? "", /^eq\./);
  }
  const rows = matching(source, url.searchParams);
  const offset = Number(url.searchParams.get("offset") ?? 0);
  const limit = Number(url.searchParams.get("limit") ?? rows.length);
  const page = rows.slice(offset, offset + limit);
  const headers = {"content-range": `${offset}-${Math.max(offset, offset + page.length - 1)}/${rows.length}`};
  return json(response, request.headers.accept?.includes("pgrst.object") ? page[0] ?? null : page, 200, headers);
 } catch (error) {
  mockErrors.push(error);
  json(response, {message: error.message}, 500);
 }
});

const port = process.env.PRODUCTION_TEST_PORT ?? "3191";
const session = account => Buffer.from(JSON.stringify({
 access_token: `local-${account.id}`, refresh_token: "local", expires_at: Math.floor(Date.now() / 1000) + 3600,
 token_type: "bearer", user: {id: account.id},
})).toString("base64url");
const cookie = account => `sb-127-auth-token=base64-${session(account)}`;
const base = `http://127.0.0.1:${port}`;
const request = (path, account) => fetch(base + path, {redirect: "manual", headers: account ? {cookie: cookie(account)} : {}});
const urlFor = (path = detail, overrides = {}) => `${path}/historico?${new URLSearchParams({
 modelo: bag, pedido: component, faccao: uuid(101), tipo: "distributions", ...overrides,
})}`;

mock.listen(0, "127.0.0.1");
await once(mock, "listening");
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--webpack", "--hostname", "127.0.0.1", "--port", port], {
 stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
 env: {...process.env, NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${mock.address().port}`, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local-test-only"},
});
let log = "";
server.stdout.on("data", chunk => {log += chunk;});
server.stderr.on("data", chunk => {log += chunk;});
async function scenario(label, test) {
 await test();
 assert.equal(mockErrors.length, 0, mockErrors.map(error => error.message).join("\n"));
 console.log(`✓ ${label}`);
}

try {
 for (let attempt = 0; attempt < 120 && !log.includes("Ready") && server.exitCode === null; attempt++) {
  await new Promise(resolve => setTimeout(resolve, 250));
 }
 assert.ok(log.includes("Ready"), "Next não iniciou");
 await scenario("Cards, tabela com sete colunas e detalhe com paginação", async () => {
  const cards = await (await request(orders, accounts.manager)).text();
  assert.match(cards, /Pedido de teste/);
  assert.match(cards, /Pedido legado/);
  const table = await (await request(`${orders}/${group}`, accounts.manager)).text();
  for (const label of ["Componente", "Previsto", "Distribuído", "Recolhido", "A Recolher", "Situação", "Ações"]) {
   assert.match(table, new RegExp(`>${label}</th>`));
  }
  assert.match(table, /Componente principal/);
  const html = await (await request(detail, accounts.manager)).text();
  assert.match(html, /Facção 01<\/p>/);
  assert.doesNotMatch(html, /Facção 26<\/p>/);
  assert.match(html, /Próxima<\/a>/);
  assert.doesNotMatch(html, /Facção só com observação|Facção de outro componente|Facção de outra empresa/);
  const secondPage = await (await request(`${detail}?pagina=2`, accounts.manager)).text();
  assert.match(secondPage, /Facção 26<\/p>/);
  assert.doesNotMatch(secondPage, /Facção 01<\/p>/);
 });
 await scenario("Filtros por facção e saldo a recolher", async () => {
  const filtered = await (await request(`${detail}?faccao=${uuid(102)}`, accounts.reader)).text();
  assert.match(filtered, /Facção 02<\/p>/);
  assert.match(filtered, /acima do distribuído/);
  assert.doesNotMatch(filtered, /Facção 01<\/p>/);
  const pending = await (await request(`${detail}?pendentes=sim`, accounts.reader)).text();
  assert.match(pending, /Facção 01<\/p>/);
  assert.doesNotMatch(pending, /Facção 02<\/p>/);
 });
 await scenario("Pedido legado e redirecionamentos antigos", async () => {
  const legacyTable = await (await request(`${orders}/${legacy}`, accounts.reader)).text();
  assert.ok(legacyTable.includes(legacyDetail));
  const legacyTracking = await (await request(legacyDetail, accounts.reader)).text();
  assert.match(legacyTracking, /Nenhuma facção com distribuição válida/);
  const redirects = [
   ["/painel/producao", orders],
   [`/painel/producao/${bag}?pedido=${component}&faccao=${uuid(101)}&pendentes=sim&pagina=2`,
    `${detail}?faccao=${uuid(101)}&pendentes=sim&pagina=2`],
   [`${orders}/${component}`, `${detail}?movimentos=sim#movimentos`],
  ];
  for (const [path, target] of redirects) {
   const result = await request(path, accounts.reader);
   const body = await result.text();
   assert.ok(result.headers.get("location") === target || body.replaceAll("&amp;", "&").replaceAll("\\u0026", "&").includes(`NEXT_REDIRECT;replace;${target};`), path);
  }
 });
 await scenario("Histórico paginado, datas históricas e estornos", async () => {
  for (const [tipo, key, expected] of [
   ["distributions", "historical_distributed_on", "2026-12-12"],
   ["receipts", "is_reversed", true],
   ["notes", "note", "Observação de teste"],
  ]) {
   const result = await request(urlFor(detail, {tipo}), accounts.reader);
   assert.equal(result.status, 200);
   assert.match(result.headers.get("cache-control"), /no-store/);
   const body = await result.json();
   assert.equal(body.rows[0][key], expected);
  }
  const paged = await (await request(urlFor(detail, {tipo: "notes", pagina: "2"}), accounts.reader)).json();
  assert.deepEqual(paged, {kind: "notes", page: 2, count: 1, rows: []});
 });
 await scenario("Bloqueio de sessão, perfil, empresa, pedido, componente, modelo e destinatário incorretos", async () => {
  const before = historyCalls;
  const cases = [
   [urlFor(), undefined, 401],
   [urlFor(), accounts.blocked, 403],
   [urlFor(`${orders}/${otherGroup}/componentes/${component}`), accounts.reader, 404],
   [urlFor(`${orders}/${otherGroup}/componentes/${foreign}`, {pedido: foreign}), accounts.reader, 404],
   [urlFor(`${orders}/${group}/componentes/${archived}`, {pedido: archived}), accounts.reader, 404],
   [urlFor(detail, {pedido: sibling}), accounts.reader, 400],
   [urlFor(detail, {modelo: uuid(500)}), accounts.reader, 404],
   [urlFor(detail, {faccao: noteOnly.workshop_id}), accounts.reader, 404],
   [urlFor(detail, {faccao: elsewhere.workshop_id}), accounts.reader, 404],
   [urlFor() + "&pagina=0", accounts.reader, 400],
   [urlFor() + "&tipo=notes", accounts.reader, 400],
  ];
  for (const [path, account, status] of cases) assert.equal((await request(path, account)).status, status, path);
  assert.equal(historyCalls, before);
  assert.equal((await request(urlFor(detail, {tipo: "notes"}), accounts.observer)).status, 200);
  const limited = await (await request(`${detail}?movimentos=sim`, accounts.observer)).text();
  assert.doesNotMatch(limited, /Operações do componente|Entrega ou recebimento/);
 });
 await scenario("Motorista tem cards em rota, entregues e estornados na mesma tela", async () => {
  const driverPath = "/painel/entregador";
  const route = await (await request(driverPath, accounts.driver)).text();
  assert.match(route, /Facção 01<\/h3>/);
  assert.match(route, /Complemento do Pedido/);
  assert.match(route, /Marcar como Entregue/);
  assert.doesNotMatch(route, /Facção 02<\/h3>|Facção 03<\/h3>/);
  const reader = await (await request(driverPath, accounts.reader)).text();
  assert.doesNotMatch(reader, /name="submission_id"/);
  const delivered = await (await request(`${driverPath}?estado=entregue`, accounts.driver)).text();
  assert.match(delivered, /Facção 02<\/h3>/);
  assert.match(delivered, /Entrega finalizada/);
  assert.doesNotMatch(delivered, /name="submission_id"/);
  const reversed = await (await request(`${driverPath}?estado=estornado`, accounts.reader)).text();
  assert.match(reversed, /Saída estornada/);
  assert.match(reversed, /Facção 03<\/h3>/);
  const old = await request(`/painel/entregas?estado=entregue&pedido=${component}`, accounts.driver);
  const target = `${driverPath}?estado=entregue&pedido=${component}`;
  const redirectBody = (await old.text()).replaceAll("&amp;", "&").replaceAll("\\u0026", "&");
  assert.ok(old.headers.get("location") === target || redirectBody.includes(`NEXT_REDIRECT;replace;${target};`));
 });
 await scenario("Recolhimento lista somente a facção, o pedido e a remessa em aberto", async () => {
  const modelPath = `/painel/entregador/${bag}`;
  const modelCards = await (await request("/painel/entregador?operacao=recolhimentos", accounts.driver)).text();
  assert.match(modelCards, /Modelos com recolhimento em aberto/);
  assert.ok(modelCards.includes(modelPath));
  const workshops = await (await request(modelPath, accounts.driver)).text();
  assert.match(workshops, /Facção 01<\/h3>/);
  assert.doesNotMatch(workshops, /Facção 02|Facção de outro componente|Facção só com observação/);
  const open = `${modelPath}/${uuid(101)}`;
  const form = await (await request(open, accounts.driver)).text();
  assert.match(form, /name="kit_id"/);
  assert.ok(form.includes(kit));
  const closed = await (await request(`${modelPath}/${uuid(102)}`, accounts.driver)).text();
  assert.match(closed, /Nenhum recolhimento em aberto para esta facção/);
  assert.doesNotMatch(closed, /name="kit_id"/);
  const stale = await (await request(`${open}?pedido=${component}&remessa=${uuid(999)}`, accounts.driver)).text();
  assert.match(stale, /indisponível para recolhimento nesta facção/);
  assert.doesNotMatch(stale, /name="kit_id"/);
  const readonly = await (await request(open, accounts.reader)).text();
  assert.match(readonly, /Histórico do pedido nesta facção/);
  assert.match(readonly, /Bolsas a recolher<\/dt><dd[^>]*>60<\/dd>/);
  assert.doesNotMatch(readonly, /name="kit_id"/);
 });
 await scenario("Consultas preservam métricas e concentram ações no menu de cada registro", async () => {
  const production = await (await request(detail, accounts.reader)).text();
  assert.match(production, /consultation-table/);
  assert.match(production, /aria-label="Ações de Facção 01"/);
  assert.match(production, /consultation-label" aria-hidden="true">Distribuídas<\/span>/);
  assert.match(production, /consultation-label" aria-hidden="true">A recolher<\/span>/);
  const stock = await (await request("/painel/estoque/materiais", accounts.manager)).text();
  assert.match(stock, /aria-label="Ações de Linha de costura de teste"/);
  assert.match(stock, /1\.200,5/);
  assert.match(stock, /Saldo negativo|saldo negativo/);
  assert.match(stock, /Histórico de movimentações/);
  const expeditions = await (await request("/painel/expedicao", accounts.manager)).text();
  assert.match(expeditions, /aria-label="Remessas da expedição"/);
  assert.match(expeditions, /aria-label="Ações da remessa de Modelo de teste · Facção 01"/);
  assert.match(expeditions, /Preparar complemento/);
  assert.match(expeditions, /Histórico da remessa/);
 });
 await scenario("Nova remessa abre na seleção e respeita contexto e permissão", async () => {
  const path = "/painel/expedicao/nova";
  const fresh = await (await request(path, accounts.manager)).text();
  assert.match(fresh, /Para quem será esta remessa/);
  assert.match(fresh, /name="order_id" value=""/);
  const scoped = await (await request(`${path}?pedido=${component}&faccao=${uuid(101)}`, accounts.manager)).text();
  assert.match(scoped, new RegExp(`name="order_id" value="${component}"`));
  assert.match(scoped, new RegExp(`name="workshop_id" value="${uuid(101)}"`));
  const restricted = await (await request(path, accounts.reader)).text();
  assert.doesNotMatch(restricted, /Para quem será esta remessa|name="submission_key"/);
 });
 if (process.argv.includes("--serve")) {
  console.log(`Navegador: ${base}${orders}`);
  console.log(`Cookie sintético: ${cookie(accounts.manager)}`);
  await once(server, "exit");
 }
} catch (error) {
 console.error(error, log.slice(-5000));
 process.exitCode = 1;
} finally {
 server.kill();
 mock.close();
}
