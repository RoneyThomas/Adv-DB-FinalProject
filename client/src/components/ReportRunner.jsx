import { useEffect, useState } from 'react';
import { apiFetch } from '../api';
import { DataTable } from './DataTable';
import { FormField } from './FormField';
import { Message } from './Message';

/**
 * Dynamic Report Runner driven by Oracle BB_REPORT_CONFIG.
 * Adding a new row to BB_REPORT_CONFIG automatically shows up here and renders its inputs + DataTable.
 */
export function ReportRunner() {
    const [reports, setReports] = useState([]);
    const [selectedCode, setSelectedCode] = useState('');
    const [params, setParams] = useState({});
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        apiFetch('/reports')
            .then((res) => {
                const list = res.data || [];
                setReports(list);
                if (list.length > 0 && !selectedCode) {
                    setSelectedCode(list[0].REPORT_CODE);
                }
            })
            .catch((err) => setError(err.message));
    }, []);

    const activeReport = reports.find((r) => r.REPORT_CODE === selectedCode) || null;
    const paramList = activeReport?.PARAM_NAMES
        ? activeReport.PARAM_NAMES.split(',').map((p) => p.trim()).filter(Boolean)
        : [];

    const handleRun = async (e) => {
        e?.preventDefault();
        if (!selectedCode) {
            return;
        }
        setLoading(true);
        setError('');
        try {
            const qs = new URLSearchParams();
            if (paramList[0] && params[paramList[0]]) {
                qs.set('param1', params[paramList[0]]);
            }
            if (paramList[1] && params[paramList[1]]) {
                qs.set('param2', params[paramList[1]]);
            }
            const suffix = qs.toString() ? `?${qs.toString()}` : '';
            const res = await apiFetch(`/reports/${encodeURIComponent(selectedCode)}${suffix}`);
            setResult(res);
        } catch (err) {
            setError(err.message);
            setResult(null);
        } finally {
            setLoading(false);
        }
    };

    return (
        <section className="card form-stack">
            <div>
                <h2>Dynamic Report Runner (BB_REPORT_CONFIG)</h2>
                <p className="subtitle">
                    Reports are registered in Oracle <code>BB_REPORT_CONFIG</code> and executed dynamically by <code>PKG_REPORTS.REPORT_RUN_SP</code>.
                </p>
            </div>

            <form onSubmit={handleRun} className="form-row">
                <div className="field">
                    <label htmlFor="report-picker">Choose Registered Report</label>
                    <select
                        id="report-picker"
                        value={selectedCode}
                        onChange={(e) => {
                            setSelectedCode(e.target.value);
                            setParams({});
                            setResult(null);
                            setError('');
                        }}
                    >
                        {reports.map((r) => (
                            <option key={r.REPORT_CODE} value={r.REPORT_CODE}>
                                {r.TITLE} {r.STAFF_ONLY === 'Y' ? '(Staff)' : ''}
                            </option>
                        ))}
                    </select>
                </div>

                {paramList.map((pName) => (
                    <FormField
                        key={pName}
                        label={`Parameter: ${pName}`}
                        hint="Leave blank for all"
                        value={params[pName] || ''}
                        onChange={(e) =>
                            setParams((prev) => ({ ...prev, [pName]: e.target.value }))
                        }
                    />
                ))}

                <button type="submit" className="btn btn-primary" disabled={loading || !selectedCode}>
                    {loading ? 'Running...' : 'Run Report'}
                </button>
            </form>

            {activeReport?.DESCRIPTION && (
                <p className="subtitle">{activeReport.DESCRIPTION}</p>
            )}

            <Message type="error" text={error} onDismiss={() => setError('')} />

            {result && (
                <DataTable
                    caption={`${activeReport?.TITLE || result.code} (${result.data.length} rows)`}
                    columns={result.columns}
                    rows={result.data}
                />
            )}
        </section>
    );
}
