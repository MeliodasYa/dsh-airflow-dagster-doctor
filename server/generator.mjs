function parseKv(input) {
  const out = {};
  for (const part of String(input || "").trim().split(/\s+/)) {
    const idx = part.indexOf("=");
    if (idx > 0) out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return out;
}
export function generate({ input = "dagId=daily_metrics timeoutMin=30 retries=2" } = {}) {
  const kv = parseKv(input);
  const dagId = String(kv.dagId || "daily_metrics").trim();
  const timeout = Number(kv.timeoutMin || 30);
  const retries = Number(kv.retries || 2);
  if (!/^[a-z0-9_]{3,40}$/.test(dagId)) return { ok: false, error: "Invalid dagId." };
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > 720) return { ok: false, error: "timeoutMin must be 1..720." };
  const lines = [
    "from datetime import datetime, timedelta",
    "from airflow import DAG",
    "default_args = {'retries': " + retries + ", 'execution_timeout': timedelta(minutes=" + timeout + ")}",
    "with DAG(dag_id=" + JSON.stringify(dagId) + ", start_date=datetime(2026, 1, 1), schedule='@daily', catchup=False, default_args=default_args) as dag:",
    "    pass",
  ];
  return { ok: true, dagId, timeout, retries, code: lines.join("\n") + "\n" };
}
