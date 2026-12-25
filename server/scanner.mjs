import path from "node:path";

const EXTS = new Set([".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".py", ".c", ".h", ".cpp", ".sql", ".yml", ".yaml", ".json", ".urdf", ".xml", ".sdf", ".tf", ".sh", ".params", ".cfg"]);
const BASENAMES = new Set(["FreeRTOSConfig.h", "feature_store.yaml", "schema.yml"]);

export function isEligibleFile(filePath) {
  const norm = String(filePath || "").toLowerCase();
  const base = path.basename(norm);
  if (norm.endsWith(".d.ts") || norm.endsWith(".min.js") || base === "package-lock.json" || base === "last-scan.json") return false;
  if (BASENAMES.has(base)) return true;
  return EXTS.has(path.extname(norm));
}

function codeLines(text, ext) {
  let src = String(text || "");
  const hashComment = ext === ".py" || ext === ".yml" || ext === ".yaml" || ext === ".tf" || ext === ".sh" || ext === ".params" || ext === ".cfg";
  const sqlComment = ext === ".sql";
  const xmlComment = ext === ".urdf" || ext === ".xml" || ext === ".sdf";
  if (!hashComment && !sqlComment && !xmlComment) {
    src = src.replace(/(^|[ \t])\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  }
  return src.split(/\r?\n/).map((line) => {
    if (hashComment) return line.replace(/(^|\s)#(?!\{).*$/, "$1");
    if (sqlComment) return line.replace(/(^|\s)--.*$/, "$1");
    if (xmlComment) return line;
    return line.replace(/(^|[^:"'\\])\/\/.*$/, "$1");
  });
}

export function scanText(rawText, fileLabel = "dags/etl_dag.py") {
  const ext = path.extname(String(fileLabel).toLowerCase());
  const rawLines = String(rawText || "").split(/\r?\n/);
  const lines = codeLines(rawText, ext);
  const full = lines.join("\n");
  const findings = [];
  const push = (ruleId, severity, i, col, message, fixHint) => {
    findings.push({ ruleId, severity, file: fileLabel, line: i + 1, column: Math.max(1, col + 1), snippet: String(rawLines[i] || "").trim().slice(0, 140), message, fixHint });
  };
  for (let i = 0; i < lines.length; i += 1) {
    const code = lines[i];
    if (!code.trim()) continue;
    if (/^(?:requests\.(?:get|post)|psycopg2\.connect|Variable\.get)\s*\(/.test(code)) {
      push("DAG_TOP_LEVEL_IO_PARSE_CHOKE", "HIGH", i, 0,
        "Top-level network/DB/Variable call executes on every Airflow scheduler parse cycle, choking CPU.",
        "Move all I/O and Variable lookups inside task callables.");
    }
    if (/bash_command\s*=[^\n]*dag_run\.conf/.test(code)) {
      push("DAG_BASH_OPERATOR_CONF_INJECTION", "CRITICAL", i, 0,
        "Interpolating dag_run.conf directly into BashOperator bash_command enables shell command injection.",
        "Pass user parameters via env={} or use PythonOperator with strict validation.");
    }
    if (/DAG\s*\(/.test(code) && !/execution_timeout/.test(full)) {
      push("DAG_MISSING_EXECUTION_TIMEOUT", "MEDIUM", i, 0,
        "DAG omits default execution_timeout, allowing wedged tasks to hold worker slots indefinitely.",
        "Set default_args={'execution_timeout': timedelta(minutes=30)}.");
    }
    if (/\bcatchup\s*=\s*True\b/.test(code)) {
      push("DAG_CATCHUP_BACKFILL_STORM", "HIGH", i, 0,
        "catchup=True launches hundreds of historical backfill runs whenever a DAG with an old start_date is unpaused.",
        "Set catchup=False unless intentional historical backfills are required.");
    }
    if (/(?:API_KEY|DB_PASSWORD|SECRET_TOKEN)["']?\s*[:=]\s*["'][^"']{3,}["']/.test(code)) {
      push("DAG_HARDCODED_TASK_SECRET", "CRITICAL", i, 0,
        "Hardcoded secret literal inside DAG definition is visible to anyone browsing the Airflow UI.",
        "Fetch secrets via Airflow Connections or a SecretsBackend.");
    }
  }
  return findings;
}
