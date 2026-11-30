import { useState } from 'react';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/DataTable';
import { DynamicSelect } from '../components/DynamicSelect';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';
import { ReportRunner } from '../components/ReportRunner';

export function ReportsPage() {
    const { isStaff } = useAuth();

    // Report 1: Basket Stock Check
    const [stockBasketId, setStockBasketId] = useState('14');
    const [stockResult, setStockResult] = useState(null);

    // Report 2: Spending Report (blank = all, valid = one, invalid = error)
    const [shopperIdInput, setShopperIdInput] = useState('');
    const [spendingData, setSpendingData] = useState(null);

    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const runStockCheck = async (e) => {
        e.preventDefault();
        setError('');
        setStockResult(null);
        try {
            const res = await apiFetch(`/baskets/${stockBasketId}/stock-check`);
            setStockResult(res.data);
        } catch (err) {
            setError(err.message);
        }
    };

    const runSpendingReport = async (e) => {
        e.preventDefault();
        setError('');
        setSpendingData(null);
        try {
            const qs = shopperIdInput.trim()
                ? `?shopperId=${encodeURIComponent(shopperIdInput.trim())}`
                : '';
            const res = await apiFetch(`/reports/spending${qs}`);
            setSpendingData(res);
        } catch (err) {
            setError(err.message);
        }
    };

    const refreshSalesSummary = async () => {
        setError('');
        setSuccess('');
        try {
            const res = await apiFetch('/reports/sales-summary', { method: 'POST' });
            setSuccess(`Sales summary refreshed (${res.data.rowsWritten} rows in BB_PROD_SALES).`);
        } catch (err) {
            setError(err.message);
        }
    };

    return (
        <div className="form-stack">
            <div className="page-header">
                <div>
                    <h1>Reports Menu</h1>
                    <p className="subtitle">
                        Includes Report 1 (<code>CHECK_BASKET_STOCK_SP</code>), Report 2 (
                        <code>SPENDING_REPORT_SP</code> with parameterised cursor), and the dynamic{' '}
                        <code>BB_REPORT_CONFIG</code> runner.
                    </p>
                </div>
                {isStaff && (
                    <button type="button" className="btn btn-secondary" onClick={refreshSalesSummary}>
                        Refresh Sales Summary (BULK COLLECT)
                    </button>
                )}
            </div>

            <Message type="error" text={error} onDismiss={() => setError('')} />
            <Message type="success" text={success} onDismiss={() => setSuccess('')} />

            <div className="grid-2">
                <section className="card form-stack">
                    <h2>Report 1: Basket Stock Check</h2>
                    <p className="subtitle">
                        Uses an explicit cursor (<code>OPEN</code>/<code>FETCH</code>/<code>CLOSE</code>) in{' '}
                        <code>PKG_BASKET.CHECK_BASKET_STOCK_SP</code>.
                    </p>
                    <form onSubmit={runStockCheck} className="form-row">
                        <DynamicSelect
                            lookupName="baskets"
                            label="Basket"
                            includeBlank={false}
                            value={stockBasketId}
                            onChange={setStockBasketId}
                        />
                        <button type="submit" className="btn btn-primary">
                            Check Stock
                        </button>
                    </form>
                    {stockResult && (
                        <Message
                            type={stockResult.inStock ? 'success' : 'info'}
                            text={`Basket #${stockResult.idBasket}: ${stockResult.message}`}
                        />
                    )}
                </section>

                <section className="card form-stack">
                    <h2>Report 2: Shopper Spending Report</h2>
                    <p className="subtitle">
                        Uses a parameterised cursor in <code>PKG_REPORTS.SPENDING_REPORT_SP</code>.
                        Leave blank for all shoppers, enter <code>21</code> for one, or <code>9999</code> to verify error handling.
                    </p>
                    <form onSubmit={runSpendingReport} className="form-row">
                        <FormField
                            label="Shopper ID (Optional)"
                            hint="Blank = everyone, 21 = John Carter, 9999 = invalid test"
                            value={shopperIdInput}
                            onChange={(e) => setShopperIdInput(e.target.value)}
                            placeholder="Leave blank for all shoppers"
                        />
                        <button type="submit" className="btn btn-primary">
                            Run Spending Report
                        </button>
                    </form>
                </section>
            </div>

            {spendingData && (
                <DataTable
                    caption={`Shopper Spending Report (${spendingData.data.length} rows)`}
                    columns={spendingData.columns}
                    rows={spendingData.data}
                />
            )}

            <ReportRunner />
        </div>
    );
}
