# dsh-airflow-dagster-doctor

Zero-token Airflow, Dagster & Prefect orchestrator auditor: flags top-level DB/HTTP calls inside DAG parse scope choking schedulers, BashOperator interpolating dag_run.conf command injection, tasks omitting execution_timeout, catchup=True backfill storms, and hardcoded secrets in DAG env/Variables.

Built for **DeepSeek Harness (`dsh`)**: zero npm dependencies, zero LLM tokens, owner-only API routes.

## Agent tools

- `airflow_dagster_doctor_scan`: Scan Airflow/Dagster DAGs for top-level I/O, BashOperator command injection, missing execution_timeout, catchup=True storms, and inline secrets.
- `airflow_dagster_doctor_generate_dag`: Generate bounded, catchup=False, Secrets-Backend Airflow DAG template from 'dagId=daily_metrics timeoutMin=30 retries=2'.

## Develop

```bash
npm run check
```

## License

MIT
