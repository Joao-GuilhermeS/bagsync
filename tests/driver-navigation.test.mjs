import test from "node:test";
import assert from "node:assert/strict";
import {navigationFor} from "../src/lib/navigation.ts";
import {dispatchSearch, legacyDeliveriesPath} from "../src/lib/shipments/driver-navigation.ts";
import {operationError} from "../src/lib/operations/validation.ts";

const order = "11111111-1111-4111-8111-111111111111";
const workshop = "22222222-2222-4222-8222-222222222222";

test("redirecionamento mantém estado, pedido, facção e página em caminho interno", () => {
 const result = new URL(legacyDeliveriesPath({estado: "entregue", pedido: order, faccao: workshop, pagina: "3", next: "//example.invalid"}), "http://localhost");
 assert.equal(result.origin, "http://localhost");
 assert.equal(result.pathname, "/painel/entregador");
 assert.deepEqual(Object.fromEntries(result.searchParams), {estado: "entregue", pedido: order, faccao: workshop, pagina: "3"});
});

test("validação rejeita estado inválido, UUID forjado e parâmetros repetidos", () => {
 assert.equal(dispatchSearch({estado: ["a_entregar", "estornado"]}), null);
 assert.equal(dispatchSearch({faccao: "facção inválida"}), null);
 assert.equal(dispatchSearch({pedido: [order, order]}), null);
 assert.equal(legacyDeliveriesPath({estado: "//example.invalid"}), "/painel/entregador");
});

test("motorista tem uma única entrada de operação e recebe mensagem de saldo encerrado", () => {
 const links = navigationFor("motorista").flatMap(group => group.items);
 assert.equal(links.filter(link => link.href === "/painel/entregador").length, 1);
 assert.ok(links.every(link => link.href !== "/painel/entregas"));
 assert.match(operationError("PDR01"), /não tem mais saldo a recolher/);
});
