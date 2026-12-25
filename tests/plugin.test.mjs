import assert from "node:assert/strict";
import test from "node:test";
import { apply as applyPlugin } from "../index.mjs";
import { generate } from "../server/generator.mjs";
import { scanText } from "../server/scanner.mjs";

test("scanner catches all 5 Airflow/Dagster flaws", () => {
  const dirty = [
    "requests.get('https://api.example.com/cfg')",
    "with DAG('etl', catchup=True) as dag:",
    "  t = BashOperator(bash_command='echo {{ dag_run.conf.msg }}', env={'API_KEY': 'demo1'})",
  ].join("\n");
  assert.equal(new Set(scanText(dirty, "etl_dag.py").map((f) => f.ruleId)).size, 5);
  assert.equal(scanText(generate().code, "etl_dag.py").length, 0);
});

test("generator enforces valid timeoutMin and emits catchup=False DAG", () => {
  assert.equal(generate({ input: "dagId=etl timeoutMin=0" }).ok, false);
  const res = generate({ input: "dagId=daily_metrics timeoutMin=30 retries=2" });
  assert.equal(res.ok, true);
  assert.equal(res.code.includes("catchup=False"), true);
});

test("Cordis plugin owner gate works", async () => {
  const routes = []; const tools = new Map();
  applyPlugin({ inject: (deps, fn) => {
    if (deps.includes("tools")) fn({ tools: { register: (t) => tools.set(t.name, t) } });
    if (deps.includes("webServer")) fn({ connection: { ownerId: "u1" }, webServer: { register: (r) => routes.push(r) } });
  }});
  let status = 0; const resMock = { headersSent: false, writeHead: (s) => { status = s; }, end: () => {} };
  await routes[0].handler({ method: "GET", url: "/dsh-airflow-dagster-doctor/api/state", headers: {} }, resMock, { principal: { kind: "guest" } });
  assert.equal(status, 403);
  await routes[0].handler({ method: "GET", url: "/dsh-airflow-dagster-doctor/api/state", headers: {} }, resMock, { principal: { kind: "owner" } });
  assert.equal(status, 200);
  assert.equal(tools.size, 2);
});
